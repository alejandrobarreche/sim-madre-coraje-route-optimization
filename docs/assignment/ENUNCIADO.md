# Caso MADRE CORAJE

Sois el equipo de operaciones y datos de la delegación de Madre Coraje en Jerez de la Frontera. Tenéis que rediseñar cómo se recogen los contenedores de ropa y de aceite de cocina usado en dos escenarios: con los contenedores sensorizados y sin sensores.

- **Formato:** equipos de dos personas.
- **Duración:** una semana de trabajo.
- **Entrega:** código el día de la exposición.
- **Exposición:** 10 minutos de exposición y demostración por equipo.

---

## Madre Coraje

Madre Coraje nace en Jerez a comienzos de los años noventa. Su fundador, Antonio Gómez Moreno, viajó a Perú para ayudar a los niños de la calle de Lima y en 1992 se constituyó la asociación. Toma el nombre de María Elena Moyano, «Madre Coraje», líder social afroperuana asesinada en 1992. En noviembre de 2023 la asociación traspasó sus activos a la Fundación Madre Coraje, que hoy coopera con comunidades empobrecidas de Perú y Mozambique y desarrolla acción social y educación en España.

Su modelo es poco habitual en una ONG: buena parte de sus recursos sale del reciclaje. Recoge ropa, aceite, libros, juguetes, papel, radiografías o material sanitario.

- La ropa nueva con etiqueta se envía como ayuda humanitaria a Perú y Mozambique.
- La ropa usada se vende a precios simbólicos en sus tiendas solidarias o se dona a entidades sociales.
- La ropa que no se puede reutilizar se entrega a gestores de residuos.
- El aceite usado se convierte en jabón solidario en su fábrica de Jerez o se vende a empresas que lo transforman en biodiésel.

Es gestora y transportista de residuos urbanos autorizada por la Junta de Andalucía (GRU327-R-T-N) y tiene la certificación ISCC de sostenibilidad para biocombustibles. A los bares, restaurantes y hoteles que le donan aceite les entrega un certificado de donación deducible en el Impuesto de Sociedades, de 0,70 € por kilo.

### Datos reales de la entidad

| Concepto | Valor |
|---|---|
| Sede central | C/ Cañada Ancha s/n, Guadalcacín (Jerez de la Frontera) |
| Delegaciones en España | Jerez, Cádiz, Córdoba, Granada, Huelva, Málaga, Jaén, Sevilla, Madrid, Pamplona, Gijón y León; oficinas en Lima y Maputo |
| Contenedores en la vía pública (2022) | 1.512 en Andalucía y Madrid: 1.033 de ropa y 479 de aceite |
| Naves logísticas (2022) | 20 (Jerez, Málaga, Córdoba, Granada, Huelva, Madrid y Sevilla) |
| Residuos recogidos (2024) | Más de 4 millones de kg (ropa, aceite, libros y objetos) |
| Aceite usado recuperado (2024) | 400.000 kg |
| Jabón solidario fabricado en Jerez (2024) | 29.715 kg; reto de 30.000 kg para 2025 |
| Ropa puesta en circulación en tiendas (2024) | 144.000 kg en 35 tiendas solidarias; 12.800 kg donados a entidades sociales |
| Personas (2024) | 2.675, de las que 1.129 son voluntarias (78 % mujeres) |
| Personas beneficiadas (2024) | Más de 490.000 en Perú, Mozambique y España |
| Ingresos (2025) | 30,6 % privados, 39,5 % públicos y 29,9 % en especie; el 89,8 % se destina a la misión |
| Ejemplos locales | Chipiona, 1.er trimestre de 2026: 4.890 kg de ropa y 781,5 l de aceite (4.415 kg y 710,5 l en el mismo periodo de 2025). Barbate, enero-septiembre de 2025: 14.175 kg de ropa y 2.696 l de aceite |

El contexto empuja a mejorar la recogida. La Ley de residuos obliga a los ayuntamientos a recoger el textil por separado desde 2025, pero en 2024 la recogida selectiva de textil en España fue de 118.951 toneladas, unos 2,45 kg por habitante, y el 87 % de la ropa usada sigue acabando en el vertedero. En el aceite, un litro vertido por el fregadero contamina unos 1.000 litros de agua. Cada contenedor que se desborda es ropa que acaba en el suelo o robada, aceite que no llega a la fábrica de jabón y una queja del ayuntamiento que concede el espacio público.

---

## El problema: la recogida en Jerez

Para este caso trabajaréis con una red ficticia de la delegación de Jerez: **60 contenedores de textil y 30 de aceite** repartidos en 14 barrios de la ciudad y en Guadalcacín. Las ubicaciones, las tasas de llenado y los costes son inventados, aunque verosímiles. Todos los vehículos salen de la sede central de Guadalcacín y vuelven a ella a descargar: la ropa se clasifica allí y el aceite va a la fábrica de jabón.

Hoy la recogida sigue rutas fijas:

