
"""
Monte Carlo ampliado para STADIUM IQ.

Compara:
1. Precio fijo
2. XGBoost inmediato
3. XGBoost + PDE

Reutiliza la política y las distribuciones
calculadas por programacion_dinamica.py.
"""

import argparse
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import nbinom

from integracion_xgboost_pde import (
    DATA,
    cargar_estado,
    resolver,
    media_ventas_limitadas,
)


ROOT = Path(__file__).resolve().parent
SALIDA = ROOT / "resultados_fase2" / "montecarlo"

ESTRATEGIAS = [
    "precio_fijo",
    "xgboost_inmediato",
    "xgboost_pde",
]

ESCENARIOS = {
    "muy_baja": 0.30,
    "baja": 0.60,
    "normal": 1.00,
    "alta": 1.30,
}


def elegir_precio(resultado, estrategia, dias, stock):
    """Devuelve el índice del precio de cada política."""

    precios = resultado.precios

    if estrategia == "precio_fijo":
        base = float(resultado.estado["base_price"])
        return int(np.abs(precios - base).argmin())

    indice_stock = resultado.indice_stock(stock)

    if estrategia == "xgboost_pde":
        return int(resultado.politica[dias, indice_stock])

    if estrategia == "xgboost_inmediato":
        medias = resultado.medias_latentes[
            dias, indice_stock, :
        ]

        ventas_esperadas = media_ventas_limitadas(
            medias,
            stock,
            resultado.forma_nb
        )

        ingresos = precios * ventas_esperadas

        return int(np.argmax(ingresos))

    raise ValueError(f"Estrategia desconocida: {estrategia}")


def simular_trayectoria(
    resultado,
    estrategia,
    factor_demanda,
    uniformes
):
    """Simula las ventas día a día para una estrategia."""

    stock_inicial = int(resultado.stock)
    stock = stock_inicial
    ingresos = 0.0
    ventas_totales = 0
    precios_aplicados = []

    for paso, dias in enumerate(
        range(resultado.dias, 0, -1)
    ):
        if stock <= 0:
            break

        indice_precio = elegir_precio(
            resultado,
            estrategia,
            dias,
            stock
        )

        precio = float(
            resultado.precios[indice_precio]
        )

        indice_stock = resultado.indice_stock(stock)

        media_base = float(
            resultado.medias_latentes[
                dias,
                indice_stock,
                indice_precio
            ]
        )

        # Escenario de sensibilidad de demanda
        media_ajustada = max(
            0.0,
            media_base * factor_demanda
        )

        forma = float(resultado.forma_nb)

        if media_ajustada == 0:
            demanda = 0
        else:
            probabilidad = (
                forma / (forma + media_ajustada)
            )

            # El mismo uniforme se utiliza para las
            # tres estrategias en cada día y repetición.
            demanda = int(
                nbinom.ppf(
                    uniformes[paso],
                    forma,
                    probabilidad
                )
            )

        ventas = min(demanda, stock)

        ingresos += precio * ventas
        ventas_totales += ventas
        stock -= ventas
        precios_aplicados.append(precio)

    return {
        "ingresos_eur": round(ingresos, 2),
        "ventas": ventas_totales,
        "stock_final": stock,
        "ocupacion_inventario_inicial": (
            ventas_totales / stock_inicial
        ),
        "agotado": int(stock == 0),
        "precio_medio": (
            float(np.mean(precios_aplicados))
            if precios_aplicados else 0.0
        ),
    }


def evaluar_montecarlo(
    resultado,
    simulaciones=300,
    semilla=42
):
    if simulaciones < 1:
        raise ValueError(
            "El número de simulaciones debe ser positivo"
        )

    rng = np.random.default_rng(semilla)
    registros = []

    for escenario, factor in ESCENARIOS.items():
        print(f"Evaluando escenario: {escenario}")

        for repeticion in range(simulaciones):

            # Números aleatorios compartidos entre políticas
            uniformes = rng.uniform(
                low=1e-10,
                high=1 - 1e-10,
                size=resultado.dias
            )

            for estrategia in ESTRATEGIAS:

                datos = simular_trayectoria(
                    resultado=resultado,
                    estrategia=estrategia,
                    factor_demanda=factor,
                    uniformes=uniformes
                )

                registros.append({
                    "escenario": escenario,
                    "factor_demanda": factor,
                    "simulacion": repeticion + 1,
                    "estrategia": estrategia,
                    **datos
                })

    detalle = pd.DataFrame(registros)

    resumen = (
        detalle.groupby(
            ["escenario", "factor_demanda", "estrategia"],
            as_index=False
        )
        .agg(
            ingresos_medios=("ingresos_eur", "mean"),
            desviacion_ingresos=("ingresos_eur", "std"),
            percentil_5=(
                "ingresos_eur",
                lambda x: np.percentile(x, 5)
            ),
            percentil_95=(
                "ingresos_eur",
                lambda x: np.percentile(x, 95)
            ),
            ocupacion_media=(
                "ocupacion_inventario_inicial",
                "mean"
            ),
            probabilidad_agotamiento=("agotado", "mean"),
            ventas_medias=("ventas", "mean"),
        )
    )

    resumen["desviacion_ingresos"] = (
        resumen["desviacion_ingresos"].fillna(0)
    )

    return detalle, resumen


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument("--evento", default="EV0001")
    parser.add_argument("--categoria", default="general")
    parser.add_argument("--dia", type=int, default=15)

    parser.add_argument(
        "--modo",
        choices=["rate", "direct"],
        default="rate"
    )

    parser.add_argument(
        "--simulaciones",
        type=int,
        default=300
    )

    parser.add_argument(
        "--forma-nb",
        type=float,
        default=9.0
    )

    parser.add_argument(
        "--semilla",
        type=int,
        default=42
    )

    args = parser.parse_args()

    estado = cargar_estado(
        DATA,
        args.evento,
        args.categoria,
        args.dia
    )

    print("Calculando política XGBoost + PDE...")

    resultado = resolver(
        estado,
        modo=args.modo,
        forma_nb=args.forma_nb
    )

    print("Precio recomendado PDE:")
    print(resultado.recomendacion())

    detalle, resumen = evaluar_montecarlo(
        resultado,
        simulaciones=args.simulaciones,
        semilla=args.semilla
    )

    SALIDA.mkdir(
        parents=True,
        exist_ok=True
    )

    identificador = (
        f"{args.evento}_"
        f"{args.categoria}_"
        f"d{args.dia}_"
        f"{args.modo}"
    )

    ruta_detalle = (
        SALIDA / f"detalle_{identificador}.csv"
    )

    ruta_resumen = (
        SALIDA / f"resumen_{identificador}.csv"
    )

    detalle.to_csv(
        ruta_detalle,
        index=False
    )

    resumen.to_csv(
        ruta_resumen,
        index=False
    )

    print("\nRESUMEN MONTE CARLO")
    print(
        resumen.round(3).to_string(index=False)
    )

    print("\nArchivos guardados:")
    print(ruta_detalle)
    print(ruta_resumen)


if __name__ == "__main__":
    main()
