# Validación 026 — Amigos y visibilidad
Fecha: 2026-12-12

| Criterio | Estado | Evidencia |
|---|---|---|
| RF-1 a RF-13 con pruebas en verde | Cumplido | `tests/unit/friendship.test.ts`, `tests/controllers/friends.test.ts`, `mockFriends.test.ts`; suite de backend 3183 pruebas (una de la spec 020 actualizada por RF-13, 1 omitida); frontend 246; e2e 7/7 |
| Navegador con tres usuarios | Cumplido | Recorrido automatizado: aviso al desconocido, solicitud, aceptación, lo que ve el amigo, eliminación; 375 px sin desborde; sin errores de consola |
| Ninguna respuesta a un no amigo lleva estadísticas restringidas | Cumplido | Prueba sobre resumen, cuenta, lista de cuentas y coincidencias |

## Cambio sobre la spec 020
RF-13 sustituye, para las personalizadas, a la regla que las guardaba como «other». Se actualizó esa prueba.

## Límites conocidos
- RF-12 (no consultar Leetify) se revisó en el código; no tiene una prueba propia.
- Las partidas personalizadas ya guardadas no se pueden distinguir (no se guardó su cola); desaparecen al salir de las
  últimas partidas guardadas.
