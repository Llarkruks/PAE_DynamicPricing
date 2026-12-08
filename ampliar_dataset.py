
import argparse
import math
from pathlib import Path

import numpy as np
import pandas as pd

from generar_dataset import generate


NUEVAS_VARIABLES = [
    "event_month",
    "event_start_hour",
    "days_since_price_change",
    "final_price_with_fees",
    "sales_last_3_days",
    "sales_last_7_days",
    "social_media_interest",
    "competing_events_count",
    "weather_alert",
    "displayed_reference_price",
    "urgency_message_shown",
    "displayed_remaining_tickets",
]


def ampliar_dataset(eventos=1000, dias=30, semilla=42):
    original = generate(
        n_events=eventos,
        days=dias,
        seed=semilla
    )

    rng = np.random.default_rng(semilla + 91537)
    configuracion_eventos = {}

    # Variables que permanecen estables por evento
    horarios = {
        "football": [13, 16, 18, 21],
        "basketball": [12, 17, 19, 21],
        "tennis": [11, 14, 17, 20],
        "running": [7, 8, 9, 10],
    }

    for event_id, grupo in original.groupby("event_id"):
        evento = grupo.iloc[0]
        deporte = evento["sport_type"]

        hora = int(rng.choice(horarios[deporte]))

        interes_base = np.clip(
            0.20
            + 0.60 * float(evento["popularity_index"])
            + rng.normal(0, 0.08),
            0.02,
            0.98
        )

        competencia = int(rng.poisson(0.55))
        if int(evento["competing_events"]) == 1:
            competencia = max(1, competencia)

        configuracion_eventos[event_id] = (
            hora,
            float(interes_base),
            competencia
        )

    filas = []

    for (event_id, categoria), grupo in original.groupby(
        ["event_id", "ticket_category_id"]
    ):
        grupo = grupo.sort_values("day_number")

        hora, interes_base, competencia = (
            configuracion_eventos[event_id]
        )

        capacidad = int(grupo.iloc[0]["category_capacity"])
        stock = capacidad
        acumuladas = 0
        ingresos = 0.0
        historial = []

        precio_anterior = None
        ultimo_cambio = 1

        for _, observacion in grupo.iterrows():
            fila = observacion.to_dict()

            dia = int(fila["day_number"])
            restantes = int(fila["days_remaining"])
            precio = float(fila["candidate_price"])

            # 1. Historial de precios
            if (
                precio_anterior is not None
                and abs(precio - precio_anterior) > 1e-8
            ):
                ultimo_cambio = dia

            dias_sin_cambio = dia - ultimo_cambio
            precio_anterior = precio

            # 2. Precio final con tasas
            tasa = (
                0.035 if fila["is_premium_experience"]
                else 0.025
            )

            precio_final = round(
                precio * (1 + tasa), 2
            )

            # 3. Interes en redes sociales
            progreso = (dia - 1) / max(dias - 1, 1)

            interes = float(np.clip(
                interes_base
                + 0.06 * progreso
                + rng.normal(0, 0.045),
                0,
                1
            ))

            # 4. Alerta meteorologica
            exterior = fila["venue_type"] == "outdoor"

            prob_alerta = (
                max(
                    0,
                    (float(fila["rain_probability"]) - 0.4)
                    * 0.75
                )
                if exterior else 0
            )

            alerta = int(rng.random() < prob_alerta)

            # 5. Variables de neuromarketing
            urgencia = int(restantes <= 5 and stock > 0)

            precio_referencia = float(fila["base_price"])
            entradas_mostradas = stock

            # 6. Historial anterior al dia actual
            ventas_3 = int(sum(historial[-3:]))
            ventas_7 = int(sum(historial[-7:]))

            fila.update({
                "event_start_hour": hora,
                "days_since_price_change": dias_sin_cambio,
                "final_price_with_fees": precio_final,
                "sales_last_3_days": ventas_3,
                "sales_last_7_days": ventas_7,
                "social_media_interest": round(interes, 5),
                "competing_events_count": competencia,
                "weather_alert": alerta,
                "displayed_reference_price": precio_referencia,
                "urgency_message_shown": urgencia,
                "displayed_remaining_tickets": entradas_mostradas,
                "remaining_capacity": stock,
                "cumulative_sales": acumuladas,
                "sales_last_period": (
                    historial[-1] if historial else 0
                ),
                "sales_velocity": (
                    round(float(np.mean(historial[-7:])), 3)
                    if historial else 0.0
                ),
                "occupancy_rate": acumuladas / capacidad,
                "remaining_capacity_pct": stock / capacidad,
                "is_low_availability": int(
                    stock / capacidad <= 0.1
                ),
                "scarcity_level": (
                    "critical" if stock / capacidad <= 0.1
                    else "high" if stock / capacidad <= 0.3
                    else "medium" if stock / capacidad <= 0.6
                    else "low"
                ),
                "revenue_so_far": round(ingresos, 2),
                "revenue_per_capacity": round(
                    ingresos / capacidad, 3
                ),
                "remaining_revenue_potential": round(
                    stock * precio, 2
                ),
            })

            # 7. Hipotesis adicionales de demanda
            factor_tasas = (
                precio_final / precio
            ) ** (-1.15)

            factor_estacion = math.exp(
                0.045 * math.cos(
                    2 * math.pi
                    * (int(fila["event_month"]) - 7) / 12
                )
            )

            horario_preferente = (
                (hora >= 18 and fila["sport_type"] != "running")
                or (hora <= 9 and fila["sport_type"] == "running")
            )

            factor_hora = math.exp(
                0.055 if horario_preferente else -0.025
            )

            factor_interes = math.exp(
                0.34 * (interes - 0.5)
            )

            factor_competencia = math.exp(
                -0.065 * competencia
            )

            factor_meteorologia = math.exp(
                -0.14 * alerta
            )

            factor_total = (
                factor_tasas
                * factor_estacion
                * factor_hora
                * factor_interes
                * factor_competencia
                * factor_meteorologia
            )

            # No imponemos efectos de urgencia o anclaje:
            # requieren validacion mediante experimentos.
            demanda_base = float(
                fila["potential_demand_next_period"]
            )

            demanda_media = max(
                0.0, demanda_base * factor_total
            )

            demanda = int(rng.poisson(demanda_media))

            # 8. Ventas limitadas por el inventario
            ventas = min(demanda, stock)

            fila.update({
                "potential_demand_next_period": demanda,
                "sales_next_period": ventas,
                "revenue_next_period_eur": round(
                    precio * ventas, 2
                ),
                "cumulative_sales_after_period": (
                    acumuladas + ventas
                ),
                "remaining_capacity_after_period": (
                    stock - ventas
                ),
                "revenue_after_period_eur": round(
                    ingresos + precio * ventas, 2
                ),
            })

            filas.append(fila)

            stock -= ventas
            acumuladas += ventas
            ingresos += precio * ventas
            historial.append(ventas)

    return pd.DataFrame(filas)


