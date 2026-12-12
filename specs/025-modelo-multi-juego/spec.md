# Spec 025 — Modelo para adoptar cualquier juego
Estado: aprobada (2026-12-12, con la autorización general del usuario). Las dudas resueltas quedan **por confirmar**

Historial: borrador del 2026-12-03, a partir de la tarjeta «Juegos: Modelaje para adopción de cualquier juego» del
tablero TM («Planear, identificar e implementar modelaje para la adopción de cualquier juego. Estructura en corto: juego
-> api -> estadísticas -> frontend»).

## Contexto y objetivo

La plataforma admite LoL, R6 y CS2. Cada uno difiere en cómo se identifica la cuenta, cómo es su rango, de dónde salen
sus datos y cómo se verifica. Sumar otro juego hoy exige tocar muchas partes de la plataforma.

Objetivo: describir un juego de una forma común (juego → fuente → estadísticas → pantalla) para que sumar uno nuevo
consista en describirlo y, si tiene datos reales, conectar su fuente.

Conviene abordarla después de las specs 023 y 024, que cambian dos de los casos reales que el modelo debe cubrir.

## Usuarios

- Integrante del equipo que incorpora un juego.
- Jugador, que no debe notar cambios en los tres juegos actuales.

## Historias de usuario

- HU-1. Como integrante del equipo, quiero agregar un juego describiéndolo en un solo lugar.
- HU-2. Como jugador, quiero que un juego nuevo funcione en cuentas, perfil, coincidencias y agenda como los demás.

## Definiciones

- **Descripción de juego**: nombre; identificador de cuenta y su validación; regiones; escala de rango y nombre de sus
  puntos; bloques de datos que ofrece; fuente y atribución de cada bloque; forma de verificar la cuenta, si la hay.
- **Bloque de datos**: rango, historial de rango, partidas o perfil.
- **Fuente**: quien entrega un bloque. Puede ser la oficial del juego, un tercero nombrado en una spec, datos simulados o
  ninguna.

## Requisitos funcionales

- RF-1: EL SISTEMA obtiene de la descripción de cada juego lo que muestra en selectores, pestañas, filtros y agenda.
- RF-2: CUANDO se agrega un juego con una descripción válida, EL SISTEMA permite vincular cuentas, ver el perfil, buscar
  coincidencias y crear sesiones de ese juego sin cambios propios de ese juego en esas funciones.
- RF-3: SI una descripción de juego está incompleta o es incoherente, ENTONCES EL SISTEMA lo detecta antes de ponerse en
  servicio y dice qué falta.
- RF-4: EL SISTEMA admite escalas con tiers con divisiones, sin divisiones o numéricas.
- RF-5: MIENTRAS un bloque de datos no tiene fuente real, EL SISTEMA lo muestra como simulado y etiquetado.
- RF-6: SI un juego no ofrece un bloque de datos, ENTONCES EL SISTEMA no muestra esa sección.
- RF-7: EL SISTEMA permite que la fuente de un juego imponga condiciones a lo que se guarda y se muestra (sin historial,
  sin guardar partidas, sin reescalar, atribución obligatoria), como hoy las de Leetify (specs 015 y 019).
- RF-8: SI la fuente de un juego falla o no está configurada, ENTONCES EL SISTEMA sigue funcionando para los demás
  juegos.
- RF-9: EL SISTEMA mantiene para LoL, R6 y CS2 el mismo comportamiento visible y las mismas respuestas que antes de esta
  spec.

## Requisitos no funcionales

- RNF-1: No se pierden ni se alteran datos de cuentas, sesiones ni disponibilidad existentes.
- RNF-2: El modo simulado de la interfaz admite los mismos juegos que el servidor.
- RNF-3: Existe una guía en español para incorporar un juego, comprobada siguiéndola con un juego de prueba.

## Casos límite

- Juego sin rango competitivo: no se admite; sin rango no hay cruce de nivel.
- Juego sin regiones: declara una sola, «Global».
- Juego que se retira del catálogo y tiene cuentas y sesiones guardadas: fuera de esta versión.
- Cuentas guardadas de los tres juegos actuales: deben leerse sin intervención manual.

## Fuera de alcance

- Incorporar un juego real nuevo.
- Que los usuarios agreguen juegos desde la interfaz.
- Cambiar la fuente o los puntos de CS2 o de LoL (specs 023 y 024).

## Impacto en otras specs

- Specs 004, 005 y 006: las reglas por juego pasan a depender de la descripción, sin cambiar su resultado.

## Criterios de finalización

- [ ] Un juego de prueba agregado solo con su descripción funciona en cuentas, perfil, coincidencias y agenda.
- [ ] Todas las pruebas anteriores de los tres juegos siguen en verde sin cambiar sus resultados esperados.
- [ ] La guía de RNF-3 existe y fue seguida.

## Dudas resueltas (2026-12-12, opción recomendada; por confirmar)

- No hay un siguiente juego elegido: el modelo se diseña para los casos que ya muestran LoL, R6 y CS2, sin anticipar más.
- Se diseña el modelo **y** se migran los tres juegos actuales, en una sola entrega.
