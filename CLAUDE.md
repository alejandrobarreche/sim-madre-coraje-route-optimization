# Vuelta · Caso Madre Coraje

Optimización de rutas de recogida (textil y aceite) para el caso Madre Coraje de Simulación de Sistemas Logísticos (UAX). Núcleo en Python 3.12 (uv, pandas, DuckDB, OR-Tools, HiGHS), pipeline con DVC, API FastAPI, front React + Vite + Leaflet y docs en Quarto. Enunciado: @docs/assignment/ENUNCIADO.md

## Reglas clave

**Siempre**
- Saca cada parámetro de `params.yaml` vía `load_params()`, con su `source`. Si falta uno, añádelo allí con su fuente antes de usarlo.
- Registra en `config/assumptions.yaml` cada decisión que no venga del enunciado (`estado: propuesto`) y cítala por su id (`S-08`).
- Escribe cifras en informe y slides con `m(...)`/`pct(...)` de `madre_coraje.report`, leyendo `results/metrics.json`.
- Pasa toda ruta generada por `routing/validate.py::validate_plan` y añade un test que lo compruebe.
- Ejecuta `make lint` y `make test` antes de cada commit; `make all` si tocaste datos, params, contratos o tokens.
- Escribe en la descripción del PR qué tiene que verificar el humano, con pasos concretos.

**Nunca**
- No modifiques `data/raw/`: el CI compara checksums. Transforma en código y guarda en `data/processed/`.
- No uses `lecturas_sensores.csv`, `sensores.lecturas` ni `io.sensors` en `estimation/`: es fuga de datos del escenario 2. Solo se permiten en `selection/` y para validar después.
- No inventes cifras, fuentes ni citas. Si algo no tiene fuente, escribe **[VERIFICAR]**.
- No edites a mano los generados: `results/`, `web/src/contracts/`, `web/src/styles/tokens.*`, `docs/_brand.yml`, la tabla de `config/SUPUESTOS.md`. Regenera con `make all` o `uv run mc docs-sync`.
- No cambies `estado` de un supuesto a `validado`: lo hace una persona.
- No uses `.ipynb`; usa notebooks marimo en `notebooks/`.

## Git y commits

Haz commit tú solo al terminar cada cambio significativo, sin preguntar, siempre en una rama de trabajo.

- **Ramas**: una por issue, `feat/<n>-slug` o `fix/<n>-slug`. Nunca trabajes ni hagas push sobre `main`.
- **Formato**: Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`), en español.
- **Autoría**: nunca añadas una IA como coautor ni firmas tipo «Generated with…» en commits ni PR.
- **PR**: pequeño, con `Closes #<n>` y la plantilla rellena. Lo fusiona su autor con squash cuando pasan los checks obligatorios (Python, Front y Quarto); no hace falta aprobación. Si toca datos, params o `results/`, mira antes «Generados al día», que no bloquea.
- **Push**: solo de tu rama, al abrir o actualizar su PR.
- **Conflictos en generados** (`dvc.lock`, `results/`, `uv.lock`, `pnpm-lock.yaml`, tipos TS): no los resuelvas a mano; acepta cualquier versión y regenera (`make all`, `uv lock`, `pnpm -C web install`).

## Comandos

```bash
make setup                    # uv sync, pnpm install, pre-commit, kernel Jupyter de Quarto
make all                      # dvc repro: recalcula solo etapas afectadas
make demo                     # make all + API (:8000) + front (:5173)
make test                     # checksums, pytest, import-linter, supuestos al día, vitest
make lint                     # ruff, ruff format --check, mypy, biome, tsc
make fix                      # formatea y corrige
make docs                     # quarto render docs → docs/_site
make db                       # reconstruye data/processed/madre_coraje.duckdb
make status                   # issues abiertas por milestone + dvc metrics show
uv run mc --help              # etapas del pipeline (build-db, network, metrics, tokens, contracts, docs-sync)
uv run pytest tests/test_validate.py -k overload   # un test concreto
uv run dvc exp run -S 'waste.TEX.overflow_cost_eur.value=40'   # experimento de sensibilidad
uv run python scripts/readme_figures.py   # gráfica del README desde results/metrics.json
```

## Arquitectura

Las capas las impone import-linter (`pyproject.toml`): cli/api → pipeline → exports → sensitivity → economics → routing/selection/estimation/diagnosis → io → params → contracts.

| Ruta | Qué contiene |
|---|---|
| `params.yaml` | Parámetros con `value` y `source` |
| `config/assumptions.yaml` | Registro de supuestos S-xx |
| `src/madre_coraje/contracts.py` | Modelos Pydantic compartidos con el front |
| `src/madre_coraje/io/` | Loaders con esquemas pandera y build de DuckDB |
| `src/madre_coraje/routing/` | `validate.py` (independiente), `solvers/` (OR-Tools, MILP) |
| `src/madre_coraje/pipeline.py` + `cli.py` | Etapas de `dvc.yaml` |
| `sql/` | Vistas DuckDB en el esquema `analisis` |
| `results/` | Salidas versionadas que leen front y docs |
| `design/tokens.json` | Fuente única del sistema de diseño |
| `docs/` | Quarto: `report/`, `slides/`, `decisions/` (ADR), `diagrams/` (Mermaid) |
| `web/src/` | App React; datos vía `lib/data.ts` (API con fallback a `results/`) |

## Convenciones

- **Comentarios**: ninguno salvo el porqué de algo no obvio, citando ecuación o supuesto (`# ec. (4), S-07`). Sin docstrings de relleno; solo en comandos CLI y funciones públicas no evidentes.
- **Idioma**: identificadores en inglés; columnas de datos con su nombre original en español; docs, commits y mensajes de error en español.
- **Tiempos**: minutos desde las 00:00 (`float`) en contratos y modelos; formatea con `min_to_hhmm`.
- **Tests**: los que comprueban hechos del enunciado van en `tests/test_data_facts.py` con la cita en el docstring del módulo.

## Flujos habituales

**Añadir una etapa al pipeline** (p. ej. `plan_s1`)
1. Función `stage_*` en `pipeline.py` que escribe en `results/` validando contra `contracts.py`.
2. Comando en `cli.py`.
3. Etapa en `dvc.yaml` con `deps`, `params` y `outs` (`cache: false`).
4. Si cambian los contratos: `make all` regenera schema y tipos TS.

**Añadir una decisión de modelo**
1. Supuesto en `config/assumptions.yaml`.
2. ADR en `docs/decisions/` copiando `0001-stack.qmd`, si afecta a la exposición.

## Cuidado con

- Visitas «desbordado»: los kg son la capacidad con ruido de báscula ±2 %. Son datos censurados, no observaciones.
- Ventana de Centro: el vaciado debe empezar antes de las 11:00 (S-07). La descarga final cuenta dentro de la jornada (enunciado).
- OR-Tools parado por tiempo da rutas distintas por máquina: para por `params.solver.solution_limit` (S-04).
- `make docs` necesita el kernel `madre-coraje` (lo instala `make setup`).

## Más información

- Proyecto para personas: @README.md · supuestos: @config/SUPUESTOS.md
- Skills del proyecto: `/tarea`, `/pr`, `/supuesto`, `/estado` en `.claude/skills/`.
