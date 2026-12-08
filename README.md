# Madre Coraje | Route Optimization

![Course](https://img.shields.io/badge/course-SIM-blue)
![Year](https://img.shields.io/badge/year-2026-lightgrey)
![Data](https://img.shields.io/badge/data-synthetic-orange)

Proyecto académico de optimización de rutas de recogida y logística inversa aplicado al caso de la Fundación Madre Coraje.

**Web del proyecto: <https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/>** · [App de planificación](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/app.html) · [Informe](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/docs/report/) · [Slides](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/docs/slides/)

## Inicio rápido

Requisitos: [uv](https://docs.astral.sh/uv/), Node 24 con pnpm, Quarto ≥ 1.6 (solo para la documentación) y `make`.

```bash
make setup   # una vez: dependencias Python y front, hooks y kernel de Quarto
make demo    # UN SOLO COMANDO: regenera resultados y abre API (:8000) y front (http://localhost:5173)
```

`make help` lista el resto de comandos. El front funciona también sin la API: lee `results/*.json` («modo estático»).

## 1. Contexto

Madre Coraje es una organización sin ánimo de lucro que desarrolla proyectos de cooperación internacional, acción social y educación. Una parte importante de sus recursos procede de la recogida, reutilización y reciclaje de materiales como ropa y aceite de cocina usado.

En este caso, los equipos asumirán el papel del departamento de operaciones y datos de la delegación de Jerez de la Frontera, con el objetivo de mejorar su sistema de recogida de residuos.

Para ello, se trabajará con una red ficticia formada por:

- 60 contenedores de textil.
- 30 contenedores de aceite.
- 14 barrios.
- Una base logística situada en Guadalcacín.
- Un camión de recogida de textil.
- Una furgoneta de recogida de aceite.

Actualmente, la recogida se realiza mediante rutas fijas organizadas por sectores. Este sistema provoca que algunos contenedores se desborden antes de ser recogidos, mientras que otros se visitan cuando todavía están prácticamente vacíos.

Se pretende sustituir este sistema por una planificación dinámica que permita determinar qué contenedores deben recogerse, en qué momento y en qué orden.

## 2. Objetivos

El objetivo principal del proyecto es diseñar, implementar y evaluar una solución que optimice las rutas de recogida de textil y aceite, considerando las restricciones operativas y económicas del problema.

Los objetivos específicos son:

- Analizar el funcionamiento del sistema actual de recogida.
- Identificar patrones de llenado de los contenedores.
- Diseñar un sistema de selección de contenedores.
- Desarrollar un modelo de estimación del llenado.
- Formular matemáticamente el problema de optimización de rutas.
- Implementar un algoritmo de resolución.
- Evaluar y validar los resultados obtenidos.
- Comparar los costes de los diferentes escenarios.
- Realizar un análisis de sensibilidad.
- Desarrollar una interfaz que permita visualizar y utilizar la solución.

## 3. Enunciado

El enunciado completo del caso se encuentra en el directorio [`docs/assignment/`](docs/assignment/).

> Se recomienda leer detenidamente el documento antes de comenzar el desarrollo, ya que contiene las condiciones del problema, las restricciones, los parámetros operativos y los requisitos de la entrega.

## 4. Escenarios de trabajo

### Escenario 1 — Contenedores con sensores

Se dispone de sensores que proporcionan diariamente el porcentaje de llenado de cada contenedor.

A partir de las lecturas disponibles, los equipos deberán determinar:

- Qué contenedores deben recogerse.
- Cuáles pueden esperar hasta la siguiente recogida.
- Cómo organizar los viajes de cada vehículo.
- En qué orden deben visitarse los contenedores.
- Cuál es el coste de la operación.

Las lecturas anteriores podrán utilizarse para estudiar el comportamiento y el ritmo de llenado de cada contenedor.

### Escenario 2 — Contenedores sin sensores

En este escenario no se dispone de información directa sobre el nivel de llenado de los contenedores.

Los equipos deberán desarrollar un modelo que permita estimar el llenado a partir del histórico de recogidas.

El modelo deberá considerar, entre otros aspectos:

- Ritmos de llenado.
- Estacionalidad.
- Tendencias temporales.
- Datos ausentes.
- Datos censurados.
- Contenedores con poco histórico.
- Incertidumbre de las estimaciones.

Las lecturas de los sensores no podrán utilizarse para construir, entrenar o ajustar el modelo de este escenario. Únicamente podrán emplearse posteriormente para comprobar la calidad de las estimaciones obtenidas.

### Fecha de planificación

Ambos escenarios deberán resolver la planificación correspondiente al **lunes 23 de noviembre de 2026**.

| Tipo de residuo | Fecha de planificación | Siguiente oportunidad de recogida |
|---|---|---|
| Textil | 23/11/2026 | 25/11/2026 |
| Aceite | 23/11/2026 | 30/11/2026 |

## 5. Datos disponibles

Los conjuntos de datos originales se encuentran en el directorio [`data/raw/`](data/raw/).

| Archivo | Descripción | Escenario |
|---|---|---|
| `contenedores.csv` | Inventario de contenedores y base logística. | 1 y 2 |
| `historico_recogidas.csv` | Histórico de visitas y recogidas realizadas. | 2 y diagnóstico |
| `lecturas_sensores.csv` | Lecturas diarias de los sensores de llenado. | 1 y comprobación posterior del 2 |
| `matriz_distancias.csv` | Distancias entre los puntos de la red. | 1 y 2 |

### 5.1. Inventario de contenedores

**Archivo:** [`contenedores.csv`](data/raw/contenedores.csv)

Contiene la información de los 90 contenedores y de la base logística.

| Variable | Descripción |
|---|---|
| `id` | Identificador único del contenedor o de la base. |
| `tipo` | Tipo de residuo: `TEX`, `ACE` o `BASE`. |
| `barrio` | Barrio en el que se encuentra el contenedor. |
| `ubicacion` | Tipo de ubicación del contenedor. |
| `lat` | Latitud. |
| `lon` | Longitud. |
| `capacidad_kg` | Capacidad útil en kilogramos. |
| `zona_restringida` | Indica si existen restricciones horarias de acceso. |
| `sector_actual` | Sector asignado en el sistema actual de recogida. |
| `fecha_alta` | Fecha de instalación del contenedor. |

El identificador `BASE` corresponde a la base logística de Guadalcacín.

### 5.2. Histórico de recogidas

**Archivo:** [`historico_recogidas.csv`](data/raw/historico_recogidas.csv)

Contiene 3.689 visitas realizadas entre el 4 de noviembre de 2024 y el 20 de noviembre de 2026.

Cada fila representa una visita a un contenedor.

| Variable | Descripción |
|---|---|
| `fecha` | Fecha de la recogida. |
| `id` | Identificador del contenedor. |
| `tipo` | Tipo de residuo. |
| `kg_recogidos` | Kilogramos recogidos durante la visita. |
| `estado_observado` | Estado del contenedor en el momento de la recogida. |
| `dias_desde_ultima` | Días transcurridos desde la recogida anterior. |

Consideraciones:

- Los pesos ausentes corresponden a visitas en las que la báscula no registró el peso.
- Cuando un contenedor está desbordado, los kilogramos registrados no representan necesariamente todo el material depositado.
- Los intervalos entre recogidas pueden variar debido a festivos y cancelaciones.
- Algunos contenedores se instalaron durante el periodo analizado y disponen de menos observaciones.
- Todos los contenedores existentes al inicio de la simulación se vaciaron el 1 de noviembre de 2024.

### 5.3. Lecturas de sensores

**Archivo:** [`lecturas_sensores.csv`](data/raw/lecturas_sensores.csv)

Contiene las lecturas diarias de los sensores entre el 28 de septiembre y el 23 de noviembre de 2026, realizadas a las 06:00.

| Variable | Descripción |
|---|---|
| `fecha_hora` | Fecha y hora de la lectura. |
| `id` | Identificador del contenedor. |
| `tipo` | Tipo de residuo. |
| `nivel_pct` | Porcentaje de llenado registrado. |

Los sensores presentan un margen de error de ±4 puntos porcentuales. Aproximadamente un 2 % de las lecturas diarias no llega.

Una lectura ausente no implica que el contenedor esté vacío.

### 5.4. Matriz de distancias

**Archivo:** [`matriz_distancias.csv`](data/raw/matriz_distancias.csv)

Contiene las distancias, expresadas en kilómetros, entre todos los puntos de la red, incluyendo los contenedores y la base logística.

Las distancias se han calculado aplicando un factor de 1,35 a la distancia en línea recta.

Este factor ya está incorporado en los datos y no debe aplicarse nuevamente.

### 5.5. Naturaleza de los datos

Los datos operativos utilizados en este proyecto son sintéticos y han sido generados con fines exclusivamente docentes.

Las coordenadas, ubicaciones, tasas de llenado y costes simulados no representan necesariamente la operación real de Madre Coraje.

Los archivos originales deberán conservarse sin modificaciones. Cualquier transformación, limpieza o procesamiento deberá realizarse mediante código reproducible.

## 6. Parámetros operativos

### Vehículos y contenedores

| Parámetro | Textil | Aceite |
|---|---:|---:|
| Capacidad del contenedor | 220 kg | 130 kg |
| Capacidad del vehículo | 1.400 kg | 600 kg |
| Coste por kilómetro | 0,42 € | 0,26 € |
| Tiempo de vaciado | 6 min | 4 min |
| Tiempo de descarga en la base | 20 min | 15 min |
| Coste por desbordamiento | 30 € | 20 € |

### Parámetros generales

| Parámetro | Valor |
|---|---|
| Velocidad media | 25 km/h |
| Coste del conductor | 21 €/hora |
| Inicio de jornada | 08:00 |
| Fin de jornada | 15:00 |
| Horario de acceso a la zona centro | 08:00–11:00 |
| Recogida dinámica de textil | Lunes, miércoles y viernes |
| Recogida dinámica de aceite | Lunes |

### Sensores

| Parámetro | Valor |
|---|---:|
| Coste de instalación por sensor | 165 € |
| Coste mensual por sensor | 1,80 € |
| Vida útil | 5 años |
| Precisión | ±4 puntos porcentuales |
| Lecturas diarias ausentes | 2 % |

## 7. Restricciones del problema

La solución desarrollada deberá respetar las siguientes condiciones:

1. **Capacidad:** ningún viaje podrá superar la carga útil del vehículo.
2. **Jornada:** los vehículos deberán salir de la base a las 08:00 y regresar, habiendo descargado, antes de las 15:00.
3. **Ventanas horarias:** los contenedores situados en la zona centro únicamente podrán atenderse entre las 08:00 y las 11:00.
4. **Nivel de servicio:** se deberá minimizar el riesgo de que los contenedores se desborden antes de la siguiente oportunidad de recogida.
5. **Prioridad:** cuando no sea posible recoger todos los contenedores seleccionados, deberán aplazarse los menos urgentes e identificarse en los resultados.

Cada vehículo podrá realizar varios viajes durante una misma jornada, regresando a la base para descargar antes de iniciar un nuevo viaje.

## 8. Desarrollo del proyecto

El trabajo deberá abordar los siguientes bloques:

### 8.1. Diagnóstico del sistema actual

Analizar el histórico correspondiente al año 2025 y calcular, para cada tipo de residuo:

- Número de visitas.
- Kilogramos recogidos.
- Porcentaje de visitas a contenedores casi vacíos.
- Porcentaje de desbordamientos.
- Kilómetros aproximados recorridos.
- Coste por kilogramo recogido.

### 8.2. Optimización con sensores

Diseñar una regla de selección de contenedores y formular matemáticamente el problema de optimización de rutas, incluyendo:

- Variables de decisión.
- Función objetivo.
- Restricciones.
- Método de resolución.
- Justificación del algoritmo seleccionado.
- Resultados de la planificación.

### 8.3. Estimación sin sensores

Desarrollar y validar un algoritmo de estimación del llenado basado en el histórico de recogidas.

La validación deberá respetar la separación temporal indicada en el enunciado:

| Conjunto | Periodo |
|---|---|
| Entrenamiento | Hasta el 31/08/2026 |
| Validación | Recogidas posteriores al 31/08/2026 |

Se deberá evaluar el error medio en kilogramos, los desbordamientos anticipados y las falsas alarmas.

### 8.4. Comparación económica

Comparar los escenarios con y sin sensores, considerando:

- Costes de recogida.
- Costes de desplazamiento.
- Costes de personal.
- Desbordamientos esperados.
- Costes de instalación y mantenimiento de sensores.
- Proyección económica anual.

Se deberá justificar si resulta conveniente sensorizar todos los contenedores, únicamente una parte de ellos o ninguno.

### 8.5. Producto e interfaz

Desarrollar una interfaz que permita utilizar y visualizar la solución obtenida.

La interfaz deberá incluir:

- Mapa de contenedores.
- Representación del nivel de llenado medido o estimado.
- Visualización de las rutas diferenciadas por viajes.
- Selector de escenario.
- Selector de tipo de residuo.
- Indicadores operativos y económicos.
- Desbordamientos esperados.
- Hoja de ruta descargable para el conductor.

La hoja de ruta deberá mostrar el orden de visita, el identificador del contenedor, el barrio, la hora estimada de llegada y los kilogramos esperados.

También deberá considerarse cómo adaptar la solución a una red logística de mayor tamaño.

### 8.6. Análisis de sensibilidad

Evaluar cómo afectan los cambios en los parámetros del problema a las decisiones obtenidas.

Se deberá identificar al menos un parámetro cuyo cambio pueda modificar la decisión final y determinar el valor a partir del cual se produce dicho cambio.

## 9. Estructura del repositorio

```text
├── params.yaml               # parámetros del enunciado, cada uno con su fuente
├── config/assumptions.yaml   # registro de supuestos (genera la tabla de la sección 10)
├── dvc.yaml                  # DAG del pipeline (make all)
├── data/raw/                 # datos originales, inmutables (data/checksums.sha256)
├── sql/                      # vistas DuckDB para verificar cifras desde PyCharm
├── src/madre_coraje/         # núcleo: io, selection, estimation, routing, economics...
├── tests/                    # hechos del enunciado, validador de rutas, anti-fuga
├── results/                  # salidas versionadas que leen el front y la documentación
├── design/                   # sistema de diseño: tokens.json y logo
├── web/                      # front React + Vite + Leaflet
├── notebooks/                # exploración con marimo
└── docs/                     # Quarto: informe, slides, ADR, diagramas, sistema de diseño
```

```mermaid
flowchart LR
  RAW[(data/raw)] --> CORE[src/madre_coraje]
  PAR[params.yaml] --> CORE
  CORE --> RES[results/*.json]
  RES --> WEB[Front]
  RES --> DOCS[Informe y slides]
  TOK[design/tokens.json] --> WEB & DOCS
```

## 10. Supuestos

Fuente: [`config/assumptions.yaml`](config/assumptions.yaml). Solo una persona del equipo pasa un supuesto a `validado`.

<!-- assumptions:start (generado por `uv run mc docs-sync`, no editar) -->
| ID | Supuesto | Estado |
|---|---|---|
| S-01 | **Distancias de la matriz como verdad de terreno.** Se usan las distancias de matriz_distancias.csv tal cual, sin volver a aplicar el factor 1,35, y se tratan como simétricas. | descartado |
| S-02 | **Tiempo de viaje con velocidad constante.** tiempo (min) = distancia (km) / 25 km/h × 60, sin congestión ni variación horaria. | descartado |
| S-03 | **Riesgo máximo de desborde aceptado en el escenario 2.** Un contenedor es obligatorio si P(desborde antes de la siguiente oportunidad) ≥ τ, con un τ por residuo (params.yaml → policy.max_overflow_risk_s2): 12 % en textil y 14 % en aceite. τ es el umbral que minimiza el coste de la validación temporal (S-19): falsas alarmas × coste marginal de una visita (S-22) + desbordes no anticipados × coste del desborde (30 € y 20 €); ante empate, el menor. Por debajo de τ el contenedor sigue siendo opcional y el optimizador lo recoge si p × coste del desborde paga su desvío (S-20). | propuesto |
| S-04 | **Solver reproducible por número de soluciones.** OR-Tools para por número de soluciones encontradas (params.yaml → solver.solution_limit), con un límite de tiempo holgado solo como red de seguridad (solver.time_limit_s). | validado |
| S-05 | **Descarga final incluida en la jornada.** El vehículo debe haber terminado la descarga del último viaje en la base antes de las 15:00. | descartado |
| S-06 | **Pesos de visitas desbordadas = capacidad con ruido de báscula.** En visitas «desbordado», kg_recogidos ≈ capacidad × (1 ± ~2 %), con extremos 0,95–1,06. Se tratan como censurados por la derecha en la capacidad, no como observaciones exactas. | descartado |
| S-07 | **Ventana de Centro aplicada a la llegada.** Un contenedor de Centro debe empezar a vaciarse antes de las 11:00; el vaciado puede terminar después (hasta 6 min en textil y 4 min en aceite). | validado |
| S-08 | **Pesos ausentes imputados por residuo y estado observado.** Si una visita no tiene peso, se le asigna la media de kg de las visitas del mismo residuo y el mismo estado observado (casi vacío, medio, lleno o desbordado) del año analizado. Se publican las dos cifras: kg registrados y kg con imputación. | propuesto |
| S-09 | **Ritmo de llenado del diagnóstico con censura.** Para el diagnóstico (#6), el ritmo de cada contenedor en 2025 se estima con un Tobit lognormal: log(kg acumulado) = log(ritmo) + log(días) + ruido normal con varianza común por residuo; las visitas desbordadas aportan la probabilidad de haber superado la capacidad. Se añade una contracción débil (desviación 1 en escala log) hacia la media del residuo para que los contenedores que se desbordan siempre tengan un valor finito. Un contenedor es «rápido» si tarda en llenarse menos que el periodo fijo y «lento» si tarda más del doble (llega por debajo de la mitad). | propuesto |
| S-10 | **Ritmo de llenado a partir de los sensores.** El error de ±4 puntos del sensor se toma como un intervalo del 95 % (σ = 4/2 = 2 puntos). Un vaciado es una caída de más de 5 σ de la diferencia de dos lecturas (5·√2·2 ≈ 14 puntos) respecto a la última lectura válida. El ritmo de cada contenedor es la pendiente común de sus tramos entre vaciados (regresión con un intercepto por tramo), ponderando cada lectura con una vida media de 21 días para seguir la estación actual. Las lecturas al 100 % están saturadas y no entran en la pendiente. El efecto del día de la semana se estima por residuo con los incrementos diarios de todos los contenedores. | propuesto |
| S-11 | **Coste del conductor por tiempo trabajado.** El coste de personal del día es 21 €/h × (fin de la última descarga − 08:00). Si un día no hace falta salir, no hay coste de conductor. | propuesto |
| S-12 | **Regla de selección con sensores.** Para cada contenedor se calcula p = P(nivel ≥ 100 % antes del fin de la siguiente ruta: miércoles 25 a las 15:00 en textil y lunes 30 a las 15:00 en aceite). El nivel previsto es la lectura de las 06:00 más lo que se espera que se deposite (ritmo × días con su efecto de día de la semana, S-10) y su desviación combina el error del sensor, la incertidumbre del ritmo y la variabilidad diaria. Si p ≥ 10 % el contenedor es obligatorio hoy; si 1 % ≤ p < 10 % es opcional y el optimizador lo recoge solo si su premio (p × coste del desborde) paga el desvío; por debajo del 1 % no se visita. Para la capacidad se usan los kg previstos a las 15:00 de hoy, topados en la capacidad del contenedor. | propuesto |
| S-13 | **Rutas fijas reconstruidas como el VRP óptimo de cada día.** El histórico dice qué contenedores se visitaron cada día pero no en qué orden. Cada día de ruta de 2025 se reconstruye resolviendo el mismo VRP multiviaje (capacidad, jornada, descarga y ventana de Centro) con los contenedores visitados ese día como obligatorios y sus kg (con imputación S-08) como carga. Los km y las horas resultantes son una cota inferior de los reales. | propuesto |
| S-14 | **Banco de pruebas exacto frente a heurística.** El MILP de las ecs. eq-obj a eq-sym se resuelve con HiGHS (un hilo, 60 s por instancia) en las instancias reales del 23-nov y en dos instancias al azar de textil de 6, 9, 12 y 15 contenedores (semilla fija). Se da como máximo un viaje más de los que exige la carga obligatoria. Si el MILP no termina, el gap de OR-Tools se mide frente a su cota inferior, que es una cota superior del gap real. Los tiempos se miden en el portátil del equipo, así que results/solver_benchmark.json se regenera a mano con `uv run mc benchmark` y no forma parte de `dvc repro`. | propuesto |
| S-15 | **Índices estacionales descriptivos del histórico.** Para la exploración (#13), cada visita con peso y sin desborde da un ritmo kg/día que se asigna al mes del punto medio de su intervalo y se divide por el ritmo medio de su contenedor. El índice mensual es la media de esos ritmos relativos (1 = mes normal). Como en los meses fuertes se censuran más visitas, el índice infravalora los picos; por eso se publica junto al % de visitas desbordadas de cada mes. La tendencia es el ritmo medio de 2026 frente a 2025 en enero-octubre y en los contenedores con visitas los dos años. | propuesto |
| S-16 | **Modelo de llenado del escenario 2.** Los kg que acumula el contenedor i entre dos visitas siguen una lognormal: log kg = μ + γ(ubicación) + u_i + log Σ_días [factor del mes · factor de colegio en julio-agosto · e^{β·años}] + ε, con ε ~ N(0, σ²) y σ común por residuo. Los términos son los de ADR-0004; el fin de semana no entra. Cada visita se fecha a las 08:00 (inicio de jornada), así que un intervalo de k días suma exactamente k días de exposición. Las visitas desbordadas aportan P(acumulado ≥ capacidad) (Tobit). La predicción de un contenedor suma la varianza del ruido y la del u_i a posteriori (Laplace); la incertidumbre de los efectos comunes (mes, tendencia, μ, γ) se ignora porque se estiman con miles de visitas. Se publica el intervalo central del 80 % (params.yaml → estimation.interval_level). | propuesto |
| S-17 | **Visitas sin peso como censura por intervalo según su estado.** Una visita sin peso y no desbordada informa de que los kg estaban entre las fronteras de su estado observado. Las fronteras salen del propio histórico de entrenamiento: el punto medio entre el máximo del estado inferior y el mínimo del superior entre las visitas pesadas (≈ 25 % y 74 % de la capacidad; lleno ≤ 100 %). Una visita desbordada sin peso cuenta igual que una desbordada con peso. A diferencia de S-08, no se imputa ningún valor. | propuesto |
| S-18 | **Contracción de los contenedores hacia su residuo y tipo de ubicación.** El nivel propio de cada contenedor es u_i ~ N(0, τ²) alrededor de μ + γ(ubicación), con τ por residuo estimado maximizando la verosimilitud marginal de Laplace (efectos comunes perfilados). Los efectos de ubicación γ y el de colegio en verano llevan un prior N(0, 1) en escala log (params.yaml → estimation.location_prior_sd_log), que solo pesa en las ubicaciones con uno o dos contenedores. Un contenedor sin visitas en el entrenamiento se predice con u_i = 0 y varianza τ². | propuesto |
| S-19 | **Protocolo de validación temporal del escenario 2.** El modelo de S-16 se ajusta una sola vez con las visitas hasta el 31-ago-2026 (params.yaml → validation_split.train_until) y no se reajusta. Cada visita posterior se predice con su intervalo real (de la visita anterior a la suya, fechadas a las 08:00), es decir, conociendo el calendario de rutas pero no lo que se encontró. El error en kg (MAE, sesgo y cobertura del intervalo) se mide en las visitas con peso y sin desborde, comparando con los kg esperados topados en la capacidad; las desbordadas se excluyen porque su peso es la capacidad, no lo acumulado. Un desborde real es una visita con estado «desbordado» (tenga peso o no) y una alarma es P(desborde en la visita) ≥ params.yaml → policy.max_overflow_risk_s2. La referencia ingenua multiplica el kg/día medio de cada contenedor en el entrenamiento por los días del intervalo. | propuesto |
| S-20 | **Regla de selección del escenario 2.** La misma regla que S-12, con el riesgo del modelo de llenado (S-16) en lugar del de los sensores: p = P(acumulado desde el último vaciado ≥ capacidad) antes del fin de la siguiente ruta (miércoles 25 a las 15:00 en textil y lunes 30 a las 15:00 en aceite). Si p ≥ params.yaml → policy.max_overflow_risk_s2 el contenedor es obligatorio; si policy.min_candidate_risk ≤ p < umbral es opcional y se recoge si su premio (p × coste del desborde) paga el desvío; por debajo no se visita. La carga de cada contenedor es E[min(acumulado, capacidad)] a las 15:00 de hoy. El último vaciado de cada contenedor es su última visita del histórico, fechada a las 08:00. | propuesto |
| S-21 | **Evaluación del escenario 2 frente a las lecturas del 23-nov.** Solo la etapa evaluate_s2 lee los sensores, después de publicar la ruta del escenario 2, y no cambia ninguna decisión. Se compara la lectura de las 06:00 del 23-nov × capacidad con los kg esperados por el modelo en ese instante. Las lecturas que no llegaron se excluyen (no se sustituyen por la del día anterior) y las del 100 % se tratan como censuradas: cuentan en las decisiones, no en el error. La lectura lleva su error de ±4 puntos, así que la cobertura del intervalo del 80 % es algo menor que la real. Los desbordes esperados de lo que deja el escenario 2 se miden también con el riesgo de los sensores (S-12). | propuesto |
| S-22 | **Coste marginal de una visita y rejillas del análisis del umbral.** El coste marginal de visitar un contenedor es el desvío respecto a una ruta que ya pasa por sus dos puntos más cercanos de su residuo o la base, d(a, i) + d(i, b) − d(a, b), pagado en km (0,42 €/km o 0,26 €/km) y en tiempo de conductor a 25 km/h, más el vaciado (6 o 4 min a 21 €/h). Se usa la mediana por residuo. Una falsa alarma de la validación cuesta una visita marginal. El umbral se busca en una rejilla de paso 0,01 (params.yaml → threshold_analysis.validation_grid_step) y la ruta del día se recalcula con los umbrales de threshold_analysis.day_grid, más el elegido y el vigente. | propuesto |
| S-23 | **Simulación de las tres políticas con los depósitos reales de los sensores.** Lo que se deposita cada día en cada contenedor sale de la diferencia entre dos lecturas consecutivas del mismo tramo entre vaciados (S-10), interpolando una lectura ausente dentro del tramo. Donde no hay diferencia útil (vaciado histórico en el intervalo, lectura al 100 % o hueco en un extremo del tramo) se usa el ritmo de S-10 con su efecto del día de la semana. Con esos depósitos se simulan del 12-oct al 22-nov de 2026 (params.yaml → economics.backtest_from/to) tres políticas que parten del mismo nivel real: las rutas fijas (las visitas que se hicieron de verdad), el escenario 1 (lectura simulada = nivel real + error N(0, 2 puntos), 2 % de lecturas ausentes, semilla fija; el ritmo sigue saliendo de las lecturas reales) y el escenario 2 (modelo de llenado ajustado con el histórico hasta el 11-oct, fijo, cuyo último vaciado pasa a ser cada visita propia). Las dos primeras semanas de lecturas solo sirven para que el escenario 1 estime ritmos. Lo depositado en un día se reparte uniformemente y la visita recoge lo que entró antes de su llegada; un desborde es un episodio que cuenta una vez hasta que el contenedor se vacía. Los VRP de la simulación paran a las 100 soluciones (economics.solution_limit) con 20 s de red de seguridad. | propuesto |
| S-24 | **Coste anual de los sensores por amortización lineal.** Coste anual de sensorizar n contenedores = n × (165 € / 5 años + 12 × 1,80 €), sin descuento financiero ni valor residual. | propuesto |
| S-25 | **Proyección a un año con el factor estacional del modelo de llenado.** Lo de las semanas simuladas se lleva a un año multiplicando por 52 semanas / semanas simuladas (params.yaml → economics.weeks_per_year) y por el factor estacional de cada residuo: la media de los factores mensuales del modelo de llenado (S-16) en un año frente a su media en el periodo simulado. Se aplica igual al coste operativo, a los desbordes y a los kg. No se incluyen festivos ni el crecimiento interanual. | propuesto |
| S-26 | **Valor de un sensor por las visitas que evita.** El ahorro anual de sensorizar el contenedor i es el coste marginal de una visita (S-22) por las visitas que se evitan al año: V = kg al año / kg medios al vaciar. Sin sensor, la regla del escenario 2 (τ₂ de params.yaml → policy.max_overflow_risk_s2) vacía cuando la mediana prevista para la siguiente ruta llega a capacidad · exp(−z₂ · s_i), con s_i la desviación log predictiva del modelo de llenado (S-16, S-18) corregida con la cobertura del intervalo en la validación temporal (S-19); con sensor, cuando llega a capacidad · (1 − z₁ · 2 %), con el error de la lectura (σ = 2 puntos, S-10) y τ₁ = policy.max_overflow_risk_s1. Como el nivel avanza a saltos de un periodo entre rutas (7/3 días en textil, 7 en aceite), al vaciar está de media medio periodo por debajo de ese umbral, y nunca recoge menos de lo que entra en un periodo. Los kg al año son el ritmo del modelo desde el 23-nov-2026 durante 52 semanas, con su estacionalidad y tendencia. Los desbordes se suponen iguales con y sin sensor. Un sensor compensa si su ahorro supera su coste anual (S-24) y el número óptimo es el que maximiza el saldo acumulado del ranking. | propuesto |
| S-27 | **Sensibilidad de la sensorización parcial por barrido y bisección.** La decisión que se somete a sensibilidad es la de la sensorización parcial (S-26): cuántos sensores compensan (el número que maximiza el saldo acumulado del ranking), si compensa alguno y si compensan los 90. Cada parámetro de params.yaml → sensitivity.parameters se mueve solo, con los demás en su valor, en una rejilla de ±50 % de su valor (sensitivity.relative_range, sensitivity.grid_points), que se toma como el cambio razonable. El modelo de llenado y la cobertura de la validación quedan fijos: solo cambian las cuentas de S-22, S-24 y S-26. El primer cambio de cada decisión a cada lado del valor base se localiza en la rejilla y se afina por bisección hasta una precisión de 10⁻⁴ × valor base (sensitivity.bisection_tolerance); el valor publicado es el primero en el que la decisión ya ha cambiado. El coste del desborde no entra directamente porque S-26 supone los mismos desbordes con y sin sensor: actúa a través de τ₂ (S-03), que sí se barre. | propuesto |
| S-28 | **Red sintética del tamaño real a partir de Jerez.** Para medir el escalado (#24) se genera una red de 20 naves y 1.512 contenedores (1.033 de textil y 479 de aceite), el tamaño real de Madre Coraje. Las naves se reparten entre 7 ciudades separadas 100 km (params.yaml → scale.city_spacing_km); dentro de una ciudad con varias naves, cada una está a 8 km del centro (scale.depot_spacing_km). Cada nave recibe su parte de los contenedores de cada residuo copiando al azar, con reemplazo, ubicaciones de Jerez respecto a Guadalcacín, giradas un ángulo al azar por nave y con un ruido normal de 0,5 km (scale.jitter_km); conservan si están en zona restringida. Las distancias son la línea recta × 1,35, como en el caso. El día de prueba visita en cada nave la misma fracción de contenedores que el plan con sensores del 23-nov (results/plan_s1.json), con cargas al azar entre el 45 % y el 100 % de la capacidad, como en el banco de pruebas de S-14. La curva de un solo VRP usa de 10 a 60 candidatos obligatorios de textil alrededor de una nave (scale.curve_sizes). Semilla fija (scale.seed). Los tiempos se miden en el portátil del equipo, así que results/scale_benchmark.json se regenera a mano con `uv run mc scale-benchmark` y no forma parte de `dvc repro`. | propuesto |
| S-29 | **Un camión y una furgoneta por nave, contenedor asignado a la nave más cercana.** En la red real cada nave tiene, como Jerez, un camión de textil y una furgoneta de aceite con los mismos parámetros del enunciado, y cada contenedor lo recoge la nave más cercana en línea recta. Cada día se resuelve un VRP multiviaje independiente por nave y residuo, el mismo modelo de Jerez, sin compartir vehículos entre naves. | propuesto |
<!-- assumptions:end -->

## 11. Forma de trabajo

- Cada tarea es un issue del tablero de GitHub Projects, agrupado por milestone (un bloque del enunciado).
- Rama por issue, PR con plantilla (fuentes, supuestos, verificación humana), y squash merge por su autor cuando pasan los checks obligatorios (Python, Front y Quarto). No hace falta aprobación; «Generados al día» se ejecuta pero no bloquea.
- Cada PR recibe un comentario automático con el diff de métricas y parámetros frente a `main`.
- Al fusionar en `main` se publica la web en GitHub Pages: la portada del trabajo y la app en la raíz, y el informe, las slides, el estado y los ADR en `/docs/`.
- Reglas para agentes de código: [`CLAUDE.md`](CLAUDE.md).
