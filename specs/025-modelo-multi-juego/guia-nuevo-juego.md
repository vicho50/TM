# Cómo incorporar un juego

Un juego sin fuente real funciona solo con su descripción: cuentas, perfil, coincidencias y agenda, con datos simulados y
etiquetados.

## Pasos

1. **Identificador.** Elige uno corto en minúsculas y añádelo al tipo `GameId` en `backend/src/domain/games.ts` y en
   `frontend/src/domain/types.ts`.
2. **Descripción del servidor.** Añade su entrada en `GAMES` de `backend/src/domain/games.ts`.
3. **Descripción de la interfaz.** Añade la misma entrada en `frontend/src/domain/games.ts`, más `accent`, `inkVar`
   (`var(--game-ink-<id>)`) y `distanceFilter`.
4. **Color.** Añade `--game-ink-<id>` con el valor de `accent` en los dos temas de `frontend/src/styles/tokens.css`.
5. **Comprobar.** `npm run typecheck`, `npm run lint` y `npm test` en `backend/` y `frontend/`. El servidor no arranca si
   la descripción está incompleta y dice qué falta.

## Campos de la descripción

| Campo | Contenido |
|---|---|
| `name`, `shortName` | Nombre visible y abreviado. |
| `handleLabel`, `handlePlaceholder`, `handlePattern`, `handleError` | Identificador de la cuenta: rótulo, ejemplo, validación y mensaje. |
| `regions` | Al menos una; un juego sin regiones usa `["Global"]`. |
| `tiers`, `divisions` | De menor a mayor. `divisions` vacío si ningún tier las tiene. |
| `scale.tiersWithDivisions` | Cuántos de los primeros tiers tienen divisiones (0 para una escala sin ellas o numérica). |
| `scale.pointsBand` | Puntos propios del juego en cada escalón. |
| `scale.distance` | `"scale"` (0 a 100) o `"points"` (100 por división, como los LP). |
| `pointsLabel` | Nombre de los puntos. |
| `offers` | Si tiene historial de rango y partidas; lo que no tenga no se muestra. |
| `simulation` | Duración y puntos por partida, y el texto de una partida simulada. |

No se admiten juegos sin rango: sin él no hay coincidencias.

## Con una fuente real

Además de la descripción:

1. Un cliente en `backend/src/services/` (el único que habla con esa API), con su clave en `.env`.
2. La fuente en `backend/src/domain/sources.ts`: qué bloques entrega y cuáles le llegan de un tercero.
3. La verificación de la cuenta en su controlador, como `steam.ts` o `riot.ts`.
4. Las condiciones de la fuente (sin historial, sin guardar partidas, sin reescalar, atribución), escritas en su spec y
   aplicadas en el servidor y en la interfaz. Ejemplo: specs 015, 019 y 023 para Leetify.

Una fuente que falla o no está configurada no afecta a los demás juegos.
