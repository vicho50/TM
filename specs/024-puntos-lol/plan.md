# Plan 024 — Puntos de LoL
Estado: aprobado (2026-12-12, con la autorización general del usuario)

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/domain/rankScale.ts` y copia del frontend | Posición en LP. | RF-2, RF-3 |
| `backend/src/domain/matching.ts` y copia del frontend | Distancia, puntaje y filtro de LoL. | RF-3, RF-4, RF-6, RF-9, RNF-3 |
| `frontend/src/domain/rankProgress.ts`, `shared/utils/copy.ts` | Textos en LP y divisiones. | RF-1 a RF-3 |
| `RankScale`, `MatchEntry`, `RankDistanceBlock`, `MatchFiltersPanel`, `MatchesPage` | Vistas. | RF-2 a RF-5 |

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | La posición en LP se calcula al vuelo desde tier, división y LP. | Guardarla: exigía migrar las cuentas. |
| D-2 | El parámetro `maxRankDistance` se interpreta en divisiones para LoL; el servidor sigue aceptando 0 a 100. | Un parámetro nuevo: el anterior quedaba sin sentido en LoL. |
| D-3 | El normalizado se sigue guardando y lo usan CS2 y R6. | Quitarlo. |
