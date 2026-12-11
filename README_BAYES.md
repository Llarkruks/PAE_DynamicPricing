# Métodos bayesianos en STADIUM IQ

Guía de los archivos nuevos que implementan el documento
*Métodos bayesianos para la fijación dinámica de precios* (Eric, diciembre 2026).

> **No se ha modificado ningún archivo existente.** Todo está en archivos nuevos
> que *importan* las funciones del equipo. Al final hay una sección que explica
> qué habría que tocar si el equipo decide integrarlo en la API y la web.

---

## 1. La idea en 30 segundos

La PDE actual calcula la política de precios **una sola vez**, con la predicción
inicial de XGBoost. Si la demanda real es menor (por ejemplo, el 30 % de la
prevista), la PDE sigue guardando entradas para venderlas caras más tarde… y se
queda con ellas.

La solución bayesiana resume el error de XGBoost en un número **θ**:

```
demanda real ~ NB( r = 9 , media = θ · μ_XGBoost )
```

* Empezamos creyendo que θ ≈ 1 (el **prior**: XGBoost acierta en media).
* Cada día miramos las ventas y corregimos la creencia (el **posterior**).
* Con el θ corregido, **volvemos a resolver Bellman** y elegimos el precio de hoy.

---

## 2. Archivos nuevos

| Archivo | Qué hace | Apartado del documento |
|---|---|---|
| `bayes_demanda.py` | Matemática bayesiana pura: verosimilitud NB con censura, `PosteriorTheta` (rejilla), `PosteriorGammaPoisson` (fórmula cerrada para comprobar), `PosteriorThetaGamma` (fase 5, θ y elasticidad γ), `prior_por_momentos` | 2.1 – 2.6, 4.1 |
| `bellman_bayes.py` | `resolver_bellman(...)`: la ecuación de Bellman (10) sin llamar a XGBoost, con demanda θ·μ o una mezcla de varios θ. Vectorizada (≈70 veces más rápida que el bucle original) | 3.1, 3.2, 4.2 |
| `simulacion_bayesiana.py` | Monte Carlo con las 3 políticas de siempre + PDE bayesiana (equivalente cierto), PDE predictiva, Thompson sampling, oráculo y, opcional, la 2D. Calcula el *regret* | 3.2, 3.3, 4.3, 4.4 |
| `validar_bayes.py` | El experimento completo: 8 casos × θ real ∈ {0,3; 0,6; 1,0; 1,3} + θ aleatorio × 300 réplicas | 4.4 |
| `optimizacion_bayesiana_xgb.py` | `prior`: prior empírico α0, β0 con el test de XGBoost. `optuna`: búsqueda de hiperparámetros con TPE | 2.6, 3.4 |
| `montecarlo_ampliado_bayes.py` | El Monte Carlo ampliado del equipo (`montecarlo_ampliado.py`, el que usa la web) con la estrategia `pde_bayesiana` añadida. Las 3 estrategias de siempre dan exactamente los mismos números | Integración en la app |
| `api_bayes.py` | API de demostración en el puerto 8002 (posterior de θ y una temporada simulada día a día) | Fase 6 |
| `tests/test_bayes.py` | 14 pruebas: convergencia, rejilla = fórmula cerrada, censura, Bellman con θ=1 idéntico al original, mismos resultados que `simular()`, etc. | Tabla 1 |

### Cómo encaja cada pieza

```
integracion_xgboost_pde.resolver()          (del equipo, sin cambios)
        │  XGBoost -> medias_latentes μ[día, stock, precio]   (lo lento, se hace 1 vez)
        ▼
simulacion_bayesiana.simular_bayes()
        │  cada día de cada réplica:
        │    1. elegir θ  (media del posterior / muestra / mezcla)
        │    2. bellman_bayes.resolver_bellman(θ·μ)   -> precio de hoy   (rápido, con caché)
        │    3. simular la demanda real con θ_real
        │    4. bayes_demanda.PosteriorTheta.actualizar(ventas, μ, stock)
        ▼
resumen: ingresos, percentiles, ocupación, agotamiento, regret
```

---

## 3. Cómo ejecutarlo (Windows, PowerShell, desde la carpeta del proyecto)

