# Spec 026 — Amigos y visibilidad de estadísticas
Estado: aprobada (2026-12-12, con la autorización general del usuario). Las dudas resueltas y RF-13 quedan **por confirmar**

Historial: borrador del 2026-12-03, a partir de las tarjetas «Nuevos sistemas: Sistema de amigos» y «Juegos: Lógica de
visibilidad de estadísticas» del tablero TM. La segunda fija dos niveles («Solo amigos» y «Cualquiera») y deja preguntas
abiertas, recogidas al final.

## Contexto y objetivo

Hoy cualquier usuario con sesión ve la ficha de otro con sus datos de juego (specs 008 y 012). No hay forma de limitarlo
ni existe una relación entre usuarios.

Objetivo: permitir que los jugadores se agreguen como amigos y que cada uno decida quién ve sus estadísticas.

## Usuarios

- Jugador que quiere mantener contacto con quienes jugó.
- Jugador que no quiere mostrar sus estadísticas a desconocidos.

## Historias de usuario

- HU-1. Como jugador, quiero enviar y responder solicitudes de amistad.
- HU-2. Como jugador, quiero ver y administrar mi lista de amigos.
- HU-3. Como jugador, quiero elegir si mis estadísticas las ve cualquiera o solo mis amigos.

## Definiciones

- **Amigos**: dos usuarios con una solicitud de uno aceptada por el otro. La relación es recíproca.
- **Estadísticas**: historial de rango, partidas, tasa de victorias y horas de juego de una cuenta. El rango
  vigente no se incluye, porque las coincidencias se basan en él.
- **Visibilidad**: «Cualquiera» (todo usuario con sesión) o «Solo amigos».

## Requisitos funcionales

### Amistad

- RF-1: CUANDO un usuario envía una solicitud a otro desde su ficha, EL SISTEMA la deja pendiente.
- RF-2: CUANDO el destinatario acepta una solicitud pendiente, EL SISTEMA los hace amigos.
- RF-3: CUANDO el destinatario rechaza o quien la envió cancela una solicitud pendiente, EL SISTEMA la elimina.
- RF-4: SI ya son amigos, ya hay una solicitud pendiente del mismo emisor o el destinatario es el propio usuario,
  ENTONCES EL SISTEMA no crea otra.
- RF-5: SI el destinatario ya había enviado una solicitud al emisor, ENTONCES EL SISTEMA los hace amigos.
- RF-6: CUANDO un usuario elimina a un amigo, EL SISTEMA deshace la relación para ambos.
- RF-7: EL SISTEMA muestra a cada usuario sus amigos y sus solicitudes recibidas y enviadas, y solo a él.

### Visibilidad

- RF-8: EL SISTEMA permite a cada usuario elegir, por cada cuenta de juego, «Cualquiera» o «Solo amigos».
- RF-9: EL SISTEMA deja en «Cualquiera» las cuentas existentes y las nuevas hasta que el usuario lo cambie.
- RF-10: MIENTRAS una cuenta está en «Solo amigos», EL SISTEMA no entrega sus estadísticas a quien no es amigo ni el
  dueño, y muestra en su lugar que están restringidas.
- RF-11: CUANDO cambia la visibilidad o la relación de amistad, EL SISTEMA aplica el cambio desde la siguiente consulta.
- RF-12: MIENTRAS las estadísticas están restringidas para quien consulta, EL SISTEMA no las pide a la fuente externa
  para esa consulta.

### Añadido al planificar (por confirmar)

- RF-13: EL SISTEMA no guarda ni muestra partidas personalizadas de League of Legends.

## Requisitos no funcionales

- RNF-1: La restricción se aplica en el servidor: ninguna respuesta incluye estadísticas restringidas.
- RNF-2: Toda acción usa el usuario de la sesión (constitución, principio 5).
- RNF-3: Ninguna respuesta incluye el correo de otro usuario.
- RNF-4: Las acciones de amistad y el ajuste de visibilidad son operables con teclado.

## Casos límite

- Dos usuarios se envían solicitud a la vez: quedan como amigos una sola vez.
- Se elimina una cuenta de usuario: desaparecen sus amistades y solicitudes.
- Se acepta una solicitud ya cancelada: no se crea la amistad.
- Se deja de ser amigo con la ficha abierta: la siguiente consulta ya no entrega las estadísticas.
- Sesión de juego compartida entre no amigos: no cambia la visibilidad.

## Fuera de alcance

- Bloquear usuarios.
- Mensajería entre usuarios.
- Notificaciones por correo.
- Más niveles de visibilidad.
- Priorizar amigos en las coincidencias.

## Impacto en otras specs

- Spec 008: la ficha de otro puede mostrar estadísticas restringidas.
- Specs 012, 019 y 020: los bloques de datos quedan sujetos a la visibilidad.
- Spec 003: eliminar la cuenta incluye amistades y solicitudes.

## Criterios de finalización

- [ ] RF-1 a RF-12 cubiertos por pruebas en verde.
- [ ] En el navegador, con tres usuarios: solicitud, aceptación y lo que ve un amigo y un desconocido.
- [ ] Ninguna respuesta del servidor a un no amigo contiene estadísticas restringidas.

## Dudas resueltas (2026-12-12, opción recomendada; por confirmar)

- La visibilidad se elige con un control en la vista de la cuenta (Configuración). No se pregunta al vincular.
- No se exige una verificación previa para mostrar estadísticas.
- El rango vigente y la aparición en coincidencias no cambian con «Solo amigos».
- La visibilidad es por cuenta de juego (RF-8).
- La spec no se divide: las tareas se agrupan en amistad y visibilidad.

## Políticas de Riot (revisadas el 2026-12-12)

Fuentes: <https://developer.riotgames.com/docs/lol> y <https://developer.riotgames.com/policies/general>.

- No exigen consentimiento ni RSO para mostrar a otros el rango o el historial, salvo las partidas personalizadas:
  «Products may not publicly display a player's match history from the custom match queue unless the player opts in».
  Los datos personalizados solo pueden mostrarse al propio jugador mediante RSO, que la aplicación no usa. De ahí RF-13.
- No piden que el jugador pueda ocultar sus datos; la visibilidad es una decisión del producto.
- Entre los usos aprobados no figura ver el perfil de otro jugador. Conviene consultarlo con Riot antes de publicar.
- La política general pide mostrar que el producto no está avalado por Riot Games. No está en `main`.
