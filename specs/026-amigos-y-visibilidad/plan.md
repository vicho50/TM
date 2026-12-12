# Plan 026 — Amigos y visibilidad de estadísticas
Estado: aprobado (2026-12-12, con la autorización general del usuario)

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/domain/friendship.ts` | Clave del par, quién ve qué y cuenta sin estadísticas. | RF-4, RF-8 a RF-10 |
| `backend/src/models/friendship.ts` | Una relación por par (`tmu_friendships`). | RF-1 a RF-6 |
| `backend/src/controllers/friends.ts` | `/api/friends`. | RF-1 a RF-7 |
| `backend/src/services/friendships.ts` | Aplica la visibilidad a las respuestas y borra relaciones. | RF-10, RF-11 |
| `backend/src/controllers/accounts.ts` | `PUT /api/accounts/:id/visibility` y lecturas filtradas. | RF-8, RF-10 |
| `backend/src/controllers/users.ts` | Resumen y partidas de Leetify; borrado de la cuenta. | RF-10, RF-12 |
| `backend/src/services/matchInputs.ts` | Coincidencias sin estadísticas restringidas. | RF-10 |
| `backend/src/domain/riotData.ts` | Descarta las personalizadas. | RF-13 |
| `frontend/src/features/friends/` | Página «Amigos» y acciones en la ficha. | RF-1 a RF-7 |
| `frontend/src/features/profile/` | Selector de visibilidad y aviso de restringidas. | RF-8, RF-10 |

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | Una colección con clave única por par. | Listas de amigos en cada usuario: dos escrituras que pueden quedar a medias. |
| D-2 | Solo se guarda `statsVisibility: "friends"`; sin campo es «cualquiera». | Migrar las cuentas existentes. |
| D-3 | La restricción se aplica al construir cada respuesta, consultando la relación en ese momento. | Guardar permisos: habría que mantenerlos. |
| D-4 | Dentro de «estadísticas»: historial de rango, partidas, tasa, tendencia y horas. | Ocultar también el rango vigente: rompe las coincidencias. |