```powershell
.\.venv\Scripts\Activate.ps1

# 0) Dataset ampliado de la fase 2 (una vez, ~15 s). Lo usan la PDE del
#    equipo y todos estos scripts: resultados_fase2/dataset_ampliado.csv
python ampliar_dataset.py

# 1) Pruebas (unos segundos)
python -m pytest tests/test_bayes.py -v

# 2) Prior empírico (2 segundos). Crea resultados/prior_empirico.json
python optimizacion_bayesiana_xgb.py prior

# 3) Un evento: EV0186 (baloncesto) con demanda real del 30 % (unos 25 s)
python simulacion_bayesiana.py --evento EV0186 --dia 10 --theta-real 0.3
python simulacion_bayesiana.py --evento EV0186 --dia 10 --theta-aleatorio
python simulacion_bayesiana.py --evento EV0186 --dia 10 --theta-real 0.6 --con-2d

# 4) Experimento completo para la memoria (unos 10-20 min)
python validar_bayes.py --prior debil
python validar_bayes.py --prior empirico
python validar_bayes.py --replicas 20          # versión rápida para probar

# 5) Optimización de hiperparámetros (necesita: pip install optuna)
python optimizacion_bayesiana_xgb.py optuna --pruebas 30

# 6) API de demostración (a la vez que las otras dos)
uvicorn api_bayes:app --reload --port 8002
#    abrir http://localhost:8002/docs
```

Nota: si `simulacion_bayesiana.py` encuentra `resultados/prior_empirico.json`
usa ese prior (por deporte); si no, usa Gamma(4, 4). Se puede forzar con
`--alpha0 4 --beta0 4`.

---

## 4. Resultados obtenidos (300 réplicas, números aleatorios comunes)

> **Actualizado el 11/12/2026 con el dataset ampliado de la fase 2** (`resultados_fase2/dataset_ampliado.csv`)
> y el modelo XGBoost reentrenado por el equipo. Los 8 casos los elige la misma
> función de siempre (2 por deporte, día 10, stock 50-150), pero ahora son otros
> eventos. Los resultados con el dataset antiguo están al final de esta sección.

### Media de los 8 casos, % de ingresos frente a la PDE actual (prior débil Gamma(4,4))

| Escenario | XGBoost inmediato | PDE bayesiana EC | Predictiva | Thompson | Oráculo |
|---|---|---|---|---|---|
| θ = 0,3 | +0,18 % | **+0,54 %** | +0,53 % | +0,43 % | +0,61 % |
| θ = 0,6 | −0,97 % | +0,08 % | +0,08 % | +0,04 % | +0,08 % |
| θ = 1,0 | −2,17 % | −0,01 % | −0,01 % | −0,12 % | 0 % |
| θ = 1,3 | −2,77 % | +0,01 % | +0,01 % | −0,08 % | +0,05 % |
| θ aleatorio | −2,40 % | +0,06 % | +0,06 % | +0,01 % | +0,21 % |

Casos con más margen (θ = 0,3, % frente a XGBoost inmediato):

| Caso | PDE actual | PDE bayesiana | Oráculo |
|---|---|---|---|
| EV0186 / general (baloncesto) | −1,88 % | +0,22 % | +0,44 % |
| EV0169 / general (fútbol) | −1,07 % | +0,18 % | +0,31 % |
| EV0132 / standard (running) | −0,45 % | +0,18 % | +0,45 % |

**Lectura con el dataset nuevo:**

1. **El problema del Mid-Term casi ha desaparecido.** Con el nuevo dataset y el
   modelo reentrenado, la PDE solo pierde un 0,17 % de media frente a la política
   inmediata con demanda del 30 % (antes, −3,15 %). El oráculo, que conoce la
   demanda real, solo gana un 0,6 % a la PDE: hay muy poco margen de mejora.
2. **La PDE bayesiana sigue haciendo su trabajo**: recupera casi todo ese margen
   (+0,54 % de +0,61 % posible), vuelve positivos los casos en los que la PDE perdía
   (EV0186: de −1,88 % a +0,22 %) y no pierde nada cuando XGBoost acierta (−0,01 %).
3. La PDE (actual o bayesiana) supera a la política inmediata en un 2-3 %; antes era
   un 16 %. Ese cambio viene del dataset/modelo nuevo, no de los métodos bayesianos.
4. Prior empírico recalculado: casi igual que antes (XGBoost se equivoca ±17 % por
   evento; α0≈β0≈25-40 según deporte). Con él, la mejora a θ = 0,3 baja a +0,22 %.

Tablas completas en `resultados/validacion_bayes/<prior>/`.

### Resultados con el dataset ANTIGUO (`dataset_multideporte_EQUIPO.csv`, 8/12/2026)

