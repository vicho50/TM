# Plan 023 — Consumo de los datos de CS2
Estado: aprobado (2026-12-12, con la autorización general del usuario)

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/services/leetifyCache.ts` | Envuelve al cliente de Leetify con la caché. | RF-7 a RF-11 |
| `backend/src/index.ts` | Usa el cliente con caché. | RF-7 |

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | Envoltorio del cliente, activado solo al arrancar el servidor. | Caché dentro del cliente o del controlador: cambiaba las pruebas existentes. |
| D-2 | 15 minutos. | 8 horas (el máximo): las partidas nuevas tardarían demasiado. |
