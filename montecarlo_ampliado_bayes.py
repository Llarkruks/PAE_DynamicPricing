"""Monte Carlo ampliado + PDE bayesiana (para la página «Comparar estrategias»).

Es la misma evaluación que montecarlo_ampliado.evaluar_montecarlo() (la que
usa ahora api_multisport.py en /api/v7/custom/montecarlo), con UNA estrategia
más: "pde_bayesiana".

* Las tres estrategias de siempre se simulan llamando a la función del
  equipo (simular_trayectoria), con los MISMOS números aleatorios y en el
  mismo orden. Por eso sus resultados son idénticos a los de
  evaluar_montecarlo() (lo comprueba tests/test_bayes.py).
* La estrategia bayesiana recibe exactamente los mismos uniformes, así que
  la comparación es justa (números aleatorios comunes).

La PDE bayesiana NO conoce el factor de demanda del escenario: empieza
creyendo que XGBoost acierta (θ ≈ 1), corrige θ con las ventas de cada día y
vuelve a resolver Bellman (equivalente cierto, ver simulacion_bayesiana.py).

Para usarla en la API bastan 3 cambios en api_multisport.py (README_BAYES.md).
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.stats import nbinom

from bayes_demanda import PosteriorTheta
from montecarlo_ampliado import ESCENARIOS, ESTRATEGIAS, simular_trayectoria
from simulacion_bayesiana import PlanificadorBayes

ESTRATEGIAS_CON_BAYES = ESTRATEGIAS + ["pde_bayesiana"]

# Prior Gamma(4, 4): media 1 (confiamos en XGBoost) y ±50 % de incertidumbre.
# Con el prior empírico (±17 %) aprende más despacio; ver README_BAYES.md.
ALPHA0, BETA0 = 4.0, 4.0


# Paso del redondeo de θ̂ (ver simular_trayectoria_bayes).
PASO_THETA = 0.05


def redondear_theta(theta, paso=PASO_THETA):
    """Redondea θ al múltiplo de 'paso' más cercano, entre 0,05 y 3."""
    return float(np.clip(round(theta / paso) * paso, paso, 3.0))


def simular_trayectoria_bayes(resultado, factor_demanda, uniformes, plan,
                              alpha0=ALPHA0, beta0=BETA0):
    """Una temporada con la PDE bayesiana. Mismas salidas que simular_trayectoria()."""
    stock_inicial = int(resultado.stock)
    stock, ingresos, ventas_totales, precios_aplicados = stock_inicial, 0.0, 0, []
    forma = float(resultado.forma_nb)
    posterior = PosteriorTheta(alpha0, beta0, forma_nb=forma)

    for paso, dias in enumerate(range(resultado.dias, 0, -1)):
        if stock <= 0:
            break
        indice_stock = resultado.indice_stock(stock)

        # 1. Precio de hoy: Bellman con θ̂ = media del posterior.
        #    Para que la web responda rápido, θ̂ se redondea a saltos de 0,05
        #    (0,30; 0,35; ...). Así hay pocos valores distintos de θ̂ y cada
        #    política de Bellman se calcula una sola vez y se reutiliza (caché).
        #    El efecto en los ingresos es mínimo. Solo afecta a esta estrategia.
        theta_hat = redondear_theta(posterior.media())
        indice_precio = int(plan.politica_theta(theta_hat)[dias, indice_stock])
        precio = float(resultado.precios[indice_precio])

        # 2. La "realidad" del escenario (igual que en montecarlo_ampliado.py).
        media_base = float(resultado.medias_latentes[dias, indice_stock, indice_precio])
        media_ajustada = max(0.0, media_base * factor_demanda)
        if media_ajustada == 0:
            demanda = 0
        else:
            demanda = int(nbinom.ppf(uniformes[paso], forma, forma / (forma + media_ajustada)))
        ventas = min(demanda, stock)

        # 3. Aprender de las ventas de hoy.
        posterior.actualizar(ventas, media_base, stock)

        ingresos += precio * ventas
        ventas_totales += ventas
        stock -= ventas
        precios_aplicados.append(precio)

    return {
        "ingresos_eur": round(ingresos, 2),
        "ventas": ventas_totales,
        "stock_final": stock,
        "ocupacion_inventario_inicial": ventas_totales / stock_inicial,
        "agotado": int(stock == 0),
        "precio_medio": float(np.mean(precios_aplicados)) if precios_aplicados else 0.0,
        "theta_estimado": round(posterior.media(), 4),
    }


def evaluar_montecarlo_bayes(resultado, simulaciones=300, semilla=42):
    """Igual que evaluar_montecarlo(), con la estrategia 'pde_bayesiana' añadida."""
    if simulaciones < 1:
        raise ValueError("El número de simulaciones debe ser positivo")

    rng = np.random.default_rng(semilla)
    plan = PlanificadorBayes(resultado)        # caché de políticas de Bellman
    registros = []

    for escenario, factor in ESCENARIOS.items():
        for repeticion in range(simulaciones):
            # Mismo orden de extracción que el original -> mismos uniformes.
            uniformes = rng.uniform(low=1e-10, high=1 - 1e-10, size=resultado.dias)
            for estrategia in ESTRATEGIAS_CON_BAYES:
                if estrategia == "pde_bayesiana":
                    datos = simular_trayectoria_bayes(resultado, factor, uniformes, plan)
                else:
                    datos = simular_trayectoria(resultado=resultado, estrategia=estrategia,
                                                factor_demanda=factor, uniformes=uniformes)
                registros.append({"escenario": escenario, "factor_demanda": factor,
                                  "simulacion": repeticion + 1, "estrategia": estrategia,
                                  **datos})

    detalle = pd.DataFrame(registros)
    resumen = (
        detalle.groupby(["escenario", "factor_demanda", "estrategia"], as_index=False)
        .agg(
            ingresos_medios=("ingresos_eur", "mean"),
            desviacion_ingresos=("ingresos_eur", "std"),
            percentil_5=("ingresos_eur", lambda x: np.percentile(x, 5)),
            percentil_95=("ingresos_eur", lambda x: np.percentile(x, 95)),
            ocupacion_media=("ocupacion_inventario_inicial", "mean"),
            probabilidad_agotamiento=("agotado", "mean"),
            ventas_medias=("ventas", "mean"),
        )
    )
    resumen["desviacion_ingresos"] = resumen["desviacion_ingresos"].fillna(0)
    return detalle, resumen
