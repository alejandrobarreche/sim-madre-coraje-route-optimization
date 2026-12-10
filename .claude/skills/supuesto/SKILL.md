---
name: supuesto
description: Añade o actualiza un supuesto en config/assumptions.yaml y regenera config/SUPUESTOS.md. Usar cuando se tome una decisión que no viene del enunciado, o con "/supuesto".
---

**Finalidad**: que ninguna decisión del modelo quede implícita.

1. **Id**: siguiente `S-xx` libre en `config/assumptions.yaml`.
2. **Campos**: `titulo`, `supuesto` (comprobable), `justificacion` (dato, cita o test que lo respalda; si no hay, «[VERIFICAR]»), `impacto`, `fuente`, `estado: propuesto`, `responsable: ""`.
3. **Si es un valor numérico**: añádelo también en `params.yaml` con `source: "assumption:S-xx"`.
4. **Regenera**: `uv run mc docs-sync` y `uv run pytest tests/test_assumptions.py`.
5. **Nunca** pongas `estado: validado`; lo cambia una persona.