En EV0253 / general con θ = 0,3 la PDE perdía un −8,57 % frente a la inmediata y la
PDE bayesiana lo reducía a −2,14 %; con θ = 0,6 pasaba de −1,20 % a +3,53 %. En la
media de los 8 casos (prior débil) la mejora frente a la PDE era +2,56 % (θ = 0,3) y
+2,67 % (θ = 0,6). Archivos en `resultados/validacion_bayes_dataset_antiguo/`.

### Optimización de hiperparámetros con Optuna (60 pruebas, TPE) — dataset ampliado

| | MAE validación | MAE test |
|---|---|---|
| Configuración actual del equipo (profundidad 4, tasa 0,05, 350 árboles) | 7,393 | 7,444 |
| Mejor de Optuna (profundidad 7, tasa 0,011, 700 árboles, colsample 0,70) | 7,313 | 7,332 |

Con el dataset ampliado **Optuna sí mejora un poco**: el MAE en test baja de 7,44 a
7,33 entradas (−1,5 %). La mejora se ve igual en validación y en test, así que no es
casualidad de una partición. Con 25 pruebas se obtenía casi lo mismo (7,35).
Árboles más profundos y una tasa de aprendizaje más baja aprovechan mejor las
variables nuevas de la fase 2. Para usarlo habría que cambiar los valores de
`build_model()` en `multisport_model.py` y reentrenar (decisión del equipo).

Con el dataset antiguo no había mejora (6,964 frente a 6,968 en test);
ver `resultados/optuna_mejores_parametros_dataset_antiguo.json`.

---|---|---|
| Configuración actual del equipo | 7,032 | 6,964 |
| Mejor de Optuna (profundidad 5, tasa 0,028, 550 árboles) | 7,021 | 6,968 |

La configuración actual ya está prácticamente en el óptimo: Optuna no mejora el
MAE de forma apreciable. Es un resultado útil para la memoria (justifica los
hiperparámetros elegidos) y **no hace falta reentrenar el modelo**.

---

## 5. Integración en la app (APLICADA el 11/12/2026 en la copia local de Eric, sin push)

La página **«Comparar estrategias»** (`MonteCarloPanel.jsx`) ya compara precio fijo,
XGBoost inmediato y XGBoost + PDE con demanda del 30, 60, 100 y 130 %, llamando a
`/api/v7/custom/montecarlo`. Para añadir la PDE bayesiana como 4.ª estrategia:

**`api_multisport.py`** (función `montecarlo_custom`), 4 cambios:

```python
# 1) Importar (junto al resto de imports de Monte Carlo):
from montecarlo_ampliado_bayes import evaluar_montecarlo_bayes

# 2) Cambiar la llamada:
detalle, resumen = evaluar_montecarlo_bayes(resultado, simulaciones=replicas, semilla=42)

# 3) Añadir al diccionario mapa_estrategias:
"pde_bayesiana": "PDE_bayes_EC",

# 4) Cambiar la comprobación  if len(resultados) != 3:  por  != 4
```

**`frontend/src/pages/MonteCarloPanel.jsx`**: añadir una línea a cada diccionario:

```js
// STRATEGIES
PDE_bayes_EC: "Multiperíodo bayesiana",
// STRATEGY_DETAILS
PDE_bayes_EC: "XGBoost + PDE que aprende la demanda real con las ventas de cada día",
// COLORS
PDE_bayes_EC: "#ffb86b",
```

La tabla, el gráfico y el «ganador» de cada escenario la incluyen solos.

Otras mejoras opcionales:

* (No hecho) `integracion_xgboost_pde.py`: sustituir el doble bucle de Bellman de `resolver()` por
  `resolver_bellman(...)`, que da los mismos números y es mucho más rápido.
* (No hecho) `api_multisport.py`: `app.include_router(router)` con `from api_bayes import router`
  para tener `/api/bayes/...` en el puerto 8001.
* `requirements.txt`: añadir `optuna` (no hecho) (solo para `optimizacion_bayesiana_xgb.py optuna`).

---

## 6. Limitaciones (como en el apartado 4.6)

* θ corrige el **nivel** de la demanda, no la elasticidad. La política 2D
  (`--con-2d`) lo intenta, pero con 10 días y pocos cambios de precio aprende γ mal
  y en EV0253 (dataset antiguo) rindió algo peor que la 1D.
* **Datos sintéticos**: la simulación usa el mismo modelo NB que la política, lo
  que favorece al método. No es una validación con ventas reales.
* Variables de histórico y marketing fijas en el día inicial, como la PDE actual.
* La media posterior se redondea al punto de rejilla más cercano (separación
  0,015) para reutilizar políticas ya calculadas; el efecto es despreciable.
