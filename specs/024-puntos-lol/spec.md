# Spec 024 — Puntos de LoL con el sistema propio del juego
Estado: aprobada (2026-12-12, con la autorización general del usuario). Las dudas resueltas quedan **por confirmar**

Historial: borrador del 2026-12-03, a partir de la tarjeta «Juegos: Cambiar sistema de puntos de LoL al sistema propio de
LoL» del tablero TM («Cambiar el sistema actual de puntos del LoL por el sistema que utiliza el propio LoL»). La lectura
de «sistema actual de puntos» como la escala 0–100 de la plataforma es una interpretación que debe confirmarse.

## Contexto y objetivo

Una cuenta de LoL verificada tiene el tier, la división y los LP que entrega Riot (spec 014). Además, la plataforma
convierte ese rango a una escala propia de 0 a 100 y la usa en pantalla: la posición en la escala, «▲ +n pts desde la
primera lectura», la distancia «Δ n pts» con otro jugador y el filtro de diferencia máxima.

Un jugador de LoL no piensa en esos puntos, sino en tiers, divisiones y LP. Objetivo: que en LoL todo lo que se muestra
sobre el rango use el lenguaje del propio juego.

## Usuarios

- Jugador de LoL que mira su ficha o la de otro.
- Jugador de LoL que busca coincidencias.

## Historias de usuario

- HU-1. Como jugador de LoL, quiero ver mi progreso en divisiones y LP para entenderlo sin traducir puntos.
- HU-2. Como jugador que busca compañeros, quiero ver y filtrar la diferencia de rango en divisiones.

## Definiciones

- **Escala de LoL**: de Iron IV a Diamond I, cada división vale 100 LP; sobre Diamond, Master, Grandmaster y
  Challenger comparten un solo tramo en el que los LP no tienen tope.
- **Posición en LP**: la suma de los LP de todas las divisiones por debajo de la del jugador más sus LP actuales.
- **Diferencia en LoL**: la distancia entre las posiciones en LP de dos jugadores.

## Requisitos funcionales

- RF-1: EL SISTEMA muestra el rango de una cuenta de LoL como tier, división (si la tiene) y LP.
- RF-2: EL SISTEMA expresa la diferencia desde la primera lectura de una cuenta de LoL en LP según la posición en LP.
- RF-3: EL SISTEMA expresa la diferencia de rango entre dos jugadores de LoL en divisiones y LP.
- RF-4: MIENTRAS el juego elegido en Coincidencias es LoL, EL SISTEMA ofrece el filtro de diferencia máxima en
  divisiones.
- RF-5: EL SISTEMA no muestra en ninguna vista de LoL la escala 0–100 ni cifras en «pts».
- RF-6: EL SISTEMA ordena y filtra las coincidencias de LoL usando la diferencia en LoL.
- RF-7: SI la cuenta está sin clasificar o con el rango pendiente, ENTONCES EL SISTEMA la sigue excluyendo de las
  coincidencias de LoL (spec 014, RF-13 y RF-44).
- RF-8: EL SISTEMA aplica RF-1 a RF-6 también a las cuentas de LoL con datos simulados, que siguen etiquetadas.
- RF-9: EL SISTEMA mantiene sin cambios lo que muestra y calcula para CS2 y R6.

## Requisitos no funcionales

- RNF-1: Las conversiones y comparaciones son funciones puras con pruebas escritas antes que el código.
- RNF-2: No se hacen consultas adicionales a Riot.
- RNF-3: El resultado de las coincidencias es el mismo en el servidor y en el modo simulado.

## Casos límite

- Jugadores en divisiones contiguas: Gold I con 90 LP y Platinum IV con 10 LP difieren en 20 LP.
- Jugador en Master o superior contra uno en Diamond I: la diferencia suma los LP del tramo superior.
- Dos jugadores en el tramo superior: la diferencia son sus LP, aunque tengan tiers distintos.
- Cambio de división entre lecturas: la diferencia desde la primera lectura se calcula sobre la posición en LP.
- La variación de LP por partida (spec 014, RF-30; spec 020, RF-14) no cambia.

## Fuera de alcance

- El MMR oculto de Riot, que no se obtiene.
- Rango de Flex u otras colas.
- Cambiar las escalas de CS2 y R6.

## Impacto en otras specs

- Specs 004 y 005: en LoL, el rango normalizado deja de mostrarse y de decidir distancia y orden.
- Specs 007 y 008: cambian los textos de progreso y de distancia en LoL.
- Spec 014: sin cambios en la obtención de datos.

## Criterios de finalización

- [ ] RF-1 a RF-9 cubiertos por pruebas en verde, sin conexión ni clave.
- [ ] En el navegador: ficha, coincidencias y filtro de LoL sin ninguna cifra en «pts».
- [ ] CS2 y R6 se ven y ordenan igual que antes.

## Dudas resueltas (2026-12-12, opción recomendada; por confirmar)

- «Sistema actual de puntos» se entiende como la escala 0 a 100 de la plataforma.
- El puntaje de afinidad se mantiene de 0 a 100; en LoL su parte de rango es máx(0, 100 − 2·d/15), con d en LP: llega a 0
  a los 750 LP, como antes llegaba a 0 con 25 puntos.
- El filtro va en divisiones enteras: de 1 a 30, con 7 por defecto.
- La escala visual de la ficha se conserva, marcada por tiers, sin cifras de 0 a 100.
- Entre dos jugadores de Master o superior la diferencia se muestra solo en LP.
