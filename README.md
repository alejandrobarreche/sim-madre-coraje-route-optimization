# Vuelta · rutas de recogida para Madre Coraje

Cada mañana, Vuelta decide qué contenedores de ropa y de aceite usado hay que vaciar en Jerez y en qué orden pasar por ellos, en lugar de seguir rutas fijas. Lo resuelve de dos formas: con sensores de llenado en los contenedores y sin ellos, estimando cuánto llevan a partir del histórico de recogidas.

**[Web](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/)** · [App](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/app.html) · [Informe](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/docs/report/) · [Slides](https://alejandrobarreche.github.io/sim-madre-coraje-route-optimization/docs/slides/) · [Enunciado](docs/assignment/ENUNCIADO.md)

![La app con la ruta de ropa del lunes 23 de noviembre: los contenedores que se vacían, los dos viajes del camión desde Guadalcacín y los indicadores del día](docs/assets/readme/app-plan.webp)

## El resultado

![Coste de un año de recogida con las rutas fijas, con sensores en los 90 contenedores y sin sensores](docs/assets/readme/coste-anual.svg)

Planificar cada día sale más barato que las rutas fijas y casi elimina los desbordes. Con sensores la ruta es algo más barata, pero los sensores cuestan más de lo que ahorran, así que sale a cuenta planificar sin ellos.

## Cómo funciona

- **Con sensores**: con la lectura de las 06:00 se calcula la probabilidad de que cada contenedor se desborde antes de la siguiente ruta, y los que pasan del umbral se recogen hoy.
- **Sin sensores**: un modelo de llenado entrenado con el histórico (estacionalidad, tendencia y visitas desbordadas como datos censurados) estima cuánto lleva cada contenedor y con qué incertidumbre.
- **La ruta**: varios viajes por vehículo con su capacidad, la jornada de 08:00 a 15:00 y la ventana de Centro, resuelto con OR-Tools y contrastado con un modelo exacto en HiGHS.

## Ejecutarlo

Hace falta [uv](https://docs.astral.sh/uv/), Node 24 con pnpm y `make` (Quarto solo para el informe y las slides).

```bash
make setup
```

```bash
make demo
```

`make demo` regenera los resultados y abre la app en <http://localhost:5173>. Sin la API, la app lee los resultados de `results/`.

Los supuestos del modelo están en [config/SUPUESTOS.md](config/SUPUESTOS.md). Los datos son sintéticos y con fines docentes. Trabajo de Simulación de Sistemas Logísticos, 4.º de Ingeniería Matemática, UAX, 2026.
