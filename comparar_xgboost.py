
import json
from pathlib import Path

import numpy as np
import pandas as pd

from xgboost import XGBRegressor
from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import (
    mean_absolute_error,
    mean_squared_error,
    r2_score
)

from generar_dataset import EXCLUDE_FEATURES


NUEVAS = [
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

ARCHIVO = Path("resultados_fase2/dataset_ampliado.csv")
df = pd.read_csv(ARCHIVO, low_memory=False)

y = df["sales_next_period"].astype(float)

# Separar eventos completos entre train y test
split = GroupShuffleSplit(
    n_splits=1,
    test_size=0.2,
    random_state=2026
)

train_idx, test_idx = next(
    split.split(df, y, groups=df["event_id"])
)

# Variables del generador anterior
originales = [
    col for col in df.columns
    if col not in EXCLUDE_FEATURES
    and col not in NUEVAS
]

ampliadas = originales + NUEVAS


def preparar_features(columnas):
    X_train = pd.get_dummies(
        df.iloc[train_idx][columnas],
        dtype=float
    )

    X_test = pd.get_dummies(
        df.iloc[test_idx][columnas],
        dtype=float
    )

    X_test = X_test.reindex(
        columns=X_train.columns,
        fill_value=0
    )

    return X_train, X_test


resultados = {}

for nombre, columnas in [
    ("original", originales),
    ("ampliado", ampliadas)
]:
    X_train, X_test = preparar_features(columnas)

    modelo = XGBRegressor(
        n_estimators=180,
        max_depth=5,
        learning_rate=0.055,
        subsample=0.85,
        colsample_bytree=0.85,
        objective="reg:squarederror",
        tree_method="hist",
        random_state=42,
        n_jobs=4
    )

    modelo.fit(
        X_train,
        y.iloc[train_idx]
    )

    predicciones = np.maximum(
        modelo.predict(X_test), 0
    )

    resultados[nombre] = {
        "n_features": X_train.shape[1],
        "MAE": float(mean_absolute_error(
            y.iloc[test_idx], predicciones
        )),
        "RMSE": float(np.sqrt(mean_squared_error(
            y.iloc[test_idx], predicciones
        ))),
        "R2": float(r2_score(
            y.iloc[test_idx], predicciones
        ))
    }

    print(f"\nModelo: {nombre}")
    print(resultados[nombre])

salida = Path("resultados_fase2/comparacion_modelos.json")

with open(salida, "w", encoding="utf-8") as f:
    json.dump(
        resultados, f,
        indent=4,
        ensure_ascii=False
    )

print("\nComparación completada.")
