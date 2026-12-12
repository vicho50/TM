# Validación 024 — Puntos de LoL
Fecha: 2026-12-12

| Criterio | Estado | Evidencia |
|---|---|---|
| RF-1 a RF-9 con pruebas en verde | Cumplido | `tests/unit/matching.test.ts`, `tests/controllers/matches.test.ts`, `rankDistance.test.ts`; suite de backend 3187 pruebas (3186 en verde, 1 omitida); frontend 249; e2e 7/7 |
| Ficha, coincidencias y filtro de LoL sin «pts» | Cumplido | Recorrido automatizado, sin errores de consola |
| CS2 y R6 igual que antes | Cumplido | Sus valores esperados en las pruebas no cambiaron |

## Pruebas anteriores modificadas
Las expectativas de LoL de las specs 005 pasaron de la escala 0 a 100 a LP. Las pruebas generales del motor usan ahora
CS2. En R6 y CS2 no cambió ningún valor.

## Observaciones
- A 375 px, Coincidencias mide 1 px más que la pantalla; ningún elemento sobresale. No se comprobó si ya ocurría antes.