- **Textil:** seis sectores (L1, X1, V1, L2, X2 y V2), cada uno se vacía cada 14 días. Los sectores 1 se vacían los lunes, miércoles y viernes de las semanas impares, y los sectores 2, esos mismos días de las semanas pares.
- **Aceite:** cuatro sectores (A, B, C y D), que se vacían un miércoles de cada cuatro, es decir, cada 28 días.

El conductor pesa lo que saca de cada contenedor con la báscula de la grúa y anota cómo lo encontró. El resultado no convence a nadie: unos contenedores se desbordan antes de que pase el camión y otros se visitan medio vacíos.

La dirección quiere pasar a un **calendario dinámico**: el camión de textil sale los lunes, miércoles y viernes y la furgoneta de aceite los lunes, y cada día solo se visitan los contenedores que lo necesitan, en el orden óptimo. Hay dos caminos y el patronato quiere compararlos antes de invertir:

1. Instalar sensores de llenado en los 90 contenedores.
2. Estimar el llenado con un algoritmo construido sobre el histórico de recogidas.

### Datos de la operación

| Concepto | Valor |
|---|---|
| Capacidad útil de un contenedor de textil | 220 kg |
| Capacidad útil de un contenedor de aceite (botellas cerradas) | 130 kg de aceite |
| Camión de textil con grúa y báscula: carga útil · coste | 1.400 kg · 0,42 €/km |
| Furgoneta de aceite: carga útil · coste | 600 kg · 0,26 €/km |
| Conductor (el acompañante es voluntario) | 21 €/hora |
| Velocidad media en ruta urbana | 25 km/h |
| Tiempo de vaciado por contenedor: textil · aceite | 6 min · 4 min |
| Descarga en la base al terminar cada viaje: textil · aceite | 20 min · 15 min |
| Jornada | 08:00 a 15:00, salida y regreso a Guadalcacín |
| Distancia entre dos puntos | Distancia en línea recta × 1,35 (ya calculada en la matriz) |
| Coste de cada desbordamiento: textil · aceite | 30 € · 20 € (limpieza, quejas, material perdido) |
| Sensor de llenado por ultrasonidos con conexión NB-IoT | 165 € instalado · 1,80 €/mes · vida útil 5 años |
| Precisión del sensor | ±4 puntos de llenado; un 2 % de las lecturas diarias no llega |

### Ficheros del caso

| Fichero | Contenido | Escenario |
|---|---|---|
| `contenedores.csv` | Los 90 contenedores y la base: id, tipo (TEX o ACE), barrio, tipo de ubicación (calle, supermercado, colegio, parroquia, punto limpio, zona de bares, mercado), coordenadas, capacidad, si está en zona restringida, sector actual y fecha de alta | 1 y 2 |
| `historico_recogidas.csv` | 3.689 visitas entre el 4-nov-2024 y el 20-nov-2026: fecha, contenedor, kg recogidos, estado observado (casi vacío, medio, lleno o desbordado) y días desde la visita anterior. El 1-nov-2024 se vaciaron todos los contenedores | 2 |
| `lecturas_sensores.csv` | Lectura diaria de llenado (%) a las 06:00 de los 90 contenedores, del 28-sep al 23-nov-2026 | 1 |
| `matriz_distancias.csv` | Distancia en km entre todos los puntos, base incluida | 1 y 2 |

---

## Condiciones de cada escenario

**Escenario 1. Contenedores sensorizados.** Cada mañana a las 06:00 tenéis el nivel de llenado de los 90 contenedores. Con las lecturas del lunes 23 de noviembre de 2026 a las 06:00, decidid qué contenedores se recogen ese día y en qué orden. Las lecturas anteriores sirven para estimar a qué ritmo se llena cada uno.

**Escenario 2. Contenedores sin sensores.** Solo tenéis el histórico de recogidas. Tenéis que diseñar un algoritmo que estime cuánto lleva acumulado cada contenedor y cuándo se llenará, y decidir con él la ruta del mismo lunes 23 de noviembre. No podéis usar las lecturas de los sensores para estimar, pero sí para comprobar después lo bien que lo ha hecho vuestro algoritmo.

**Trampas del histórico.**

- Cuando un contenedor estaba desbordado, los kilos anotados son su capacidad, no lo que la gente depositó: el resto se perdió. Es un dato censurado.
- Un 4 % de las visitas no tiene peso porque la báscula no lo registró.
- Hay días festivos y rutas canceladas, así que no todos los intervalos duran 14 o 28 días.
- Tres contenedores de textil se instalaron en 2026 y tienen poca historia.

**Lo que mueve el llenado.**

- La ropa aumenta con los cambios de armario de primavera y otoño y cae en agosto.
- Los contenedores junto a colegios casi se paran en vacaciones escolares.
- El aceite sube después de Navidad, en Semana Santa y durante la Feria del Caballo de Jerez, en mayo, sobre todo en las zonas de bares.
- La gente deposita más los fines de semana y el volumen crece año a año.

