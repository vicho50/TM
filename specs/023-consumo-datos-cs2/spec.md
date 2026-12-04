# Spec 023 — Nueva forma de consumir los datos de CS2
Estado: borrador (incompleto: falta definir el cambio)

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

Objetivo: [NECESITA ACLARACIÓN] qué problema de esta forma de consumo se quiere resolver.

## Usuarios

- Dueño de una cuenta de CS2 verificada con Steam.
- Usuario que consulta la ficha de ese jugador (spec 008).

## Historias de usuario

- HU-1. [NECESITA ACLARACIÓN] Depende del objetivo.

## Requisitos funcionales

### El cambio

- [NECESITA ACLARACIÓN] Sin requisitos hasta elegir una de las opciones de «Dudas abiertas».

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
- Los demás casos dependen del cambio elegido.

## Fuera de alcance

- LoL (spec 024) y el modelo general de juegos (spec 025).
- Obtener datos raspando páginas o con una cuenta automatizada de Steam (descartado en la spec 015).

## Criterios de finalización

- [ ] El cambio elegido tiene requisitos verificables.
- [ ] RF-1 a RF-6 siguen cubiertos por pruebas en verde.
- [ ] Las cuentas de LoL, R6 y las simuladas se ven como antes.

## Dudas abiertas

- [NECESITA ACLARACIÓN] ¿Qué se quiere cambiar? Opciones posibles, sin ninguna elegida:
  - A. **Menos consultas**: hoy cada visita a una ficha consulta a Leetify. Guardar las respuestas, aunque sea poco
    tiempo, choca en principio con las pautas de Leetify (RF-3) y habría que revisarlas.
  - B. **Datos más frescos**: actualizar el rango sin que el dueño tenga que resincronizar.
  - C. **Otra fuente**: reemplazar o complementar Leetify. Exige nombrarla en la spec (constitución, principio 5).
  - D. **Más datos**: mostrar estadísticas que hoy no se usan.
- [NECESITA ACLARACIÓN] ¿El cambio altera algo que ve el usuario? Si no, la rama `refactor/` es correcta; si sí, conviene
  `feature/`.
