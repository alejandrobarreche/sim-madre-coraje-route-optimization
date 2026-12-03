---
name: tarea
description: Empieza a trabajar en un issue de GitHub del proyecto. Lee el issue, crea la rama, mueve el item a In progress en el Project y planifica según sus criterios de aceptación. Usar cuando el usuario diga "/tarea N", "empieza el issue N" o "coge la siguiente tarea".
---

**Finalidad**: arrancar un issue sin saltarse ningún paso del flujo del equipo.

1. **Leer el issue**: `gh issue view <N> --comments`. Si no hay número, propone el siguiente con `gh issue list --milestone "<milestone abierto más bajo>" --label "estado:listo" --assignee ""`.
2. **Asignar**: `gh issue edit <N> --add-assignee @me`.
3. **Rama**: desde `main` actualizada, `git switch -c feat/<N>-<slug>` (`fix/` si es un bug).
4. **Project**: mueve el item a «In Progress»: `gh project item-list 2 --owner alejandrobarreche --format json` para el id del item y `gh project item-edit --project-id <id> --field-id <Status> --single-select-option-id <In Progress>` con los IDs de `.github/project.json`.
5. **Plan**: resume en 3–6 pasos cómo cumplir cada criterio de aceptación, qué parámetros de `params.yaml` usa, qué supuestos nuevos prevés y qué tendrá que verificar el humano. Espera conformidad si la tarea es de modelo (selección, estimación, VRP, economía).