Nada de esto viene explicado en los datos: lo tenéis que descubrir.

**Siguiente ruta.** Si un contenedor no se recoge el lunes 23, la siguiente oportunidad es el miércoles 25 para el textil y el lunes 30 para el aceite.

---

## Restricciones

Estas cinco reglas valen para los dos escenarios:

1. **Capacidad:** ningún viaje puede superar la carga útil del vehículo (1.400 kg el camión y 600 kg la furgoneta). Se puede volver a la base a descargar y salir de nuevo: un mismo vehículo puede hacer varios viajes al día.
2. **Jornada:** el vehículo sale a las 08:00 y debe estar de vuelta, descargado, antes de las 15:00. Hay un solo camión de textil y una sola furgoneta de aceite.
3. **Zona centro:** los 11 contenedores del barrio Centro (zona_restringida = sí) están en calles peatonales con acceso de carga y descarga solo de 08:00 a 11:00.
4. **Nivel de servicio:** ningún contenedor debería desbordarse antes de la siguiente ruta. En el escenario 2 no podéis garantizarlo: fijad el riesgo máximo que aceptáis y justificadlo con los costes.
5. **Prioridad:** si no cabe todo, se quedan fuera los contenedores menos urgentes y la hoja de ruta debe indicar cuáles se aplazan.

---

## El entregable

El entregable es el código que optimiza las rutas en el escenario 1 y en el escenario 2, con un front que permita usar la solución. Podéis elegir el lenguaje y las librerías (Python con OR-Tools, PuLP o una heurística propia, y Leaflet, Streamlit o similar para el front). Debe incluir:

- **Escenario 1:** a partir de las lecturas de los sensores, la selección de contenedores y la ruta óptima del lunes 23-nov-2026 para el textil y para el aceite.
- **Escenario 2:** el algoritmo de estimación del llenado entrenado con el histórico, su validación y la ruta óptima del mismo día con los contenedores que elija.
- **Front:** un mapa con los contenedores coloreados según su nivel (medido o estimado), las rutas dibujadas por viajes, los indicadores del día (contenedores, kg, km, hora de fin, coste y desbordes esperados), un selector de escenario y de residuo, y la hoja de ruta del conductor descargable (orden, contenedor, barrio, hora de llegada y kg esperados).
- **README:** cómo se ejecuta con un solo comando y qué supuestos habéis tomado.

---

## Qué tenéis que responder y exponer

En los 10 minutos de exposición, dedicad unos 3 minutos a la demostración del front y el resto a justificar las decisiones.

1. **Diagnóstico.** Con el histórico de 2025, calculad para textil y para aceite las visitas, los kg recogidos, el porcentaje de visitas a contenedores casi vacíos, el porcentaje de desbordamientos, los km aproximados de las rutas fijas y el coste por kg recogido. Explicad por qué una misma política provoca a la vez desbordes y visitas inútiles.
2. **Escenario 1: regla y ruta.** Definid la regla que decide qué contenedor se recoge hoy y formulad el problema de rutas como modelo matemático: variables, función objetivo y restricciones (carga, varios viajes, jornada y ventana de la zona centro). Decid si lo resolvéis de forma exacta o con una heurística y por qué. Dad la ruta del 23-nov: contenedores, viajes, km, hora de fin, kg y coste.
3. **Escenario 2: algoritmo de estimación.** Explicad vuestro modelo de llenado y cómo trata la estacionalidad, la tendencia, los datos censurados, los contenedores con poca historia y la incertidumbre. Validadlo: entrenad con los datos hasta el 31-ago-2026 y predecid las recogidas posteriores. Dad el error medio en kg y cuántos de los desbordes reales habríais anticipado y con cuántas falsas alarmas. Dad después la ruta del 23-nov con los mismos indicadores que en la pregunta 2.
4. **Sensores sí o no.** Comparad los dos escenarios el mismo día y llevadlo a un año: coste de rutas, desbordes esperados y coste de los sensores. ¿Compensa sensorizar los 90 contenedores? Si sensorizarais solo una parte, ¿cuáles elegiríais y con qué criterio? Usad las lecturas reales del 23-nov para medir cuánto se equivocó vuestro algoritmo.
5. **Producto.** Enseñad el front. ¿Qué ve el conductor por la mañana y qué ve la delegada? ¿Qué cambiaríais para usarlo en las 20 naves y los 1.512 contenedores reales de Madre Coraje?
6. **Sensibilidad.** Encontrad el parámetro que, con un cambio razonable, os haría cambiar de decisión. Por ejemplo: el precio del sensor, el coste de un desbordamiento, el riesgo máximo aceptado en el escenario 2 o la carga útil del camión. Dad el valor exacto en el que cambia la decisión.

---

*Caso para el módulo de «Rutas de recogida y logística inversa» · 4º Matemáticas · UAX · Noviembre 2026 · @Javier Goikoetxea*
