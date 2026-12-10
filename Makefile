.DEFAULT_GOAL := help
.PHONY: help setup all test lint fix api web demo docs slides db status clean

UV := uv run
PNPM := pnpm -C web
QUARTO := QUARTO_PYTHON=$(CURDIR)/.venv/bin/python quarto

help: ## Lista los comandos
	@grep -E '^[a-z]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-8s %s\n", $$1, $$2}'

setup: ## Instala Python (uv), front (pnpm) y hooks de pre-commit
	uv sync
	$(PNPM) install --frozen-lockfile
	$(UV) pre-commit install
	$(UV) python -m ipykernel install --sys-prefix --name madre-coraje --display-name "madre-coraje (uv)"

all: ## Recalcula solo lo que cambió (dvc repro): DuckDB, contratos, tokens, results/
	$(UV) dvc repro

test: ## Tests Python + front, contratos de imports, checksums y tabla de supuestos
	$(UV) mc check-raw
	$(UV) pytest
	$(UV) lint-imports
	$(UV) mc docs-sync --check
	$(PNPM) test

lint: ## Lint y tipos (lo mismo que el CI)
	$(UV) ruff check .
	$(UV) ruff format --check .
	$(UV) mypy
	$(PNPM) lint
	$(PNPM) typecheck

fix: ## Formatea y corrige automáticamente
	$(UV) ruff format .
	$(UV) ruff check --fix .
	$(PNPM) format

api: ## API FastAPI en http://127.0.0.1:8000
	$(UV) uvicorn madre_coraje.api.app:app --reload --port 8000

web: ## Front en http://localhost:5173
	$(PNPM) dev

demo: all ## UN SOLO COMANDO: regenera resultados y levanta API + front
	$(MAKE) -j2 api web

docs: ## Renderiza informe, slides y sistema de diseño (docs/_site)
	$(QUARTO) render docs

slides: ## Previsualiza las slides con recarga en vivo
	$(QUARTO) preview docs/slides/index.qmd

db: ## Reconstruye la base DuckDB para el Database tool de PyCharm
	$(UV) mc build-db

status: ## Estado del proyecto: issues abiertas por milestone y métricas
	gh issue list --state open --limit 100 --json number,title,milestone,labels --template '{{range .}}{{.milestone.title}}	#{{.number}} {{.title}}{{"\n"}}{{end}}' | sort
	$(UV) dvc metrics show

clean: ## Borra artefactos locales regenerables
	rm -rf data/processed web/dist docs/_site docs/.quarto .pytest_cache .mypy_cache .ruff_cache
