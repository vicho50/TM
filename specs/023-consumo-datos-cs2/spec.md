# Spec 023 — Nueva forma de consumir los datos de CS2
Estado: aprobada (2026-12-12, con la autorización general del usuario). La opción elegida queda **por confirmar**

Historial: borrador del 2026-12-03, a partir de la tarjeta «Juegos: Modificar la forma de consumir los datos de CS2» del
tablero TM. La tarjeta no tiene descripción. Este borrador recoge lo que existe y lo que no debe romperse; el cambio en sí
queda como duda abierta y no se puede planificar hasta resolverla.

## Contexto y objetivo

Así se obtienen hoy los datos de una cuenta de CS2 verificada con Steam:

| Dato | De dónde sale | Cuándo se pide | Se guarda |
|---|---|---|---|
| Perfil y horas | Steam (spec 013) | Al verificar y al resincronizar | Sí |
| Rango Premier | Leetify (spec 015) | Al verificar y al resincronizar | Solo el valor vigente, sin historial (D27) |
| Partidas | Leetify (spec 019) | Cada vez que se ve la ficha | No (D1) |

Objetivo (opción A): consultar menos a Leetify. Hoy cada visita a una ficha le pide las partidas otra vez.

## Usuarios

- Dueño de una cuenta de CS2 verificada con Steam.
- Usuario que consulta la ficha de ese jugador (spec 008).

## Historias de usuario

- HU-1. Como usuario que consulta fichas, quiero que las partidas carguen sin esperar a Leetify cada vez.

## Requisitos funcionales

### El cambio

- RF-7: CUANDO se piden las partidas de una cuenta leídas con éxito hace menos de 15 minutos, EL SISTEMA responde con esa
  lectura sin consultar a Leetify.
- RF-8: EL SISTEMA conserva esas lecturas solo en memoria y como máximo 15 minutos; no las escribe en disco ni en la
  base de datos.
- RF-9: SI la lectura falla, ENTONCES EL SISTEMA no la guarda.
- RF-10: CUANDO el dueño verifica o resincroniza la cuenta, EL SISTEMA consulta a Leetify y descarta la lectura guardada.
- RF-11: EL SISTEMA conserva como máximo 500 lecturas; al llenarse, descarta la más antigua.

### Lo que debe seguir cumpliéndose

- RF-1: EL SISTEMA atribuye los datos de Leetify con su logo y el enlace al perfil del jugador (spec 015, D26).
- RF-2: EL SISTEMA muestra las métricas de Leetify tal como las entrega, sin recalcularlas ni mostrarlas en otra escala
  (spec 015, D29 y D31).
- RF-3: EL SISTEMA no guarda un historial de datos de Leetify (spec 015, D27) ni las partidas (spec 019, D1).
- RF-4: SI Leetify falla, ENTONCES EL SISTEMA completa lo que dependa de Steam y no borra el rango guardado (spec 015, D4
  y RF-18; spec 019, RNF-3).
- RF-5: EL SISTEMA no muestra como reales datos simulados ni atribuye a una fuente datos que no entregó (constitución,
  principio 5).
- RF-6: EL SISTEMA excluye de las coincidencias de CS2 a las cuentas verificadas sin rango Premier (spec 015, D1).

## Requisitos no funcionales

- RNF-1: Las pruebas simulan Steam y Leetify y pasan sin conexión ni claves.
- RNF-2: Las claves son secretas y no se versionan.

## Casos límite

- Leetify sin perfil para el jugador: sigue siendo «sin rango Premier», no «cuenta inexistente» (spec 015, D10).
- El servidor se reinicia: la caché queda vacía.
- Cuenta «solo amigos» (spec 026): el permiso se comprueba antes de leer la caché.

## Fuera de alcance

- LoL (spec 024) y el modelo general de juegos (spec 025).
- Obtener datos raspando páginas o con una cuenta automatizada de Steam (descartado en la spec 015).

## Criterios de finalización

- [ ] El cambio elegido tiene requisitos verificables.
- [ ] RF-1 a RF-6 siguen cubiertos por pruebas en verde.
- [ ] Las cuentas de LoL, R6 y las simuladas se ven como antes.

## Dudas resueltas (2026-12-12, opción recomendada; por confirmar)

- Se elige la opción A (menos consultas). Las pautas de Leetify (<https://leetify.com/blog/leetify-api-developer-guidelines/>)
  dicen: «You may temporarily cache API responses up to 8 hours to reduce repeated requests and stay within rate
  limits», y prohíben conservar historiales. La caché de 15 minutos en memoria cumple ambas cosas y no contradice
  spec 019 D1, que prohíbe guardar partidas.
- B, C y D quedan descartadas en esta spec.
- Lo único que puede notar el usuario es que una partida recién jugada tarde hasta 15 minutos en aparecer.
