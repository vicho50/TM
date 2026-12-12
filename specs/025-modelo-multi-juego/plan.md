# Plan 025 — Modelo para adoptar cualquier juego
Estado: aprobado (2026-12-12, con la autorización general del usuario)

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/domain/games.ts` y `frontend/src/domain/games.ts` | Descripción completa: escala, bloques que ofrece, validación y simulación. | RF-1, RF-4, RF-6 |
| `domain/gameCheck.ts` (ambos) y `backend/src/index.ts` | Detecta una descripción incompleta antes de atender. | RF-3 |
| `rankScale`, `matching`, `rankProgress`, simuladores, `accountRules` | Leen la descripción en lugar de preguntar por un juego. | RF-2, RF-4 |
| Vistas (filtros, fichas, resumen por juego) | Igual, desde la descripción. | RF-1, RF-6 |
| `guia-nuevo-juego.md` | Guía. | RNF-3 |

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | La descripción es código tipado en el repositorio. | En la base de datos: exige administración, fuera de alcance. |
| D-2 | La descripción sigue duplicada en servidor y frontend, como el resto del dominio. | Un paquete compartido: cambia la estructura del repositorio. |
| D-3 | RF-7 y RF-8 los cumplen `domain/sources.ts` y los clientes opcionales ya existentes; no se rehacen. | Un sistema de adaptadores sin un segundo caso que lo pida. |
| D-4 | La comprobación de RF-3 corre al arrancar el servidor y en las pruebas. | Solo con tipos: no detecta listas vacías ni valores incoherentes. |
