"""Prior empírico y optimización bayesiana de XGBoost (apartados 2.6 y 3.4).

Dos herramientas independientes, en un archivo nuevo para no tocar
multisport_model.py (se IMPORTAN sus funciones, no se modifican):

1) PRIOR EMPÍRICO  ->  python optimizacion_bayesiana_xgb.py prior
   Con el mismo conjunto de test que usó multisport_model.py (200 eventos,
   misma semilla 42), calcula para cada evento y categoría

        cociente = ventas reales totales / ventas previstas por XGBoost

   y ajusta una Gamma por el método de los momentos: α0 = m²/v, β0 = m/v.
   Lo hace en global y por deporte. Guarda resultados/prior_empirico.json,
   que simulacion_bayesiana.py lee automáticamente.

2) OPTUNA (TPE)    ->  python optimizacion_bayesiana_xgb.py optuna --pruebas 30
   Busca mejores hiperparámetros de XGBoost (profundidad, tasa de
   aprendizaje, número de árboles, submuestreo). Cada prueba entrena un
   modelo y mide el MAE en una parte de VALIDACIÓN sacada del entrenamiento
   (el test no se toca, para que la comparación final sea justa).
   Guarda resultados/optuna_mejores_parametros.json.
   NO sobrescribe multisport_model.joblib. Los mejores parámetros ya se
   han copiado a build_model() de multisport_model.py (11/12/2026).

   Requiere:  pip install optuna
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import GroupShuffleSplit
from xgboost import XGBRegressor

from bayes_demanda import prior_por_momentos
from multisport_model import TARGET, build_model, encode_features, load_dataset, predict_sales
from predictor_xgboost import cargar_xgboost

ROOT = Path(__file__).resolve().parent
SALIDA = ROOT / 'resultados'


def particion_original(df):
    """Reproduce la partición train/test de multisport_model.train()."""
    splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_ix, test_ix = next(splitter.split(df, groups=df['event_id']))
    return df.iloc[train_ix], df.iloc[test_ix]


# ---------------------------------------------------------------------------
# 1. PRIOR EMPÍRICO
# ---------------------------------------------------------------------------
def calcular_prior_empirico(modo='rate'):
    df = load_dataset()
    _, test = particion_original(df)
    paquete = cargar_xgboost()                       # el modelo ya entrenado
    x = encode_features(test, paquete['features'])
    stock = test['remaining_capacity'].to_numpy(float)
    test = test.assign(prevision=predict_sales(paquete['models'][modo], x, stock, modo))

    # Un cociente por evento y categoría: Σ ventas reales / Σ ventas previstas.
    grupos = test.groupby(['event_id', 'ticket_category', 'sport_type'], as_index=False)[
        [TARGET, 'prevision']].sum()
    grupos = grupos[grupos.prevision > 0]
    grupos['cociente'] = grupos[TARGET] / grupos.prevision

    def ajustar(c):
        a, b = prior_por_momentos(c)
        return {'alpha0': round(a, 3), 'beta0': round(b, 3), 'n': int(len(c)),
                'media': round(float(np.mean(c)), 4),
                'desviacion': round(float(np.std(c, ddof=1)), 4)}

    resultado = {
        'descripcion': 'Gamma(alpha0, beta0) ajustada por momentos a ventas reales / '
                       'ventas previstas por XGBoost en el test (por evento y categoría)',
        'modo_xgboost': modo,
        'global': ajustar(grupos.cociente),
        'por_deporte': {dep: ajustar(g.cociente) for dep, g in grupos.groupby('sport_type')},
    }
    SALIDA.mkdir(exist_ok=True)
    ruta = SALIDA / 'prior_empirico.json'
    ruta.write_text(json.dumps(resultado, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(resultado, indent=2, ensure_ascii=False))
    print('Guardado:', ruta)
    return resultado


# ---------------------------------------------------------------------------
# 2. OPTIMIZACIÓN BAYESIANA DE HIPERPARÁMETROS CON OPTUNA
# ---------------------------------------------------------------------------
# Configuración original del equipo (antes de Optuna), como referencia.
CONFIGURACION_ACTUAL = {'max_depth': 4, 'learning_rate': 0.05, 'n_estimators': 350,
                        'subsample': 0.85, 'colsample_bytree': 0.9}


def crear_modelo(columnas, **hiper):
    """El modelo del equipo (build_model) cambiando solo los hiperparámetros.

    Así se mantienen las mismas restricciones de precio y demás opciones,
    aunque el equipo las cambie en multisport_model.py.
    """
    return build_model(columnas).set_params(**hiper)


def optimizar_hiperparametros(pruebas=30):
    import optuna                                  # import aquí: solo hace falta en este modo

    df = load_dataset()
    entrenamiento, test = particion_original(df)
    # Separar un 20 % de los eventos de entrenamiento como VALIDACIÓN.
    separador = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=7)
    i_tr, i_val = next(separador.split(entrenamiento, groups=entrenamiento['event_id']))
    tr, val = entrenamiento.iloc[i_tr], entrenamiento.iloc[i_val]

    x_tr = encode_features(tr)
    columnas = x_tr.columns.tolist()
    x_val = encode_features(val, columnas)
    stock_tr = tr['remaining_capacity'].to_numpy(float)
    stock_val = val['remaining_capacity'].to_numpy(float)
    # Modo "rate": se predice ventas / stock, como el modelo por defecto.
    y_tr = np.divide(tr[TARGET].to_numpy(float), stock_tr,
                     out=np.zeros(len(tr)), where=stock_tr > 0)
    y_val = val[TARGET].to_numpy(float)

    def objetivo(trial):
        # Espacio de búsqueda: Optuna (TPE) decide qué valores probar.
        hiper = {
            'max_depth': trial.suggest_int('max_depth', 3, 8),
            'learning_rate': trial.suggest_float('learning_rate', 0.01, 0.2, log=True),
            'n_estimators': trial.suggest_int('n_estimators', 150, 800, step=50),
            'subsample': trial.suggest_float('subsample', 0.6, 1.0),
            'colsample_bytree': trial.suggest_float('colsample_bytree', 0.6, 1.0),
        }
        modelo = crear_modelo(columnas, **hiper).fit(x_tr, y_tr)
        return mean_absolute_error(y_val, predict_sales(modelo, x_val, stock_val, 'rate'))

    estudio = optuna.create_study(direction='minimize',
                                  sampler=optuna.samplers.TPESampler(seed=42))
    # Primera prueba = configuración actual del equipo, como referencia.
    estudio.enqueue_trial(CONFIGURACION_ACTUAL)
    estudio.optimize(objetivo, n_trials=pruebas, show_progress_bar=False)

    # Comparación final en el TEST con los mejores parámetros (entrenando con
    # todo el entrenamiento, como hace multisport_model.py).
    x_ent = encode_features(entrenamiento)
    cols = x_ent.columns.tolist()
    x_te = encode_features(test, cols)
    s_ent = entrenamiento['remaining_capacity'].to_numpy(float)
    s_te = test['remaining_capacity'].to_numpy(float)
    y_ent = np.divide(entrenamiento[TARGET].to_numpy(float), s_ent,
                      out=np.zeros(len(entrenamiento)), where=s_ent > 0)
    def mae_en_test(hiper):
        modelo = crear_modelo(cols, **hiper).fit(x_ent, y_ent)
        return float(mean_absolute_error(test[TARGET], predict_sales(modelo, x_te, s_te, 'rate')))

    mae_test = mae_en_test(estudio.best_params)
    mae_test_actual = mae_en_test(CONFIGURACION_ACTUAL)

    resultado = {
        'mejores_parametros': estudio.best_params,
        'mae_validacion_mejor': round(estudio.best_value, 4),
        'mae_validacion_configuracion_actual': round(estudio.trials[0].value, 4),
        'mae_test_mejor': round(float(mae_test), 4),
        'mae_test_configuracion_actual': round(mae_test_actual, 4),
        'pruebas': pruebas,
    }
    SALIDA.mkdir(exist_ok=True)
    ruta = SALIDA / 'optuna_mejores_parametros.json'
    ruta.write_text(json.dumps(resultado, indent=2, ensure_ascii=False), encoding='utf-8')
    estudio.trials_dataframe().to_csv(SALIDA / 'optuna_pruebas.csv', index=False)
    print(json.dumps(resultado, indent=2, ensure_ascii=False))
    print('Guardado:', ruta)
    return resultado


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('accion', choices=['prior', 'optuna'])
    ap.add_argument('--modo', choices=['rate', 'direct'], default='rate')
    ap.add_argument('--pruebas', type=int, default=30)
    args = ap.parse_args()
    if args.accion == 'prior':
        calcular_prior_empirico(args.modo)
    else:
        optimizar_hiperparametros(args.pruebas)


if __name__ == '__main__':
    main()
