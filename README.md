# 🏟️ STADIUM IQ

### Smart Stadium Pricing

**Intelligent Demand Forecasting · Dynamic Ticket Pricing · Revenue Optimization**

Plataforma académica para predecir ventas de entradas, recomendar precios y comparar estrategias tarifarias en eventos deportivos.

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![XGBoost](https://img.shields.io/badge/ML-XGBoost-EC6B23?style=flat-square)
![React](https://img.shields.io/badge/Frontend-React-149ECA?style=flat-square&logo=react&logoColor=white)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Vite](https://img.shields.io/badge/Build-Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Academic](https://img.shields.io/badge/Project-Academic-777?style=flat-square)

---

## 💡 El proyecto

### ¿Cuál es el precio adecuado para una entrada deportiva?

Un precio demasiado bajo puede desaprovechar oportunidades de ingresos. Uno demasiado elevado puede reducir la demanda y dejar entradas sin vender. La decisión depende de la popularidad del evento, los días restantes, el inventario disponible, las categorías de entradas y las condiciones de cada deporte.

**STADIUM IQ** integra tres componentes complementarios:

1. **XGBoost:** predice las ventas del próximo período ante diferentes precios candidatos.
2. **Programación Dinámica Estocástica (PDE):** determina una política de precios considerando los ingresos inmediatos y las oportunidades de los días futuros.
3. **Monte Carlo:** compara políticas de precio fijo, optimización inmediata y XGBoost + PDE en múltiples escenarios de demanda.

El prototipo está orientado a cuatro deportes: **fútbol, baloncesto, tenis y running**.

> **IMPORTANTE:** Proyecto académico desarrollado con datos sintéticos. Los resultados permiten comprobar el funcionamiento interno del sistema y estudiar escenarios hipotéticos, pero no constituyen una validación con ventas reales ni garantizan incrementos de ingresos en el mercado.

---

## 📊 STADIUM IQ en cifras

|   Dataset multideporte   |        Modelo predictivo         |             Evaluación             |
| :----------------------: | :------------------------------: | :--------------------------------: |
|    **1.000 eventos**     |    **2 modos:** Direct y Rate    |    **4 escenarios de demanda**     |
|      **4 deportes**      | **800 / 200 eventos** train/test | **300 simulaciones** por escenario |
| **60.000 observaciones** |    **99 columnas en Fase 2**     |    **3 estrategias de precios**    |

### Actualización de diciembre de 2026 — Fase 2

Durante esta fase se ha ampliado el dataset sintético y actualizado el sistema predictivo y de optimización.

Las principales mejoras realizadas son:

- Ampliación del diccionario conceptual hasta 159 variables.
- Incorporación de 11 nuevas columnas al generador de datos.
- Generación de un dataset con 60.000 observaciones y 99 columnas.
- Comparación entre XGBoost con 113 y 124 características codificadas.
- Reentrenamiento de XGBoost Direct y Rate.
- Integración del nuevo predictor con la PDE.
- Actualización del sistema Monte Carlo para evaluar cuatro escenarios de demanda.
- Validación experimental inicial sobre un evento de fútbol.

**La integración de los nuevos modelos con FastAPI y React está pendiente de completar y verificar.**

Los resultados de la fase anterior se conservan como referencia histórica y se presentan por separado.

### Deportes compatibles

|      ⚽ Fútbol      |       🏀 Baloncesto        |      🎾 Tenis      |        🏃 Running        |
| :-----------------: | :------------------------: | :----------------: | :----------------------: |
| Partidos y estadios | Pabellones y competiciones | Torneos y sesiones | Carreras e inscripciones |

---

## 🖥️ Funcionalidades

La plataforma original ofrece las siguientes secciones desde el menú lateral.

### 01 — Inicio

Presentación del proyecto y accesos al simulador, el comparador de estrategias y el historial de eventos.

### 02 — Simulador multideporte

- Configuración del deporte, categoría y características del evento.
- Selección de días restantes e inventario disponible.
- Predicción de ventas con XGBoost para diferentes precios candidatos.
- Recomendación principal mediante XGBoost + PDE.
- Visualización de ventas previstas para el próximo día e ingresos esperados.

La recomendación de la PDE considera todo el horizonte temporal restante. No debe confundirse con la optimización inmediata de XGBoost, que únicamente maximiza los ingresos del siguiente período.

### 03 — Historial de eventos

Consulta de los eventos guardados y sus configuraciones, reutilizables para ejecutar comparaciones de políticas.

### 04 — Comparador de estrategias

Página de evaluación de precios mediante Monte Carlo.

Permite comparar:

| Estrategia            | Criterio                                                                 |
| --------------------- | ------------------------------------------------------------------------ |
| **Precio fijo**       | Mantiene el precio de referencia.                                        |
| **XGBoost inmediato** | Maximiza el ingreso esperado del siguiente día.                          |
| **XGBoost + PDE**     | Maximiza el ingreso acumulado esperado considerando tiempo e inventario. |

El comparador presenta ingresos medios, ocupación, probabilidad de agotamiento y percentiles 5 y 95, además de gráficos y conclusiones.

El análisis de sensibilidad utiliza escenarios del **30 %, 60 %, 100 % y 130 %** de demanda respecto a la previsión de referencia.

En la interfaz anterior, la comparación utiliza por defecto 100 réplicas y una dispersión binomial negativa hipotética con parámetro `r = 9`.

La versión ampliada de Monte Carlo permite realizar 300 simulaciones por escenario desde Python.

### 05 — Simulador original

Primer prototipo, centrado en fútbol, conservado para mostrar la evolución del proyecto hacia una arquitectura multideporte.

---

## 🧠 ¿Cómo funciona?

El sistema sigue esta arquitectura:

**Datos del evento → XGBoost → Predicción de demanda → PDE → Política de precios → Monte Carlo → Evaluación de ingresos y riesgo**

### 1. Dataset sintético

El sistema utiliza un dataset multideporte que representa la evolución diaria de las ventas.

Cada fila corresponde a:

**Evento + Categoría de entrada + Día de comercialización**

Se contemplan 1.000 eventos, cuatro deportes, dos categorías por evento y 30 días de comercialización.

La ampliación de la Fase 2 ha permitido disponer de **60.000 observaciones con 99 columnas**.

### 2. Predicción de demanda: XGBoost

El sistema contempla dos enfoques:

| Modo       | Qué predice                                             |
| ---------- | ------------------------------------------------------- |
| **Direct** | Número de entradas vendidas durante el próximo período. |
| **Rate**   | Tasa de ventas respecto al inventario disponible.       |

**Rate es el modo predeterminado** en las simulaciones de optimización.

El modelo recibe información sobre el evento, el precio, los días restantes, el inventario y diferentes características temporales, económicas y deportivas.

### 3. Optimización mediante PDE

La Programación Dinámica Estocástica utiliza las predicciones de XGBoost para determinar el precio que maximiza los ingresos esperados acumulados.

El estado principal está formado por:

- Días restantes.
- Inventario disponible.

Los precios candidatos se calculan utilizando cinco multiplicadores:

**0,8 · 0,9 · 1,0 · 1,1 · 1,2**

Estos precios respetan los límites mínimo y máximo establecidos.

La PDE utiliza la ecuación de Bellman:

`V(t,s) = max E[p · min(D,s) + V(t−1, s−min(D,s))]`

Donde:

- `t`: días restantes.
- `s`: inventario disponible.
- `p`: precio candidato.
- `D`: demanda aleatoria.
- `V(t,s)`: ingreso acumulado esperado desde ese estado.

La demanda se representa mediante una distribución binomial negativa, cuya media se estima a partir de las predicciones de XGBoost.

### 4. Evaluación mediante Monte Carlo

Monte Carlo permite simular diferentes evoluciones de la demanda y comparar estrategias de precios.

Se utilizan números aleatorios compartidos entre las distintas estrategias para facilitar una comparación más consistente.

Los escenarios contemplados son:

| Escenario | Factor de demanda |
| --------- | ----------------: |
| Muy baja  |              0,30 |
| Baja      |              0,60 |
| Normal    |              1,00 |
| Alta      |              1,30 |

El parámetro de dispersión de referencia es `r = 9`, definido como hipótesis experimental y no calibrado con ventas reales.

---

## 🆕 Ampliación del dataset — Fase 2

### Objetivo

La ampliación del dataset busca incorporar información adicional que pueda mejorar la representación de la demanda y aportar mayor variedad a los escenarios de comercialización.

Se ha ampliado el diccionario conceptual de 74 a 159 variables, aunque no todas se han implementado todavía.

Para esta primera ampliación se seleccionaron doce variables. Una de ellas, `event_month`, ya existía en el generador, por lo que se incorporaron once columnas adicionales.

### Variables incorporadas

| Variable                      | Descripción                                           |
| ----------------------------- | ----------------------------------------------------- |
| `event_month`                 | Mes de celebración del evento.                        |
| `event_start_hour`            | Hora de inicio del evento deportivo.                  |
| `days_since_price_change`     | Días desde el último cambio de precio.                |
| `final_price_with_fees`       | Precio final con tasas y gastos de gestión.           |
| `sales_last_3_days`           | Ventas registradas durante los tres días anteriores.  |
| `sales_last_7_days`           | Ventas registradas durante los siete días anteriores. |
| `social_media_interest`       | Índice sintético de interés en redes sociales.        |
| `competing_events_count`      | Número de eventos competidores.                       |
| `weather_alert`               | Existencia de una alerta meteorológica.               |
| `displayed_reference_price`   | Precio de referencia mostrado al comprador.           |
| `urgency_message_shown`       | Indica si se muestra un mensaje de urgencia.          |
| `displayed_remaining_tickets` | Número de entradas disponibles mostrado al comprador. |

### Generación de las nuevas variables

Las variables se generan utilizando reglas definidas previamente.

Entre los factores considerados se encuentran:

- Estacionalidad y horario de celebración.
- Coste total de la entrada.
- Interés social.
- Competencia de otros eventos.
- Condiciones meteorológicas.
- Historial de ventas y cambios de precio.

También se introducen variables relacionadas con el neuromarketing, como los mensajes de urgencia y la presentación del precio de referencia.

Sin embargo, no se presupone que estas variables psicológicas incrementen automáticamente la demanda. Sus efectos requieren validación mediante experimentos o datos reales.

### Generar un dataset de prueba

```bash
python3 ampliar_dataset.py --eventos 8 --dias 30 --salida resultados_prueba
```

Resultado:

- 8 eventos.
- 480 observaciones.
- 99 columnas.

### Generar el dataset completo

```bash
python3 ampliar_dataset.py --eventos 1000 --dias 30 --salida resultados_fase2
```

Resultado:

- 1.000 eventos.
- 60.000 observaciones.
- 99 columnas.

El dataset se guarda en:

`resultados_fase2/dataset_ampliado.csv`

El script incluye validaciones para comprobar que las ventas no superan el stock y que los registros mantienen coherencia temporal y de inventario.

---

## 📈 Resultados experimentales

### 1. Comparación de XGBoost anterior y ampliado

Se ha realizado una comparación utilizando el mismo dataset ampliado y separando eventos completos entre entrenamiento y prueba.

| Modelo       | Características |       MAE |       RMSE |         R² |
| ------------ | --------------: | --------: | ---------: | ---------: |
| Anterior     |             113 |     7,668 |     15,031 |     0,7327 |
| **Ampliado** |         **124** | **7,546** | **14,685** | **0,7449** |

Las nuevas características han permitido reducir ligeramente el error de predicción dentro del entorno sintético.

La comparación se ha realizado reentrenando ambos modelos sobre el mismo dataset ampliado. Por tanto, no representa una comparación directa con el archivo de modelo serializado del cuatrimestre anterior.

Ejecutar:

```bash
python3 comparar_xgboost.py
```

Los resultados se guardan en:

`resultados_fase2/comparacion_modelos.json`

### 2. Entrenamiento de XGBoost multideporte ampliado

El modelo se ha entrenado utilizando:

- 800 eventos para entrenamiento.
- 200 eventos para prueba.
- 48.000 observaciones de entrenamiento.
- 12.000 observaciones de prueba.

Resultados:

| Modelo           | MAE (entradas) | RMSE (entradas) |         R² |
| ---------------- | -------------: | --------------: | ---------: |
| Direct           |      **7,384** |          14,148 |     0,7481 |
| Rate             |          7,427 |      **14,000** | **0,7533** |
| Baseline (media) |         12,420 |          26,246 |     0,1330 |

El modo Direct presenta un MAE ligeramente inferior, mientras que Rate obtiene un RMSE y un R² algo mejores.

Se mantiene **Rate como opción predeterminada** para la integración con la PDE.

Entrenar:

```bash
python3 multisport_model.py train
```

El entrenamiento genera:

- `multisport_model.joblib`
- `multisport_model_metrics.json`

### 3. Predicciones individuales

También se ha comprobado el funcionamiento del predictor con diferentes eventos.

| Evento | Deporte | Precio recomendado | Ventas previstas |
| ------ | ------- | -----------------: | ---------------: |
| EV0001 | Fútbol  |            58,24 € |             13,0 |
| EV0003 | Tenis   |            73,05 € |             12,7 |

Estas recomendaciones corresponden a una optimización inmediata de un día, no a la política completa de la PDE.

Ejemplos:

```bash
python3 multisport_model.py simulate --sport football --event EV0001 --category 1 --mode rate
```

```bash
python3 multisport_model.py simulate --sport tennis --category 1 --mode rate
```

### 4. Integración de XGBoost y PDE ampliados

La nueva versión de la PDE se ha conectado con el modelo XGBoost ampliado.

Se han adaptado las variables dependientes del precio, el inventario y el período de comercialización para construir escenarios coherentes.

#### Prueba de tres días

Evento `EV0001`, categoría general:

- Inventario disponible: 109 entradas.
- Precio recomendado: **28,24 €**.
- Ventas previstas del siguiente día: **9,29**.
- Ingresos acumulados esperados: **808,81 €**.

#### Prueba de quince días

Evento `EV0001`, categoría general:

- Inventario disponible: 219 entradas.
- Precio recomendado: **31,77 €**.
- Ventas previstas del siguiente día: **11,13**.
- Ingresos acumulados esperados: **5.127,49 €**.

Ejecutar:

```bash
python3 integracion_xgboost_pde.py --evento EV0001 --categoria general --dia 15 --modo rate --guardar
```

La PDE utiliza el nuevo modelo predictivo y mantiene la estructura de optimización mediante Bellman.

### 5. Evaluación Monte Carlo ampliada

Se han realizado 300 simulaciones por escenario para el evento `EV0001`, categoría general, con quince días restantes.

Se comparan las estrategias de precio fijo, XGBoost inmediato y XGBoost + PDE.

#### Ingresos medios

| Escenario     | Precio fijo | XGBoost inmediato |  XGBoost + PDE |
| ------------- | ----------: | ----------------: | -------------: |
| Demanda 30 %  |  1.342,46 € |    **1.480,13 €** |     1.478,62 € |
| Demanda 60 %  |  2.704,92 € |    **2.904,20 €** |     2.894,15 € |
| Demanda 100 % |  4.673,84 € |        5.039,78 € | **5.086,81 €** |
| Demanda 130 % |  6.579,80 € |    **6.962,73 €** |     6.955,61 € |

En el escenario de demanda normal:

- La PDE mejora los ingresos medios un **8,84 %** frente al precio fijo.
- La PDE mejora los ingresos medios un **0,93 %** frente a XGBoost inmediato.

#### Ocupación

| Estrategia        | Demanda normal | Demanda alta |
| ----------------- | -------------: | -----------: |
| Precio fijo       |         60,5 % |       85,1 % |
| XGBoost inmediato |         68,9 % |       89,4 % |
| XGBoost + PDE     |     **72,8 %** |   **93,7 %** |

Estos resultados indican que, en el caso analizado, la PDE consigue una mayor ocupación media del inventario disponible.

Sin embargo, no siempre genera los mayores ingresos. Su ventaja depende del escenario de demanda.

Ejecutar:

```bash
python3 montecarlo_ampliado.py --evento EV0001 --categoria general --dia 15 --simulaciones 300
```

Los resultados se guardan en:

`resultados_fase2/montecarlo/`

Esta evaluación ampliada se ha realizado inicialmente para un evento de fútbol. Todavía no constituye una validación multideporte completa.

---

## 📚 Resultados de la fase anterior

Los siguientes resultados corresponden al desarrollo del cuatrimestre anterior y se conservan como referencia histórica.

No deben confundirse con los resultados de la ampliación actual.

### 1. XGBoost multideporte anterior

| Modelo         |       MAE |       RMSE |         R² |
| -------------- | --------: | ---------: | ---------: |
| XGBoost Direct |     6,982 |     13,848 |     0,7654 |
| XGBoost Rate   | **6,964** | **13,747** | **0,7688** |
| Baseline       |    12,167 |     26,461 |     0,1434 |

### 2. Validación multideporte anterior

Se evaluaron ocho casos, dos por disciplina deportiva, con diez días de horizonte y 300 simulaciones Monte Carlo por caso.

La PDE obtuvo mayores ingresos medios que la estrategia inmediata en siete de ocho casos.

| Deporte    | Mejora media PDE frente a XGBoost inmediato |
| ---------- | ------------------------------------------: |
| Fútbol     |                                    +15,08 % |
| Baloncesto |                                    +15,59 % |
| Tenis      |                                    +21,20 % |
| Running    |                                    +12,77 % |

Estos resultados son descriptivos y corresponden a eventos seleccionados. No permiten garantizar el mismo rendimiento para todos los eventos deportivos.

### 3. Análisis de sensibilidad anterior: EV0253

| Demanda | XGBoost inmediato | XGBoost + PDE | Mejora PDE |
| ------- | ----------------: | ------------: | ---------: |
| 30 %    |        1.320,34 € |    1.204,86 € |    −8,75 % |
| 60 %    |        2.446,62 € |    2.404,25 € |    −1,73 % |
| 100 %   |        2.524,64 € |    3.258,20 € |   +29,06 % |
| 130 %   |        2.500,63 € |    3.285,46 € |   +31,39 % |

Cuando la demanda es muy inferior a la prevista, una política que reserva entradas para venderlas posteriormente puede obtener menos ingresos.

Por ello, la PDE no es necesariamente superior en todos los escenarios.

### 4. Evaluación histórica V8.2

Una evaluación anterior comparó precio fijo frente a una estrategia dinámica inmediata basada en XGBoost.

Resultados:

- Mejora media de ingresos simulados: **+13,96 %**.
- Mejora global en 20 de 20 repeticiones.
- 24 eventos reservados para evaluación.
- 48 categorías de entradas.

Estos resultados pertenecen a un experimento distinto y no deben agregarse a la evaluación actual de tres estrategias.

Los archivos históricos se conservan en:

`frontend/public/validation/`

---

## 🔬 Metodología y archivos principales

| Etapa                            | Descripción                                          | Archivos clave                     |
| -------------------------------- | ---------------------------------------------------- | ---------------------------------- |
| Datos originales                 | Generación de eventos y ventas sintéticas            | `generar_dataset.py`               |
| Ampliación del dataset           | Incorporación de nuevas variables y comprobaciones   | `ampliar_dataset.py`               |
| Comparación XGBoost              | Evaluación de características anteriores y ampliadas | `comparar_xgboost.py`              |
| Entrenamiento multideporte       | XGBoost Direct y Rate                                | `multisport_model.py`              |
| Predicción                       | Preparación de escenarios de precios                 | `predictor_xgboost.py`             |
| Optimización PDE                 | Bellman y demanda binomial negativa                  | `integracion_xgboost_pde.py`       |
| Monte Carlo original             | Comparación de estrategias                           | `simulacion_montecarlo_xgboost.py` |
| Monte Carlo ampliado             | Evaluación de nuevos escenarios y modelos            | `montecarlo_ampliado.py`           |
| Validación multideporte anterior | Evaluación por disciplina                            | `validar_multideporte_stadium.py`  |
| API                              | Comunicación con la aplicación                       | `api_multisport.py`                |
| Frontend                         | Interfaz de usuario                                  | `frontend/src/pages/`              |

---

## 🛠️ Tecnologías utilizadas

| Capa                 | Herramientas                  |
| -------------------- | ----------------------------- |
| Machine Learning     | Python, XGBoost, scikit-learn |
| Datos y simulación   | Pandas, NumPy, SciPy          |
| API                  | FastAPI, Uvicorn              |
| Frontend             | React, Vite                   |
| Gráficos             | Recharts                      |
| Control de versiones | Git, GitHub y Git LFS         |

---

## 🚀 Instalación y ejecución

### Requisitos

- Python 3.10 o superior, con versiones de dependencias compatibles.
- Node.js y npm.
- Git y Git LFS.
- Conexión a Internet durante la primera instalación.

### 1. Clonar el repositorio

El repositorio original se encuentra en:

https://github.com/auroca/STADIUM-IQ-XGBoost-PDE-MonteCarlo

La rama de referencia del cuatrimestre anterior es:

`integracion-xgboost-pde-montecarlo`

Los cambios de la Fase 2 pueden no estar presentes en el commit histórico de esa rama.

```bash
git lfs install
git clone --branch integracion-xgboost-pde-montecarlo https://github.com/auroca/STADIUM-IQ-XGBoost-PDE-MonteCarlo.git
cd STADIUM-IQ-XGBoost-PDE-MonteCarlo
git lfs pull
```

Git LFS se utiliza para almacenar los datasets grandes del simulador original.

### 2. Crear el entorno virtual

En macOS o Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
```

En Windows:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Si PowerShell bloquea la activación:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

### 3. Dependencias adicionales

Para los scripts de entrenamiento y evaluación:

```bash
python3 -m pip install numpy pandas scikit-learn xgboost scipy joblib
```

Para las pruebas automatizadas:

```bash
python3 -m pip install pytest
```

### 4. Dependencias del frontend

```bash
cd frontend
npm ci
cd ..
```

### 5. Iniciar los servicios

Se necesitan tres terminales.

**Terminal 1 — Backend original**

```bash
python3 -m uvicorn main:app --reload --port 8000
```

**Terminal 2 — Backend multideporte**

```bash
python3 -m uvicorn api_multisport:app --reload --port 8001
```

**Terminal 3 — Frontend**

```bash
cd frontend
npm run dev
```

Abrir:

http://localhost:5173/

### Navegación

| Página                 | Ruta          |
| ---------------------- | ------------- |
| Inicio                 | `/`           |
| Simulador multideporte | `/multisport` |
| Historial de eventos   | `/history`    |
| Comparador             | `/validation` |
| Simulador original     | `/simulator`  |

**Nota:** estos comandos corresponden a la aplicación original. La integración completa de los modelos ampliados con FastAPI y React todavía debe comprobarse.

---

## 🔁 Reproducir la ampliación de diciembre de 2026

Todos los comandos se ejecutan desde la raíz del proyecto.

### 1. Generar el dataset de prueba

```bash
python3 ampliar_dataset.py --eventos 8 --dias 30 --salida resultados_prueba
```

### 2. Generar el dataset completo

```bash
python3 ampliar_dataset.py --eventos 1000 --dias 30 --salida resultados_fase2
```

### 3. Comparar XGBoost

```bash
python3 comparar_xgboost.py
```

### 4. Entrenar el nuevo XGBoost

```bash
python3 multisport_model.py train
```

### 5. Comprobar predicciones

```bash
python3 multisport_model.py simulate --sport football --event EV0001 --category 1 --mode rate
```

### 6. Ejecutar la PDE ampliada

```bash
python3 integracion_xgboost_pde.py --evento EV0001 --categoria general --dia 15 --modo rate --guardar
```

### 7. Ejecutar Monte Carlo ampliado

```bash
python3 montecarlo_ampliado.py --evento EV0001 --categoria general --dia 15 --simulaciones 300
```

### Archivos generados

```text
resultados_fase2/
├── dataset_ampliado.csv
├── comparacion_modelos.json
└── montecarlo/
    ├── detalle_EV0001_general_d15_rate.csv
    └── resumen_EV0001_general_d15_rate.csv
```

Es importante que `multisport_model.py` utilice `resultados_fase2/dataset_ampliado.csv` y que su lista `NUMERIC` incorpore las once columnas adicionales.

Antes de reentrenar, se recomienda conservar una copia de los modelos anteriores, porque el entrenamiento sobrescribe los artefactos existentes.

---

## 📁 Estructura del repositorio

```text
STADIUM-IQ-XGBoost-PDE-MonteCarlo/
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── Sidebar.jsx
│   │   └── pages/
│   │       ├── Dashboard.jsx
│   │       ├── Multisport.jsx
│   │       ├── History.jsx
│   │       ├── Simulator.jsx
│   │       ├── Validation.jsx
│   │       ├── Validation.css
│   │       └── MonteCarloPanel.jsx
│   └── public/
│       └── validation/
│
├── api_multisport.py
├── main.py
│
├── generar_dataset.py
├── ampliar_dataset.py
├── comparar_xgboost.py
│
├── dataset_multideporte_EQUIPO.csv
├── dataset_v2_EQUIPO_FINAL.csv
├── dataset_v2_XGBOOST_encoded_FINAL.csv
│
├── multisport_model.py
├── multisport_model.joblib
├── multisport_model_metrics.json
│
├── predictor_xgboost.py
├── integracion_xgboost_pde.py
│
├── simulacion_montecarlo_xgboost.py
├── montecarlo_ampliado.py
├── validar_multideporte_stadium.py
│
├── resultados_fase2/
│
├── train_model.py
├── pricing_optimizer.py
│
├── tests/
│   └── test_integracion_corregida.py
│
├── requirements.txt
└── README.md
```

---

## ⚠️ Limitaciones

### Datos sintéticos

El sistema ha sido desarrollado utilizando datos generados mediante simulación.

Las métricas predictivas y los resultados económicos no representan necesariamente el comportamiento real de los consumidores.

### Variables de neuromarketing

Algunas variables representan elementos de presentación comercial, percepción de urgencia y anclaje del precio.

Sus efectos psicológicos no han sido contrastados mediante experimentos con consumidores.

### Modelo de incertidumbre

La distribución binomial negativa utiliza parámetros hipotéticos, como `r = 9`, que no han sido calibrados con ventas reales.

### Dependencia del predictor

Monte Carlo utiliza estimaciones de demanda derivadas de XGBoost.

Por ello, la evaluación permite estudiar el funcionamiento del sistema, pero no constituye una validación externa completamente independiente.

### Estado simplificado de la PDE

El estado de Bellman considera principalmente tiempo e inventario.

Algunas variables nuevas, como `sales_last_3_days`, `sales_last_7_days` y `days_since_price_change`, permanecen fijas durante la evaluación de determinados estados futuros.

Para representarlas exactamente sería necesario ampliar el estado de la PDE o desarrollar una aproximación específica.

### Evaluación multideporte de la ampliación

La nueva versión de Monte Carlo se ha evaluado inicialmente con un evento de fútbol.

La evaluación multideporte anterior, realizada con ocho casos, corresponde a otra versión experimental y no demuestra que la nueva ampliación tenga el mismo rendimiento en las cuatro disciplinas.

### Integración con el frontend

Los nuevos scripts funcionan desde Python.

Sin embargo, todavía no se ha verificado que `api_multisport.py` y el frontend React utilicen correctamente el modelo, la PDE y Monte Carlo ampliados.

### Objetivo económico

El sistema optimiza principalmente los ingresos esperados bajo restricciones de precios.

La ocupación, la accesibilidad y la percepción de equidad son dimensiones importantes que requieren criterios adicionales de evaluación.

### Prototipo académico

La plataforma no está conectada a un sistema real de ticketing ni realiza modificaciones automáticas de precios comerciales.

---

## 🔭 Próximos pasos

1. **Integrar la Fase 2 con FastAPI:** adaptar los endpoints para utilizar el nuevo XGBoost, la PDE y Monte Carlo ampliados.
2. **Conectar React:** comprobar que el simulador y el comparador muestran las recomendaciones actualizadas.
3. **Validar la aplicación completa:** ejecutar pruebas desde el frontend hasta los modelos de Python.
4. **Ampliar la evaluación multideporte:** estudiar diferentes eventos de fútbol, baloncesto, tenis y running.
5. **Mejorar el estado de la PDE:** representar de forma más completa las variables históricas y temporales.
6. **Incorporar datos reales:** contrastar las hipótesis de demanda y elasticidad.
7. **Investigar el neuromarketing:** estudiar experimentalmente la percepción de precios, la urgencia y la aceptación del Dynamic Pricing.
8. **Explorar nuevos objetivos:** combinar ingresos, ocupación y criterios de accesibilidad.

---

### 🏟️ STADIUM IQ

**From Demand Prediction to Smarter Pricing Decisions**

Proyecto académico PAE · Smart Stadium Pricing · **2026–2027**

**Machine Learning · Stochastic Dynamic Programming · Sports Analytics**
