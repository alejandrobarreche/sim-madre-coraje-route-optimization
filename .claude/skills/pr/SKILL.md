---
name: pr
description: Abre o actualiza el pull request de la rama actual con la plantilla del proyecto (fuentes, supuestos, verificación humana). Usar cuando el usuario diga "/pr", "abre el PR" o al terminar un issue.
---

**Finalidad**: que cada PR llegue revisable por una persona en cinco minutos.

1. **Comprobar**: `make lint`, `make test` y, si cambiaron datos, params, contratos o tokens, `make all`. Si algo falla, arréglalo antes de seguir.
2. **Commit** de lo pendiente (Conventional Commits, sin firmas de IA) y `git push -u origin HEAD`.
3. **Cuerpo**: rellena `.github/pull_request_template.md`:
   - `Closes #<N>`.
   - **Fuentes usadas**: anclas de `ENUNCIADO`, entradas de `references.bib`.
   - **Supuestos nuevos**: ids S-xx añadidos o cambiados.
   - **Qué debe verificar el humano**: pasos concretos (consulta SQL en `analisis.*`, celda del Excel, mirar la ruta en `make demo`, comparar una cifra con el enunciado).
4. **Crear**: `gh pr create --fill-first --body-file <tmp>`; si ya existe, `gh pr edit`.
5. **Informar** del enlace y de los checks con `gh pr checks`.
