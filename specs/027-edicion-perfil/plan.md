# Plan 027 — Edición del perfil
Estado: aprobado (2026-12-12, con la autorización general del usuario)

Depende de las specs 021 (versión de las sesiones) y 022 (segundo factor).

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/controllers/password.ts` | `POST /api/password/change` con sesión; anula enlaces pendientes y las demás sesiones. | RF-1 a RF-3, RF-8, RF-9 |
| `backend/src/controllers/users.ts` | `PUT /api/users/me/username`. | RF-4 a RF-6, RF-10 |
| `backend/src/services/credentials.ts` | `validateUsername`, compartida con el registro. | RF-4 |
| `backend/src/models/user.ts` | `usernameChangedAt`. | RF-10 |
| `frontend/src/features/security/components/` | Formularios de nombre de usuario y contraseña. | RF-1, RF-4 |
| `frontend/src/services/` | Contrato, HTTP y simulado. | RF-1, RF-4 |

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | Rutas propias; `PATCH /api/users/me` sigue ignorando nombre y contraseña. | Ampliar el PATCH: cambiaba comportamiento ya probado. |
| D-2 | El nombre único lo garantiza el índice de `usernameKey`; el plazo, el filtro de la escritura. | Consultar antes de escribir: dos peticiones a la vez pasarían. |
| D-3 | El modo simulado no aplica el límite de 30 días. | Guardar fechas en el simulado solo para eso. |
