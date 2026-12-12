# Validación 025 — Modelo para adoptar cualquier juego
Fecha: 2026-12-12

| Criterio | Estado | Evidencia |
|---|---|---|
| Juego de prueba solo con su descripción | Cumplido, con reservas (abajo) | Vincular, perfil, coincidencias y agenda: recorrido en el navegador y prueba de la API; después se descartó |
| Pruebas anteriores de los tres juegos en verde | Cumplido | suite de backend 3195 pruebas: 3193 en verde, 1 omitida y 1 intermitente de `riotConfirm` (plazo corto), que pasó 3 de 3 al repetirla; frontend 249; e2e 7/7 |
| Guía escrita y seguida | Cumplido | `guia-nuevo-juego.md` |
| RF-3 | Cumplido | `tests/unit/gameCheck.test.ts` |

## Reservas
- Al añadir un juego, algunas pruebas dejan de compilar o fallan porque enumeran los tres juegos: tablas
  `Record<GameId, …>` en los ayudantes de prueba y `games.test.ts`. Quien incorpore un juego debe completarlas.
- El código de la aplicación compiló y pasó el lint sin cambios propios del juego de prueba.
- RF-7 y RF-8 se apoyan en mecanismos anteriores; no se probaron con una fuente nueva.
- La simulación mantiene sus resultados: las pruebas existentes de los simuladores no cambiaron.

## Pruebas anteriores modificadas
`tests/unit/matching.test.ts`: los casos de la spec 024 llaman ahora a las funciones generalizadas, con los mismos
valores esperados.
