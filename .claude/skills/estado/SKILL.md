---
name: estado
description: Resume el estado del proyecto (milestones, issues en curso, PRs abiertos, supuestos sin validar y métricas). Usar con "/estado", "¿cómo vamos?" o "¿qué queda?".
---

**Finalidad**: una foto del proyecto en menos de 20 líneas.

1. **Milestones**: `gh api repos/{owner}/{repo}/milestones?state=open` → progreso cerradas/total por bloque.
2. **En curso**: `gh pr list --json number,title,author,reviewDecision,statusCheckRollup` y `gh issue list --label estado:en-curso`.
3. **Pendiente de verificación humana**: `gh issue list --label verificar:humano`.
4. **Supuestos**: los de `config/assumptions.yaml` con `estado: propuesto`.
5. **Métricas**: `uv run dvc metrics show` y, si hay rama, `uv run dvc metrics diff main`.
6. **Salida**: tabla corta por milestone, bloqueos y la siguiente tarea recomendada.
