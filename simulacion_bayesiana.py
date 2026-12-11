"""Monte Carlo con políticas bayesianas (apartados 3.2, 3.3, 4.3 y 4.4).

Es una AMPLIACIÓN de simulacion_montecarlo_xgboost.py, en un archivo aparte
para no modificar el original. Usa exactamente los mismos números aleatorios
y las mismas reglas, así que las tres políticas antiguas dan los mismos
resultados que simular() (lo comprueba tests/test_bayes.py).

POLÍTICAS
---------
Las tres de siempre:
  precio_fijo        precio base todos los días
  XGBoost_inmediato  el precio que maximiza los ingresos de MAÑANA
  XGBoost_PDE        la política de Bellman calculada UNA vez con θ = 1

Las nuevas (todas aprenden θ con las ventas de cada día):
  PDE_bayes_EC          "equivalente cierto": cada día usa θ̂ = media posterior
  PDE_bayes_predictiva  cada día mezcla varios θ del posterior (más prudente)
  PDE_bayes_thompson    cada día usa un θ sorteado del posterior
  PDE_bayes_2D          (opcional, fase 5) aprende θ y la elasticidad γ
  oraculo               conoce el θ real desde el principio (cota superior)

REGRET = ingresos del oráculo − ingresos de la política (cuánto se pierde
por no conocer la demanda). Cuanto más pequeño, mejor.

USO (desde la raíz del proyecto, con el .venv activado)
--------------------------------------------------------
    python simulacion_bayesiana.py --evento EV0186 --dia 10 --theta-real 0.3
    python simulacion_bayesiana.py --evento EV0186 --dia 10 --theta-aleatorio
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import nbinom

from bayes_demanda import PosteriorTheta, PosteriorThetaGamma
from bellman_bayes import resolver_bellman
from integracion_xgboost_pde import DATA, cargar_estado, resolver

ROOT = Path(__file__).resolve().parent
RUTA_PRIOR = ROOT / 'resultados' / 'prior_empirico.json'

POLITICAS_CLASICAS = ('precio_fijo', 'XGBoost_inmediato', 'XGBoost_PDE')
POLITICAS_BAYES = ('PDE_bayes_EC', 'PDE_bayes_predictiva', 'PDE_bayes_thompson', 'oraculo')
POLITICAS_POR_DEFECTO = POLITICAS_CLASICAS + POLITICAS_BAYES

# Prior por defecto si todavía no se ha calculado el empírico:
# α0 = β0 = 4  ->  media 1 (confiamos en XGBoost) y desviación del 50 %.
PRIOR_POR_DEFECTO = (4.0, 4.0)


def cargar_prior(deporte=None, ruta=RUTA_PRIOR):
    """Lee α0, β0 de prior_empirico.json (si existe) o usa el de por defecto.

    Si hay un prior para el deporte del evento se usa ese; si no, el global.
    """
    ruta = Path(ruta)
    if not ruta.is_file():
        return PRIOR_POR_DEFECTO
    datos = json.loads(ruta.read_text(encoding='utf-8'))
    elegido = datos.get('por_deporte', {}).get(deporte) or datos['global']
    return float(elegido['alpha0']), float(elegido['beta0'])


class PlanificadorBayes:
    """Guarda las políticas de Bellman ya calculadas para no repetirlas.

    Truco importante para la velocidad: si θ es el mismo todos los días, la
    política de Bellman con horizonte 10 contiene también la de horizonte
    9, 8, ... (se calcula hacia atrás desde el día 1). Así que basta con
    resolver UNA vez por cada valor de θ y guardarla en un diccionario.
    Para que se repitan los valores, la media posterior se redondea al
    punto más cercano de la rejilla (separación de 0,015: no afecta).
    """

    def __init__(self, resultado):
        self.r = resultado
        self.cache = {}

    def politica_theta(self, theta):
        clave = ('theta', round(float(theta), 6))
        if clave not in self.cache:
            self.cache[clave] = resolver_bellman(
                self.r.medias_latentes, self.r.precios, self.r.niveles_stock,
                self.r.forma_nb, componentes=((theta, 1.0),)).politica
        return self.cache[clave]

    def politica_mezcla(self, thetas, pesos, dia):
        # La mezcla cambia cada día, así que solo se resuelve hasta "dia".
        clave = ('mezcla', dia, tuple(np.round(thetas, 6)))
        if clave not in self.cache:
            self.cache[clave] = resolver_bellman(
                self.r.medias_latentes, self.r.precios, self.r.niveles_stock,
                self.r.forma_nb, componentes=tuple(zip(thetas, pesos)),
                dias=dia).politica
        return self.cache[clave]

    def politica_theta_gamma(self, theta, gamma_):
        base = float(self.r.estado['base_price'])
        factor = theta * (self.r.precios / base) ** (-gamma_)   # un factor por precio
        clave = ('2d', round(theta, 6), round(gamma_, 6))
        if clave not in self.cache:
            self.cache[clave] = resolver_bellman(
                self.r.medias_latentes, self.r.precios, self.r.niveles_stock,
                self.r.forma_nb, componentes=((factor, 1.0),)).politica
        return self.cache[clave]


def simular_bayes(resultado, theta_real=1.0, replicas=300, semilla=42,
                  alpha0=None, beta0=None, politicas=POLITICAS_POR_DEFECTO,
                  theta_aleatorio=False, puntos_predictiva=7, planificador=None):
    """Simula 'replicas' temporadas de venta para cada política.

    theta_real      : multiplicador REAL de la demanda (el factor_demanda de
                      la simulación original). La política no lo conoce.
    theta_aleatorio : si es True, cada réplica sortea su θ real del prior
                      (escenario "θ real aleatorio" del apartado 4.4).
    planificador    : se puede pasar uno ya creado para reutilizar su caché
                      entre varias llamadas con el mismo evento.
    """
    if alpha0 is None or beta0 is None:
        alpha0, beta0 = cargar_prior(resultado.estado.get('sport_type'))
    dias, stock_inicial = resultado.dias, resultado.stock
    precios, tasas, medias = resultado.precios, resultado.probabilidades, resultado.medias_latentes
    forma_nb = resultado.forma_nb
    precio_base = float(resultado.estado['base_price'])
    plan = planificador or PlanificadorBayes(resultado)

    # Políticas fijas (idénticas a simulacion_montecarlo_xgboost.py).
    greedy = np.argmax(tasas * resultado.niveles_stock[None, :, None] * precios, axis=2)
    fijo = int(np.argmin(np.abs(precios - precio_base)))

    # NÚMEROS ALEATORIOS COMUNES: los mismos uniformes que el original, de modo
    # que todas las políticas se enfrentan a la misma "suerte" cada día.
    rng = np.random.default_rng(semilla)
    uniformes = rng.uniform(1e-12, 1 - 1e-12, size=(replicas, dias))
    # Generadores aparte para θ aleatorio y para Thompson (no alteran los anteriores).
    rng_theta = np.random.default_rng(semilla + 1)
    # (gamma de numpy usa forma y ESCALA; escala = 1 / β0.)
    thetas_reales = (rng_theta.gamma(alpha0, 1.0 / beta0, size=replicas)
                     if theta_aleatorio else np.full(replicas, float(theta_real)))

    registros = []
    for rep in range(replicas):
        theta_rep = float(thetas_reales[rep])
        rng_ts = np.random.default_rng([semilla, rep])       # Thompson reproducible
        for nombre in politicas:
            stock, ingreso, vendidas = stock_inicial, 0.0, 0
            posterior = (PosteriorThetaGamma(alpha0, beta0, forma_nb=forma_nb)
                         if nombre == 'PDE_bayes_2D' else
                         PosteriorTheta(alpha0, beta0, forma_nb=forma_nb))
            for i, d in enumerate(range(dias, 0, -1)):       # d = días restantes
                if stock <= 0:
                    break
                si = resultado.indice_stock(stock)

                # ---- 1. ELEGIR EL PRECIO DE HOY ---------------------------
                if nombre == 'precio_fijo':
                    j = fijo
                elif nombre == 'XGBoost_inmediato':
                    j = int(greedy[d, si])
                elif nombre == 'XGBoost_PDE':
                    j = int(resultado.politica[d, si])
                elif nombre == 'oraculo':
                    j = int(plan.politica_theta(theta_rep)[d, si])
                elif nombre == 'PDE_bayes_EC':
                    theta_hat = posterior.rejilla[posterior.indice_mas_cercano(posterior.media())]
                    j = int(plan.politica_theta(theta_hat)[d, si])
                elif nombre == 'PDE_bayes_thompson':
                    j = int(plan.politica_theta(posterior.muestrear(rng_ts))[d, si])
                elif nombre == 'PDE_bayes_predictiva':
                    thetas, pesos = posterior.puntos_representativos(puntos_predictiva)
                    j = int(plan.politica_mezcla(thetas, pesos, d)[d, si])
                elif nombre == 'PDE_bayes_2D':
                    th, ga = posterior.media()
                    th = posterior.rejilla_theta[np.abs(posterior.rejilla_theta - th).argmin()]
                    ga = posterior.rejilla_gamma[np.abs(posterior.rejilla_gamma - ga).argmin()]
                    j = int(plan.politica_theta_gamma(th, ga)[d, si])
                else:
                    raise ValueError(f'Política desconocida: {nombre}')

                # ---- 2. LA "REALIDAD": demanda con el θ real -------------
                mu = max(0.0, float(medias[d, si, j]))              # lo que cree XGBoost
                media_real = mu * theta_rep                          # lo que pasa de verdad
                demanda = int(nbinom.ppf(uniformes[rep, i], forma_nb,
                                         forma_nb / (forma_nb + media_real)))
                ventas = min(stock, demanda)

                # ---- 3. APRENDER: actualizar el posterior con las ventas --
                if nombre == 'PDE_bayes_2D':
                    posterior.actualizar(ventas, mu, stock, float(precios[j]), precio_base)
                elif nombre.startswith('PDE_bayes'):
                    posterior.actualizar(ventas, mu, stock)

                ingreso += ventas * float(precios[j])
                vendidas += ventas
                stock -= ventas

            fila = {'replica': rep + 1, 'politica': nombre, 'theta_real': theta_rep,
                    'ingresos_eur': round(ingreso, 2), 'ventas': vendidas,
                    'inventario_final': stock,
                    'ocupacion_pct': 100 * vendidas / stock_inicial,
                    'agotado': int(stock == 0)}
            if nombre.startswith('PDE_bayes') and nombre != 'PDE_bayes_2D':
                fila['theta_estimado_final'] = round(posterior.media(), 4)
            registros.append(fila)

    trayectorias = pd.DataFrame(registros)
    return resumir(trayectorias, politicas), trayectorias


def resumir(trayectorias, politicas):
    """Tabla con los indicadores del Mid-Term más el regret frente al oráculo."""
    tabla = trayectorias.pivot(index='replica', columns='politica', values='ingresos_eur')
    filas = []
    for nombre in politicas:
        a = trayectorias[trayectorias.politica == nombre]
        fila = {'politica': nombre, 'replicas': len(a),
                'ingresos_medios_eur': round(a.ingresos_eur.mean(), 2),
                'ingresos_p05_eur': round(a.ingresos_eur.quantile(.05), 2),
                'ingresos_p95_eur': round(a.ingresos_eur.quantile(.95), 2),
                'desviacion_ingresos_eur': round(a.ingresos_eur.std(ddof=0), 2),
                'ocupacion_media_pct': round(a.ocupacion_pct.mean(), 2),
                'stock_final_medio': round(a.inventario_final.mean(), 2),
                'probabilidad_agotamiento_pct': round(100 * a.agotado.mean(), 2)}
        if 'oraculo' in tabla:
            fila['regret_medio_eur'] = round(float((tabla['oraculo'] - tabla[nombre]).mean()), 2)
        if 'theta_estimado_final' in a and a.theta_estimado_final.notna().any():
            fila['theta_estimado_final_medio'] = round(a.theta_estimado_final.mean(), 3)
        filas.append(fila)
    return pd.DataFrame(filas)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    # Mismo dataset que usa la PDE del equipo (resultados_fase2/dataset_ampliado.csv).
    ap.add_argument('--archivo', type=Path, default=DATA)
    ap.add_argument('--evento', default='EV0186')
    ap.add_argument('--categoria', default='general')
    ap.add_argument('--dia', type=int, default=10)
    ap.add_argument('--modo', choices=['rate', 'direct'], default='rate')
    ap.add_argument('--forma-nb', type=float, default=9.0)
    ap.add_argument('--replicas', type=int, default=300)
    ap.add_argument('--semilla', type=int, default=42)
    ap.add_argument('--theta-real', type=float, default=1.0,
                    help='Multiplicador real de la demanda (0.3 = 30 %% de lo previsto)')
    ap.add_argument('--theta-aleatorio', action='store_true',
                    help='Sortear el θ real de cada réplica desde el prior')
    ap.add_argument('--alpha0', type=float, default=None)
    ap.add_argument('--beta0', type=float, default=None)
    ap.add_argument('--con-2d', action='store_true', help='Añadir la política de la fase 5')
    ap.add_argument('--guardar', action='store_true')
    args = ap.parse_args()

    estado = cargar_estado(args.archivo, args.evento, args.categoria, args.dia)
    resultado = resolver(estado, modo=args.modo, forma_nb=args.forma_nb)
    alpha0, beta0 = (args.alpha0, args.beta0) if args.alpha0 and args.beta0 else \
        cargar_prior(estado.get('sport_type'))
    politicas = POLITICAS_POR_DEFECTO + (('PDE_bayes_2D',) if args.con_2d else ())
    resumen, trayectorias = simular_bayes(
        resultado, args.theta_real, args.replicas, args.semilla, alpha0, beta0,
        politicas, args.theta_aleatorio)

    escenario = 'aleatorio (prior)' if args.theta_aleatorio else f'{args.theta_real:g}'
    print(f'Monte Carlo bayesiano | {args.evento} / {args.categoria} | '
          f'días={resultado.dias}, stock={resultado.stock}')
    print(f'θ real = {escenario} | prior Gamma(α0={alpha0:.2f}, β0={beta0:.2f})')
    print('SIMULACIÓN CONDICIONADA A XGBoost: no es validación independiente.')
    with pd.option_context('display.width', 250, 'display.max_columns', 20):
        print(resumen.to_string(index=False))
    if args.guardar:
        destino = ROOT / 'resultados' / 'bayes'
        destino.mkdir(parents=True, exist_ok=True)
        nombre = f'{args.evento}_{args.categoria}_d{args.dia}_theta{"ALEAT" if args.theta_aleatorio else f"{args.theta_real:g}"}'
        resumen.to_csv(destino / f'resumen_{nombre}.csv', index=False)
        trayectorias.to_csv(destino / f'trayectorias_{nombre}.csv', index=False)
        print('Guardado en', destino)


if __name__ == '__main__':
    main()
