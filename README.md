# 🏟️ STADIUM IQ

### Smart Stadium Pricing

**Intelligent Demand Forecasting · Dynamic Ticket Pricing · Revenue Optimization**

Plataforma académica para predecir ventas de entradas, recomendar precios dinámicos y comparar estrategias tarifarias en eventos deportivos mediante Machine Learning, Programación Dinámica Estocástica y simulación Monte Carlo.

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![XGBoost](https://img.shields.io/badge/ML-XGBoost-EC6B23?style=flat-square)
![React](https://img.shields.io/badge/Frontend-React-149ECA?style=flat-square&logo=react&logoColor=white)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![Vite](https://img.shields.io/badge/Build-Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Academic](https://img.shields.io/badge/Project-Academic-777?style=flat-square)

---

## 💡 El proyecto

### ¿Cuál es el precio adecuado para una entrada deportiva?

Un precio demasiado bajo puede desaprovechar oportunidades de ingresos. Uno demasiado elevado puede reducir la demanda y dejar entradas sin vender.

La decisión depende de distintos factores:

- Popularidad e importancia del evento.
- Días restantes hasta su celebración.
- Inventario disponible y entradas vendidas.
- Categoría de entrada.
- Características específicas de cada deporte.
- Precio actual y precios alternativos.
- Historial de ventas.
- Competencia, meteorología e interés del público.

**STADIUM IQ** integra tres componentes complementarios:

1. **XGBoost:** predice las ventas del próximo período ante diferentes precios candidatos.
2. **Programación Dinámica Estocástica (PDE):** determina una política de precios considerando los ingresos inmediatos y las oportunidades de venta futuras.
3. **Monte Carlo:** evalúa las estrategias bajo incertidumbre, comparando ingresos, inventario vendido y riesgo de agotamiento.

El prototipo está orientado a cuatro deportes: **fútbol, baloncesto, tenis y running**.

> **IMPORTANTE:** STADIUM IQ es un proyecto académico desarrollado con datos sintéticos. Sus resultados permiten estudiar escenarios hipotéticos y comprobar el funcionamiento del sistema, pero no constituyen una validación con ventas reales ni garantizan incrementos de ingresos en el mercado.

---

## 🆕 Actualización — diciembre de 2026: Fase 3

### Dataset sintético de 90 días

Se ha ampliado el horizonte de generación de datos para estudiar
períodos de comercialización de hasta 90 días.

La configuración experimental utilizada incluye:

| Característica | Valor |
| --- | --- |
| Eventos | 1.000 |
| Deportes | Fútbol, baloncesto, tenis y running |
| Categorías | 2 por evento |
| Días de comercialización | 90 |
| Observaciones | 180.000 |
| Columnas | 99 |

Para generar el dataset calibrado:

```bash
python3 ampliar_dataset.py --eventos 1000 --dias 90 --salida resultados_fase3_calibrado
```

La calibración incorpora ajustes de intensidad de demanda para
horizontes de 90 días. Estos ajustes buscan reducir los agotamientos
excesivamente tempranos en el simulador.

El dataset calibrado es un recurso experimental local. No sustituye
automáticamente al dataset ni al artefacto XGBoost que utiliza la API.

### Investigación del modelo XGBoost

Se estudiaron configuraciones del predictor XGBoost utilizando
divisiones independientes por evento:

- 640 eventos para entrenamiento.
- 160 eventos para validación.
- 200 eventos reservados para prueba.

Entre los experimentos realizados se encuentran la selección de
características correlacionadas, la ampliación del historial de
ventas, la optimización de hiperparámetros y diferentes
configuraciones de entrenamiento de XGBoost.

| Configuración experimental | R² en validación |
| --- | ---: |
| XGBoost Direct ampliado | 0,5925 |
| Historial de ventas hasta 30 días | 0,6079 |
| Historial ajustado por precio | 0,6090 |
| XGBoost Poisson | 0,6104 |
| Combinación de XGBoost global y específico por deporte | 0,6113 |

El mejor R² observado en validación fue 0,6113. Los resultados
corresponden a experimentos con datos sintéticos y no deben
confundirse con las métricas históricas de la Fase 2.

No se demostró que un R² de 0,70 fuese imposible; simplemente
no se alcanzó mediante los métodos evaluados.

Los modelos experimentales no sustituyen al predictor activo de
la aplicación.

### Ampliación de la PDE hasta 30 días

La optimización mediante Programación Dinámica Estocástica
admite ahora horizontes de hasta 30 días.

Se actualizaron las restricciones y los mensajes correspondientes
en FastAPI y en la interfaz React.

La PDE continúa utilizando el predictor XGBoost para evaluar
precios candidatos y calcular políticas que consideran los
ingresos esperados de los períodos restantes.

### Monte Carlo y aprendizaje bayesiano

El comparador incorpora una cuarta estrategia de precios,
desarrollada mediante el componente bayesiano:

1. Precio fijo.
2. XGBoost inmediato.
3. XGBoost + PDE.
4. XGBoost + PDE bayesiana.

El componente bayesiano permite actualizar estimaciones de
demanda durante la simulación a partir de las observaciones.

La implementación utiliza, entre otros, los módulos:

- `bayes_demanda.py`
- `bellman_bayes.py`
- `simulacion_bayesiana.py`
- `montecarlo_ampliado_bayes.py`

Monte Carlo y su extensión bayesiana permiten evaluar políticas
con horizontes de hasta 30 días.

### Validaciones realizadas

Se realizaron las siguientes comprobaciones:

- Compilación correcta de la API FastAPI.
- Compilación correcta del frontend mediante Vite.
- 14 pruebas automatizadas bayesianas superadas.
- Ejecución de la PDE con 15, 16 y 30 días.
- Ejecución de Monte Carlo clásico con esos horizontes.
- Ejecución de Monte Carlo bayesiano con esos horizontes.
- Prueba funcional desde React con un evento personalizado de
  26 días y 400 entradas disponibles.

En las pruebas directas de integración se utilizó un inventario
reducido de hasta cinco entradas y tres simulaciones por estrategia,
para comprobar primero la compatibilidad funcional.

Estas comprobaciones no equivalen a una evaluación exhaustiva
del rendimiento para inventarios grandes ni a una validación
económica con datos reales.

### Archivos principales de esta ampliación

- `generar_dataset.py`: calibración para horizontes de 90 días.
- `ampliar_dataset.py`: generación del dataset ampliado.
- `integracion_xgboost_pde.py`: optimización multiperíodo.
- `api_multisport.py`: endpoints de PDE y Monte Carlo.
- `frontend/src/pages/Multisport.jsx`: simulador multideporte.
- `frontend/src/pages/MonteCarloPanel.jsx`: comparador de estrategias.
- `montecarlo_ampliado_bayes.py`: evaluación con estrategia bayesiana.

El desarrollo de esta fase se ha publicado en la rama
`feature/dataset-90dias`.

Los scripts temporales de diagnóstico, los datasets generados y
las copias de seguridad no forman parte de la entrega del código.

---

## 📊 STADIUM IQ en cifras

| Dataset multideporte      | Modelo predictivo                | Evaluación                               |
| ------------------------- | -------------------------------- | ---------------------------------------- |
| **1.000 eventos**         | **2 modos:** Direct y Rate       | **4 escenarios de demanda**              |
| **4 deportes**            | **800 / 200 eventos** train/test | **Hasta 300 simulaciones** por escenario |
| **60.000 observaciones**  | **XGBoost ampliado**             | **4 estrategias de precios**             |
| **99 columnas en Fase 2** | **PDE multiperíodo**             | **Monte Carlo integrado en React**       |

### Actualización de diciembre de 2026 — Fase 2

Durante esta fase se ha ampliado el dataset sintético y actualizado el sistema predictivo y de optimización.

Las principales mejoras realizadas son:

- Ampliación del diccionario conceptual hasta 159 variables.
- Incorporación de 11 nuevas columnas al generador de datos.
- Generación de un dataset con 60.000 observaciones y 99 columnas.
- Reentrenamiento de XGBoost Direct y Rate.
- Comparación experimental entre configuraciones de características.
- Análisis de la sensibilidad del modelo al precio.
- Integración de XGBoost ampliado con la PDE.
- Corrección de las variables de precio, inventario y disponibilidad utilizadas en los escenarios de la PDE.
- Actualización de Monte Carlo para comparar tres estrategias bajo cuatro escenarios de demanda.
- Integración de Monte Carlo ampliado con FastAPI.
- Adaptación del backend para conservar los eventos personalizados de React.
- Verificación funcional del comparador de estrategias desde la interfaz web.

**La integración de la Fase 2 con FastAPI y React se encuentra implementada y ha superado las pruebas funcionales realizadas.**

Los resultados de la fase anterior se conservan como referencia histórica y se presentan por separado.

### Deportes compatibles

| ⚽ Fútbol           | 🏀 Baloncesto              | 🎾 Tenis           | 🏃 Running               |
| ------------------- | -------------------------- | ------------------ | ------------------------ |
| Partidos y estadios | Pabellones y competiciones | Torneos y sesiones | Carreras e inscripciones |

---

## 🖥️ Funcionalidades

La plataforma dispone de cinco secciones principales.

### 01 — Inicio

Presentación del proyecto y acceso a sus funcionalidades principales:

- Simulador multideporte.
- Comparador de estrategias.
- Historial de eventos.
- Simulador original.

### 02 — Simulador multideporte

Permite configurar un evento deportivo personalizado y obtener recomendaciones mediante los modelos predictivos y de optimización.

Funciones disponibles:

- Selección del deporte y categoría de entrada.
- Configuración de las características del evento.
- Definición de popularidad e importancia.
- Introducción de días restantes.
- Configuración de capacidad e inventario disponible.
- Definición del precio actual y de referencia.
- Evaluación de diferentes precios candidatos mediante XGBoost.
- Recomendación de precios mediante XGBoost + PDE.
- Visualización de ventas previstas e ingresos esperados.
- Almacenamiento y actualización de eventos.

El sistema diferencia entre dos objetivos:

**XGBoost inmediato:** maximiza los ingresos previstos para el siguiente período.

**XGBoost + PDE:** maximiza los ingresos acumulados esperados durante los días restantes.

Ambas estrategias pueden recomendar precios distintos porque optimizan horizontes temporales diferentes.

### 03 — Historial de eventos

Permite consultar y gestionar los eventos personalizados guardados.

Las configuraciones almacenadas pueden reutilizarse para:

- Recuperar eventos.
- Modificar sus parámetros.
- Consultar sus recomendaciones.
- Ejecutar nuevas comparaciones de estrategias.

El sistema utiliza una base de datos SQLite local para gestionar los eventos y los usuarios de la aplicación.

### 04 — Comparador de estrategias

Página de evaluación de políticas de precios mediante Monte Carlo.

El comparador utiliza los eventos personalizados guardados y permite estudiar cuatro estrategias:

| Estrategia            | Criterio                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------- |
| **Precio fijo**       | Mantiene el precio de referencia del evento.                                              |
| **XGBoost inmediato** | Selecciona el precio que maximiza los ingresos esperados del siguiente período.           |
| **XGBoost + PDE**     | Considera los ingresos futuros y el inventario para determinar una política multiperíodo. |
| **XGBoost + PDE bayesiana** | Actualiza las estimaciones de demanda durante la simulación y adapta la política de precios. |
#### Métricas disponibles

- Ingresos medios acumulados.
- Diferencia absoluta y porcentual entre estrategias.
- Porcentaje de inventario vendido.
- Probabilidad estimada de agotamiento.
- Desviación de ingresos.
- Percentiles 5 y 95.
- Comparación visual mediante gráficos.
- Identificación de la estrategia con mayores ingresos medios.

#### Escenarios de demanda

| Escenario | Factor |
| --------- | -----: |
| Muy baja  |   0,30 |
| Baja      |   0,60 |
| Normal    |   1,00 |
| Alta      |   1,30 |

El usuario puede consultar los resultados de todos los escenarios y cambiar entre diferentes métricas sin volver a ejecutar la simulación.

#### Integración con Monte Carlo ampliado

El comparador se conecta al endpoint:

`POST /api/v7/custom/montecarlo`

FastAPI construye el escenario personalizado, ejecuta la PDE y utiliza `montecarlo_ampliado.py` para evaluar las tres estrategias.

Los resultados se transforman al formato utilizado por `MonteCarloPanel.jsx`, manteniendo las funcionalidades anteriores del frontend.

La interfaz utiliza actualmente **100 simulaciones por escenario y estrategia**.

Desde Python se han ejecutado también experimentos con **300 simulaciones por escenario y estrategia**.

El parámetro hipotético de dispersión binomial negativa utilizado por defecto es `r = 9`.

### 05 — Simulador original

Primer prototipo centrado en fútbol, conservado para mostrar la evolución del proyecto hacia una arquitectura multideporte.

Este módulo pertenece a una fase anterior y utiliza componentes propios del simulador original.

---

## 🧠 ¿Cómo funciona?

STADIUM IQ sigue una arquitectura que combina predicción, optimización y evaluación.

```text
DATOS DEL EVENTO
       |
       v
XGBOOST AMPLIADO
Predicción de ventas
       |
       v
OPTIMIZACIÓN DE PRECIOS
XGBoost inmediato / PDE
       |
       v
MONTE CARLO AMPLIADO
Simulación de demanda
       |
       v
COMPARACIÓN DE ESTRATEGIAS
Ingresos / Inventario / Riesgo
       |
       v
FASTAPI + REACT
Visualización de resultados
```

### 1. Dataset sintético

Cada observación representa una combinación de:

**Evento + Categoría de entrada + Día de comercialización**

El dataset ampliado incluye:

- 1.000 eventos.
- Cuatro deportes.
- Dos categorías de entrada por evento.
- 30 días de comercialización.
- 60.000 observaciones.
- 99 columnas.

Las ventas se generan mediante un simulador sintético, considerando las características de cada evento y las condiciones de demanda.

### 2. Predicción de demanda: XGBoost

El sistema utiliza XGBoost para estimar la demanda bajo distintos escenarios de precio.

Se entrenan dos modelos:

| Modo       | Predicción                                              |
| ---------- | ------------------------------------------------------- |
| **Direct** | Número de entradas vendidas durante el próximo período. |
| **Rate**   | Tasa de ventas respecto al inventario disponible.       |

**Rate es el modo predeterminado** para la integración con la PDE.

Los modelos utilizan información económica, temporal, deportiva, comercial y de inventario.

Las predicciones se limitan al stock disponible, evitando estimar más ventas observadas que entradas existentes.

### 3. Optimización mediante PDE

La Programación Dinámica Estocástica utiliza las predicciones de XGBoost para determinar el precio que maximiza los ingresos acumulados esperados.

El estado principal está formado por:

- Días restantes.
- Inventario disponible.

Los precios candidatos se calculan utilizando cinco multiplicadores:

**0,8 · 0,9 · 1,0 · 1,1 · 1,2**

Estos precios respetan los límites mínimo y máximo establecidos.

La optimización utiliza la ecuación de Bellman:

```text
V(t,s) = max_p E[p · min(D,s) + V(t−1, s−min(D,s))]
```

Donde:

- `t`: días restantes.
- `s`: inventario disponible.
- `p`: precio candidato.
- `D`: demanda aleatoria.
- `V(t,s)`: ingreso acumulado esperado.

La demanda potencial se representa mediante una distribución binomial negativa.

La media latente de esta distribución se ajusta numéricamente para reproducir las ventas observables previstas por XGBoost, teniendo en cuenta la limitación del inventario.

#### Corrección de escenarios de la PDE

En diciembre de 2026 se revisó la construcción de los estados que utiliza la programación dinámica.

La versión corregida sincroniza las variables deterministas de cada combinación de días, inventario y precio:

- `remaining_capacity`
- `cumulative_sales`
- `occupancy_rate`
- `remaining_capacity_pct`
- `displayed_remaining_tickets`
- `is_low_availability`
- `scarcity_level`
- `urgency_message_shown`
- `current_price`
- `candidate_price`
- `price_vs_base`
- `discount_active`
- `final_price_with_fees`
- `displayed_reference_price`
- `remaining_revenue_potential`

Esta corrección evita que el predictor reciba escenarios contradictorios, como un inventario real diferente del inventario mostrado.

Las variables históricas que no pueden reconstruirse únicamente mediante tiempo e inventario permanecen fijas durante la optimización.

### 4. Evaluación mediante Monte Carlo

Monte Carlo permite evaluar las políticas de precios bajo diferentes realizaciones de demanda.

Se comparan:

1. Precio fijo.
2. XGBoost inmediato.
3. XGBoost + PDE.

Se utilizan escenarios con distintos niveles de demanda y una distribución binomial negativa para representar la incertidumbre.

La evaluación calcula las métricas de ingresos, ventas, ocupación, variabilidad y agotamiento para cada estrategia.

El simulador ampliado utiliza números aleatorios compartidos entre las políticas para facilitar una comparación más consistente.

**Monte Carlo no garantiza que la PDE obtenga siempre mejores resultados.** Las ventajas dependen de la demanda, el inventario y el horizonte temporal considerado.

---

## 🆕 Ampliación del dataset — Fase 2

### Objetivo

La ampliación busca enriquecer la información utilizada en las predicciones y representar un mayor número de condiciones relevantes para la comercialización de entradas.

El diccionario conceptual se amplió de 74 a 159 variables.

No todas estas variables se han implementado.

En esta fase se seleccionaron doce variables. Una de ellas, `event_month`, ya existía en el generador original, por lo que se incorporaron once columnas adicionales.

### Variables incorporadas

| Variable                      | Descripción                                                |
| ----------------------------- | ---------------------------------------------------------- |
| `event_month`                 | Mes de celebración del evento; ya existía en el generador. |
| `event_start_hour`            | Hora de inicio del evento deportivo.                       |
| `days_since_price_change`     | Días desde el último cambio de precio.                     |
| `final_price_with_fees`       | Precio final con tasas y gastos de gestión.                |
| `sales_last_3_days`           | Ventas registradas durante los tres días anteriores.       |
| `sales_last_7_days`           | Ventas registradas durante los siete días anteriores.      |
| `social_media_interest`       | Índice sintético de interés en redes sociales.             |
| `competing_events_count`      | Número de eventos competidores.                            |
| `weather_alert`               | Existencia de una alerta meteorológica.                    |
| `displayed_reference_price`   | Precio de referencia mostrado al comprador.                |
| `urgency_message_shown`       | Indica si se muestra un mensaje de urgencia.               |
| `displayed_remaining_tickets` | Número de entradas disponibles mostrado al comprador.      |

### Generación de las nuevas variables

Las variables se generan utilizando reglas e hipótesis explícitas.

Entre los factores considerados se encuentran:

- Estacionalidad.
- Horario del evento.
- Precio final con tasas.
- Interés en redes sociales.
- Eventos competidores.
- Meteorología.
- Ventas de períodos anteriores.
- Cambios de precio.
- Disponibilidad de entradas.

La ampliación también modifica las trayectorias sintéticas de ventas e inventario mediante nuevos factores de demanda.

Las variables históricas de ventas se calculan utilizando períodos anteriores al período que se pretende predecir.

El generador incorpora comprobaciones de continuidad temporal y coherencia de inventario.

### Neuromarketing

Se incluyen variables relacionadas con la presentación comercial, como:

- Precio de referencia.
- Mensajes de urgencia.
- Disponibilidad mostrada.

No se presupone que estas características provoquen automáticamente un incremento de la demanda.

Sus efectos requieren validación mediante experimentos o datos reales.

### Generar un dataset de prueba

```bash
python3 ampliar_dataset.py --eventos 8 --dias 30 --salida resultados_prueba
```

El resultado esperado es:

- 8 eventos.
- 480 observaciones.
- 99 columnas.

### Generar el dataset completo

```bash
python3 ampliar_dataset.py --eventos 1000 --dias 30 --salida resultados_fase2
```

El resultado esperado es:

- 1.000 eventos.
- 60.000 observaciones.
- 99 columnas.

Dataset principal:

`resultados_fase2/dataset_ampliado.csv`

---

## 📈 Resultados experimentales

### 1. Comparación de XGBoost anterior y ampliado

Se realizó una evaluación experimental de las características originales y ampliadas utilizando datos sintéticos.

| Modelo                     |       MAE |       RMSE |         R² |
| -------------------------- | --------: | ---------: | ---------: |
| Configuración anterior     |     7,668 |     15,031 |     0,7327 |
| **Configuración ampliada** | **7,546** | **14,685** | **0,7449** |

Las nuevas características redujeron ligeramente el error en este experimento.

Esta comparación utiliza configuraciones reentrenadas para el experimento y no debe confundirse con una comparación directa de dos artefactos históricos evaluados sobre conjuntos diferentes.

Para reproducir el análisis:

```bash
python3 comparar_xgboost.py
```

Resultados:

`resultados_fase2/comparacion_modelos.json`

### 2. Entrenamiento de XGBoost multideporte

El modelo ampliado se entrenó utilizando:

- 800 eventos para entrenamiento.
- 200 eventos para prueba.
- 48.000 observaciones de entrenamiento.
- 12.000 observaciones de prueba.
- Semilla aleatoria 42.

#### Métricas

| Modelo           | MAE (entradas) | RMSE (entradas) |         R² |
| ---------------- | -------------: | --------------: | ---------: |
| Direct           |      **7,384** |          14,148 |     0,7481 |
| Rate             |          7,427 |      **14,000** | **0,7533** |
| Baseline (media) |         12,420 |          26,246 |     0,1330 |

El modelo Direct presenta un MAE ligeramente inferior.

Rate obtiene un RMSE y un R² algo mejores y se mantiene como modo predeterminado para la PDE.

Entrenar:

```bash
python3 multisport_model.py train
```

Archivos generados:

- `multisport_model.joblib`
- `multisport_model_metrics.json`

**Importante:** este comando vuelve a entrenar y sobrescribe el modelo activo. No es necesario ejecutarlo para utilizar la aplicación cuando el modelo entrenado ya está disponible.

### 3. Predicciones individuales

También se ha comprobado el funcionamiento del predictor con diferentes eventos sintéticos.

| Evento | Deporte | Precio recomendado | Ventas previstas |
| ------ | ------- | -----------------: | ---------------: |
| EV0001 | Fútbol  |            58,24 € |             13,0 |
| EV0003 | Tenis   |            73,05 € |             12,7 |

Estas recomendaciones corresponden a una optimización inmediata de un día, no a la política completa de la PDE.

Ejemplo:

```bash
python3 multisport_model.py simulate --sport football --event EV0001 --category 1 --mode rate
```

### 4. Integración de XGBoost y PDE corregida

La PDE utiliza el modelo XGBoost ampliado y sincroniza las características derivadas de precio e inventario.

Se realizaron nuevas pruebas tras la corrección.

#### Prueba de tres días

Evento `EV0001`, categoría general:

| Indicador                          |    Resultado |
| ---------------------------------- | -----------: |
| Inventario disponible              | 109 entradas |
| Precio recomendado PDE             |  **31,77 €** |
| Ventas previstas del siguiente día |         8,49 |
| Ingresos acumulados esperados      | **747,91 €** |

#### Prueba de quince días

Evento `EV0001`, categoría general:

| Indicador                          |      Resultado |
| ---------------------------------- | -------------: |
| Inventario disponible              |   219 entradas |
| Precio recomendado PDE             |    **42,36 €** |
| Ventas previstas del siguiente día |           8,14 |
| Ingresos acumulados esperados      | **3.649,95 €** |

Estas cifras sustituyen a las pruebas realizadas antes de sincronizar las variables de los escenarios.

Ejecutar:

```bash
python3 integracion_xgboost_pde.py --evento EV0001 --categoria general --dia 15 --modo rate --guardar
```

#### Comparación entre XGBoost inmediato y PDE

Para el evento EV0001, con quince días restantes:

| Precio  | Ingreso inmediato esperado | Ingreso acumulado PDE |
| ------- | -------------------------: | --------------------: |
| 28,24 € |                   346,41 € |            3.586,87 € |
| 31,77 € |               **361,76 €** |            3.616,01 € |
| 35,30 € |                   333,92 € |            3.618,39 € |
| 38,83 € |                   338,66 € |            3.634,69 € |
| 42,36 € |                   344,79 € |        **3.649,95 €** |

En este caso:

- XGBoost inmediato recomienda **31,77 €**.
- XGBoost + PDE recomienda **42,36 €**.

La PDE acepta un menor ingreso inmediato para conservar inventario y mejorar el ingreso acumulado esperado durante el horizonte restante.

La diferencia entre ambas políticas depende del estado del evento y no está garantizada para todos los casos.

### 5. Evaluación Monte Carlo ampliada

Se ejecutaron 300 simulaciones por escenario y estrategia para:

- Evento: `EV0001`.
- Deporte: fútbol.
- Categoría: general.
- Días restantes: 15.
- Inventario inicial: 219 entradas.
- Modelo: XGBoost Rate.
- Parámetro binomial negativo: `r = 9`.

#### Ingresos medios

| Escenario     | Precio fijo | XGBoost inmediato |  XGBoost + PDE |
| ------------- | ----------: | ----------------: | -------------: |
| Demanda 30 %  |  1.144,90 € |    **1.314,65 €** |     1.298,22 € |
| Demanda 60 %  |  2.114,94 € |        2.380,87 € | **2.402,04 €** |
| Demanda 100 % |  3.219,95 € |        3.511,92 € | **3.628,33 €** |
| Demanda 130 % |  3.970,54 € |        4.232,95 € | **4.463,04 €** |

En el escenario de demanda normal:

- La PDE mejora los ingresos medios un **12,68 %** frente al precio fijo.
- La PDE mejora los ingresos medios un **3,32 %** frente a XGBoost inmediato.

En el escenario de demanda muy baja, XGBoost inmediato obtiene ligeramente más ingresos.

Por tanto, la estrategia multiperíodo no es necesariamente superior bajo cualquier nivel de demanda.

#### Inventario vendido

| Estrategia        | Demanda normal | Demanda alta |
| ----------------- | -------------: | -----------: |
| Precio fijo       |         41,7 % |       51,4 % |
| XGBoost inmediato |         53,0 % |   **63,6 %** |
| XGBoost + PDE     |         47,3 % |       57,5 % |

En este experimento, la PDE consigue mayores ingresos medios en el escenario normal vendiendo menos entradas que XGBoost inmediato.

Esto se debe a las diferencias en las políticas de precios evaluadas.

#### Variabilidad y riesgo

En el escenario normal:

| Métrica                               | XGBoost inmediato |  XGBoost + PDE |
| ------------------------------------- | ----------------: | -------------: |
| Ingresos medios                       |        3.511,92 € | **3.628,33 €** |
| Desviación de ingresos                |          313,19 € |       359,11 € |
| Percentil 5                           |        3.028,56 € |     3.085,04 € |
| Percentil 95                          |        4.052,62 € |     4.268,12 € |
| Probabilidad de agotamiento observada |               0 % |            0 % |

La PDE presenta una media de ingresos superior y también una mayor dispersión absoluta.

La ausencia de agotamientos observados en estas simulaciones no implica que la probabilidad real de agotamiento sea exactamente cero.

Ejecutar:

```bash
python3 montecarlo_ampliado.py --evento EV0001 --categoria general --dia 15 --simulaciones 300
```

Resultados generados:

`resultados_fase2/montecarlo/`

Esta evaluación constituye una prueba experimental sobre un evento sintético, no una validación multideporte completa.

### 6. Verificación de la integración con React

Se comprobó el funcionamiento del comparador de estrategias mediante la interfaz web.

La prueba incluyó:

- Selección de un evento personalizado guardado.
- Ejecución de 100 simulaciones por escenario y estrategia.
- Visualización de cuatro escenarios de demanda.
- Comparación de ingresos medios.
- Consulta del porcentaje de inventario vendido.
- Consulta de la probabilidad de agotamiento.
- Visualización de percentiles y desviación.
- Acceso a las pestañas de resumen, sensibilidad y detalle técnico.

FastAPI respondió correctamente a la solicitud:

`POST /api/v7/custom/montecarlo?replicas=100&forma_nb=9`

#### Ejemplo de resultado en React

Para un evento personalizado con nueve días restantes, en el escenario de demanda normal:

| Estrategia        | Ingresos medios |
| ----------------- | --------------: |
| Precio fijo       |      3.717,60 € |
| XGBoost inmediato |      4.022,16 € |
| **XGBoost + PDE** |  **4.057,32 €** |

La PDE obtuvo:

- **+339,72 €** frente al precio fijo.
- **+9,14 %** frente al precio fijo.
- **+35,16 €** frente a XGBoost inmediato.
- **+0,87 %** frente a XGBoost inmediato.

En esta prueba, los resultados se mostraron correctamente tanto en el resumen ejecutivo como en los gráficos y tablas de escenarios.

Estos resultados pertenecen a un evento personalizado diferente del experimento EV0001 y no deben confundirse con él.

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

Estos resultados son descriptivos y corresponden a eventos seleccionados de una versión anterior.

No permiten garantizar el mismo rendimiento para todos los eventos deportivos.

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

| Etapa                  | Descripción                               | Archivos clave                     |
| ---------------------- | ----------------------------------------- | ---------------------------------- |
| Datos originales       | Generación de eventos y ventas sintéticas | `generar_dataset.py`               |
| Ampliación del dataset | Nuevas variables y validaciones           | `ampliar_dataset.py`               |
| Comparación XGBoost    | Evaluación de características             | `comparar_xgboost.py`              |
| Entrenamiento          | Modelos Direct y Rate                     | `multisport_model.py`              |
| Modelo entrenado       | Artefacto utilizado por la aplicación     | `multisport_model.joblib`          |
| Predicción             | Preparación de escenarios                 | `predictor_xgboost.py`             |
| Optimización PDE       | Bellman y demanda binomial negativa       | `integracion_xgboost_pde.py`       |
| Monte Carlo ampliado   | Evaluación de estrategias y escenarios    | `montecarlo_ampliado.py`           |
| Monte Carlo anterior   | Implementación histórica                  | `simulacion_montecarlo_xgboost.py` |
| API multideporte       | Comunicación con React                    | `api_multisport.py`                |
| Interfaz               | Simulación y resultados                   | `frontend/src/pages/`              |
| Validación histórica   | Pruebas multideporte anteriores           | `validar_multideporte_stadium.py`  |

Los scripts temporales de diagnóstico utilizados durante el desarrollo no son necesarios para la ejecución de la aplicación.

---

## 🛠️ Tecnologías utilizadas

| Capa                 | Herramientas                  |
| -------------------- | ----------------------------- |
| Machine Learning     | Python, XGBoost, scikit-learn |
| Datos y simulación   | Pandas, NumPy, SciPy          |
| API                  | FastAPI, Uvicorn              |
| Frontend             | React, Vite                   |
| Gráficos             | Recharts                      |
| Persistencia local   | SQLite                        |
| Control de versiones | Git, GitHub y Git LFS         |

---

## 🚀 Instalación y ejecución

### Requisitos

- Python 3.10 o superior, con versiones de dependencias compatibles.
- Node.js y npm.
- Git y Git LFS.
- Conexión a Internet durante la primera instalación.

### 1. Clonar el repositorio

Repositorio:

https://github.com/Llarkruks/PAE_DynamicPricing

Para utilizar la rama de desarrollo de la ampliación:

```bash
git lfs install
git clone --branch feature/newVariablesImplemented https://github.com/Llarkruks/PAE_DynamicPricing.git
cd PAE_DynamicPricing
git lfs pull
```

La rama `feature/newVariablesImplemented` contiene el desarrollo de la ampliación.

Los cambios deben estar confirmados mediante commit y enviados a GitHub para aparecer en el repositorio remoto.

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

Desde la raíz del proyecto:

```bash
cd frontend
npm ci
cd ..
```

### 5. Iniciar los servicios

Se necesitan tres terminales.

#### Terminal 1 — Backend original

```bash
python3 -m uvicorn main:app --reload --port 8000
```

#### Terminal 2 — Backend multideporte

```bash
python3 -m uvicorn api_multisport:app --reload --port 8001
```

#### Terminal 3 — Frontend

```bash
cd frontend
npm run dev
```

Abrir en el navegador:

http://localhost:5173/

### Navegación

| Página                    | Ruta          |
| ------------------------- | ------------- |
| Inicio                    | `/`           |
| Simulador multideporte    | `/multisport` |
| Historial de eventos      | `/history`    |
| Comparador de estrategias | `/validation` |
| Simulador original        | `/simulator`  |

### API

La documentación interactiva de FastAPI está disponible en:

http://127.0.0.1:8001/docs

Endpoints principales:

| Endpoint                      | Función                                        |
| ----------------------------- | ---------------------------------------------- |
| `/api/v7/health`              | Estado del backend multideporte                |
| `/api/v7/custom/config`       | Configuración de eventos personalizados        |
| `/api/v7/custom/optimize`     | Optimización inmediata                         |
| `/api/v7/custom/pde/optimize` | Optimización multiperíodo                      |
| `/api/v7/custom/montecarlo`   | Comparación Monte Carlo ampliada               |
| `/api/v7/events`              | Gestión de eventos guardados                   |
| `/api/v7/phase2/montecarlo`   | Evaluación experimental de eventos del dataset |

El comparador React utiliza `/api/v7/custom/montecarlo`, ya que trabaja con eventos personalizados.

El endpoint de fase 2 basado en identificadores del dataset se conserva para pruebas experimentales.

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

### 6. Ejecutar la PDE corregida

```bash
python3 integracion_xgboost_pde.py --evento EV0001 --categoria general --dia 15 --modo rate --guardar
```

### 7. Ejecutar Monte Carlo ampliado

```bash
python3 montecarlo_ampliado.py --evento EV0001 --categoria general --dia 15 --simulaciones 300
```

### 8. Probar la integración con React

Iniciar FastAPI y React.

Desde el simulador multideporte:

1. Crear o seleccionar un evento.
2. Configurar sus parámetros.
3. Obtener las recomendaciones.
4. Guardar el evento.
5. Abrir el comparador de estrategias.
6. Seleccionar el evento guardado.
7. Ejecutar Monte Carlo.
8. Consultar los resultados para los cuatro escenarios.

### Archivos generados

```text
resultados_fase2/
├── dataset_ampliado.csv
├── comparacion_modelos.json
└── montecarlo/
    ├── detalle_EV0001_general_d15_rate.csv
    └── resumen_EV0001_general_d15_rate.csv
```

Es importante que el modelo multideporte utilice `resultados_fase2/dataset_ampliado.csv` y que la lista de características incluya las variables implementadas en Fase 2.

Antes de reentrenar se recomienda conservar una copia del modelo existente, porque el entrenamiento sobrescribe los artefactos activos.

---

## 📁 Estructura del repositorio

```text
PAE_DynamicPricing/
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
├── config_deportes.py
├── data_loader.py
├── train_model.py
├── pricing_optimizer.py
│
├── tests/
│
├── requirements.txt
├── .gitignore
└── README.md
```

Esta estructura muestra los archivos principales y no necesariamente todos los componentes del repositorio.

Los scripts experimentales de diagnóstico y los modelos auxiliares de comparación pueden retirarse después de finalizar sus pruebas.

### Archivos locales que no deben publicarse

Se recomienda excluir del repositorio:

- Bases de datos SQLite locales con información de usuarios.
- Entornos virtuales.
- Archivos de configuración secretos.
- Cachés de Python.
- Archivos temporales.
- Modelos auxiliares utilizados únicamente para depuración.

El archivo `stadium_iq.db` debe mantenerse fuera del control de versiones si contiene usuarios o eventos personales.

---

## ⚠️ Limitaciones

### 1. Datos sintéticos

El sistema utiliza datos generados mediante simulación.

Las métricas predictivas y los resultados económicos no representan necesariamente el comportamiento real de los consumidores.

### 2. Variables de neuromarketing

Algunas variables representan elementos de presentación comercial, percepción de urgencia y anclaje del precio.

Sus efectos psicológicos no han sido contrastados mediante experimentos reales.

### 3. Modelo de incertidumbre

La distribución binomial negativa utiliza parámetros hipotéticos, como `r = 9`, que no han sido calibrados con ventas reales.

### 4. Dependencia del predictor

Monte Carlo utiliza estimaciones de demanda derivadas de XGBoost.

Por ello, la evaluación permite estudiar el funcionamiento del sistema, pero no constituye una validación externa completamente independiente.

### 5. Estado simplificado de la PDE

El estado de Bellman considera principalmente tiempo e inventario.

Variables como:

- `sales_last_3_days`
- `sales_last_7_days`
- `sales_last_period`
- `days_since_price_change`

pueden permanecer constantes durante la evaluación de estados futuros.

Para representarlas exactamente sería necesario ampliar el estado de la PDE o desarrollar una aproximación específica.

### 6. Historial de eventos personalizados

Cuando el usuario crea un evento sin historial conocido, el backend utiliza hipótesis simplificadas para completar las variables que no se han proporcionado.

Estas hipótesis no deben interpretarse como datos reales de ventas anteriores.

### 7. Sensibilidad al precio

Los modelos ampliados presentan una sensibilidad al precio diferente de las versiones anteriores.

La evaluación realizada permitió estudiar el impacto de las nuevas características y de las nuevas trayectorias sintéticas.

Sin datos reales no puede afirmarse que la elasticidad aprendida represente correctamente el comportamiento de un mercado deportivo concreto.

### 8. Evaluación multideporte

La nueva versión de Monte Carlo se ha evaluado experimentalmente con un evento de fútbol y se ha verificado funcionalmente desde React con un evento personalizado.

La evaluación multideporte anterior, realizada con ocho casos, corresponde a otra versión experimental.

Todavía es necesario ejecutar una batería sistemática de pruebas sobre los cuatro deportes con los modelos ampliados.

### 9. Integración con el frontend

La integración con FastAPI y React ha sido comprobada funcionalmente.

Sin embargo, la aplicación todavía necesita pruebas automatizadas adicionales, evaluaciones con distintos tamaños de inventario y análisis de rendimiento.

### 10. Objetivo económico

El sistema optimiza principalmente los ingresos esperados bajo restricciones de precios.

La ocupación, la accesibilidad y la percepción de equidad son dimensiones importantes que requieren criterios adicionales de evaluación.

### 11. Prototipo académico

La plataforma no está conectada a un sistema real de ticketing ni realiza modificaciones automáticas de precios comerciales.

---

## 🔭 Próximos pasos

1. **Ampliar la validación multideporte:** ejecutar Monte Carlo sobre eventos de fútbol, baloncesto, tenis y running.
2. **Evaluar diferentes horizontes e inventarios:** estudiar cómo cambian las políticas ante distintas condiciones.
3. **Automatizar pruebas de integración:** verificar los endpoints y las estructuras de respuesta utilizadas por React.
4. **Mejorar el estado de la PDE:** representar de forma más completa las variables históricas y temporales.
5. **Estudiar la elasticidad al precio:** contrastar las relaciones aprendidas con datos de ventas reales.
6. **Incorporar datos reales:** validar las hipótesis de demanda y evaluar la generalización de XGBoost.
7. **Investigar el neuromarketing:** estudiar experimentalmente la percepción de precios, la urgencia y la aceptación del Dynamic Pricing.
8. **Explorar nuevos objetivos:** combinar ingresos, ocupación y criterios de accesibilidad y equidad.
9. **Optimizar el rendimiento:** reducir el coste computacional de la PDE y Monte Carlo para eventos con grandes inventarios.
10. **Preparar la evaluación académica:** documentar resultados, decisiones metodológicas y limitaciones.

---

### 🏟️ STADIUM IQ

**From Demand Prediction to Smarter Pricing Decisions**

Proyecto académico PAE · Smart Stadium Pricing · **2026–2027**

**Machine Learning · Stochastic Dynamic Programming · Monte Carlo · Sports Analytics**