def validar_dataset(df, eventos, dias):
    assert len(df) == eventos * 2 * dias
    assert df["event_id"].nunique() == eventos
    assert df["snapshot_id"].is_unique

    assert not df[NUEVAS_VARIABLES].isnull().any().any()

    assert (df["sales_next_period"] >= 0).all()
    assert (
        df["sales_next_period"] <= df["remaining_capacity"]
    ).all()

    assert (
        df["remaining_capacity"]
        + df["cumulative_sales"]
        == df["category_capacity"]
    ).all()

    assert (
        df["remaining_capacity_after_period"]
        == df["remaining_capacity"] - df["sales_next_period"]
    ).all()

    assert (
        df["displayed_remaining_tickets"]
        == df["remaining_capacity"]
    ).all()

    assert df["social_media_interest"].between(0, 1).all()
    assert df["weather_alert"].isin([0, 1]).all()
    assert df["urgency_message_shown"].isin([0, 1]).all()

    # Verificar continuidad entre dias y ausencia de fuga
    for _, grupo in df.groupby("ticket_category_id"):
        grupo = grupo.sort_values("day_number")

        stock = grupo["remaining_capacity"].to_numpy()
        stock_final = grupo[
            "remaining_capacity_after_period"
        ].to_numpy()

        assert np.array_equal(
            stock[1:], stock_final[:-1]
        )

        ventas = grupo["sales_next_period"].to_numpy()

        for i in range(len(ventas)):
            assert (
                grupo["sales_last_3_days"].iloc[i]
                == sum(ventas[max(0, i - 3):i])
            )
            assert (
                grupo["sales_last_7_days"].iloc[i]
                == sum(ventas[max(0, i - 7):i])
            )

    print("Validaciones del dataset: CORRECTAS")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()

    parser.add_argument("--eventos", type=int, default=1000)
    parser.add_argument("--dias", type=int, default=30)
    parser.add_argument("--semilla", type=int, default=42)
    parser.add_argument(
        "--salida",
        type=str,
        default="resultados_fase2"
    )

    args = parser.parse_args()

    resultado = ampliar_dataset(
        eventos=args.eventos,
        dias=args.dias,
        semilla=args.semilla
    )

    validar_dataset(resultado, args.eventos, args.dias)

    carpeta = Path(args.salida)
    carpeta.mkdir(parents=True, exist_ok=True)

    archivo = carpeta / "dataset_ampliado.csv"
    resultado.to_csv(archivo, index=False)

    print("Dataset guardado en:", archivo)
    print("Filas:", len(resultado))
    print("Columnas:", len(resultado.columns))
