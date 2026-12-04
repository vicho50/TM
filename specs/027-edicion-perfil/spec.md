# Spec 027 — Edición del perfil
Estado: borrador (incompleto: falta confirmar el alcance)

Historial: borrador del 2026-12-03, a partir de la tarjeta «Perfil: Modificar perfil» del tablero TM. La tarjeta no tiene
descripción: el alcance de abajo es una propuesta.

## Contexto y objetivo

Hoy el usuario edita su nombre visible, biografía, zona horaria y color de avatar (spec 003, RF-7). La spec 003 deja
fuera cambiar el correo, el nombre de usuario y la contraseña.

Objetivo (propuesta): completar la edición de la cuenta con lo que hoy no se puede cambiar. El correo se trata en la spec
022.

## Usuarios

- Usuario registrado que quiere actualizar sus datos de acceso e identidad.

## Historias de usuario

- HU-1. Como usuario, quiero cambiar mi contraseña sin tener que usar la recuperación.
- HU-2. Como usuario, quiero cambiar mi nombre de usuario.

## Requisitos funcionales

### Contraseña (propuesta)

- RF-1: CUANDO un usuario con sesión envía su contraseña actual correcta y una nueva que cumple las reglas del registro
  (spec 002, RF-4), EL SISTEMA reemplaza la contraseña.
- RF-2: SI la contraseña actual es incorrecta, ENTONCES EL SISTEMA no cambia nada y lo indica.
- RF-3: CUANDO cambia la contraseña, EL SISTEMA deja sin efecto las demás sesiones de la cuenta y mantiene la actual.

### Nombre de usuario (propuesta)

- RF-4: CUANDO un usuario envía un nombre de usuario válido según el registro y libre, EL SISTEMA lo reemplaza.
- RF-5: SI el nombre ya está en uso, sin distinguir mayúsculas, ENTONCES EL SISTEMA no cambia nada e indica «ese nombre
  de usuario ya está en uso».
- RF-6: CUANDO cambia el nombre de usuario, EL SISTEMA conserva las cuentas de juego, la disponibilidad y las sesiones
  del usuario.

### Lo que no cambia

- RF-7: EL SISTEMA mantiene la edición de nombre visible, biografía, zona horaria y color de avatar con sus reglas
  actuales (spec 003).

## Requisitos no funcionales

- RNF-1: Toda escritura usa el usuario de la sesión (constitución, principio 5).
- RNF-2: Ninguna respuesta ni registro incluye contraseñas ni sus resguardos.
- RNF-3: Errores en español, indicando el campo.

## Casos límite

- Cambiar solo las mayúsculas del propio nombre de usuario: se permite.
- Contraseña nueva igual a la actual: [NECESITA ACLARACIÓN] ¿se rechaza?
- Dos usuarios piden a la vez el mismo nombre: solo uno lo obtiene.

## Fuera de alcance

- Cambiar el correo (spec 022).
- Visibilidad de estadísticas y amigos (spec 026).
- Subir una imagen de avatar (salvo que el alcance confirmado la incluya).

## Impacto en otras specs

- Spec 003: deja de excluir el cambio de contraseña y de nombre de usuario.

## Criterios de finalización

- [ ] Los requisitos confirmados están cubiertos por pruebas en verde.
- [ ] En el navegador: cambio de contraseña y de nombre de usuario desde la configuración.
- [ ] La edición que ya existía sigue igual.

## Dudas abiertas

- [NECESITA ACLARACIÓN] ¿Qué se quiere modificar del perfil? ¿Los datos de acceso (propuesta), datos nuevos (imagen de
  avatar, idiomas, juegos favoritos, enlaces) o el diseño de la vista?
- [NECESITA ACLARACIÓN] ¿Cada cuánto se puede cambiar el nombre de usuario? ¿Se libera el anterior de inmediato?
- [NECESITA ACLARACIÓN] ¿Cambiar la contraseña exige el segundo factor si está activo (spec 022)?
