# Spec 022 — MFA y recuperación de acceso
Estado: aprobada (2026-12-12, con la autorización general del usuario). RF-14, RF-15 y las resoluciones de las dudas quedan **por confirmar**

Historial: borrador del 2026-12-03, a partir de las tarjetas «Login: MFA», «Login: Recuperación de correo» y «Login:
Recuperación de cuenta» del tablero TM. Las tarjetas no describen las dos recuperaciones: lo que dice esta spec sobre
ellas es una interpretación propuesta que debe confirmarse antes de aprobar.

## Contexto y objetivo

Hoy la única prueba de identidad es la contraseña. Quien la consigue entra, y quien pierde el acceso a su correo no tiene
cómo cambiarlo (la spec 003 deja fuera cambiar el correo).

Esta spec agrega un segundo factor opcional y define cómo recuperar el acceso cuando falla el método normal.

Depende de la spec 021 (envío de correo, correo verificado y enlaces de un solo uso).

## Usuarios

- Usuario que quiere proteger su cuenta con un segundo factor.
- Usuario que perdió el acceso a su correo.
- Usuario que perdió su segundo factor.

## Historias de usuario

- HU-1. Como usuario, quiero activar un segundo factor para que mi contraseña sola no baste para entrar.
- HU-2. Como usuario, quiero tener códigos de respaldo para entrar si pierdo el segundo factor.
- HU-3. Como usuario que perdió su correo, quiero cambiarlo por uno nuevo sin perder mi cuenta.

## Definiciones

- **Segundo factor**: código temporal que genera una aplicación de autenticación del usuario .
- **Código de respaldo**: código de un solo uso, entregado al activar el segundo factor, que lo sustituye.
- **Recuperación de correo** : reemplazar el correo de la cuenta cuando ya no se tiene acceso a él.
- **Recuperación de cuenta** : volver a entrar cuando se perdieron la contraseña y el acceso al correo.

## Requisitos funcionales

### Segundo factor

- RF-1: MIENTRAS el correo está verificado (spec 021), EL SISTEMA permite activar el segundo factor.
- RF-2: CUANDO el usuario activa el segundo factor, EL SISTEMA lo deja activo solo después de que ingrese un código
  válido generado por su aplicación, y le entrega 10 códigos de respaldo que se muestran una sola vez.
- RF-3: MIENTRAS el segundo factor está activo, CUANDO el usuario inicia sesión con contraseña correcta, EL SISTEMA no
  abre la sesión hasta recibir un código válido o un código de respaldo sin usar.
- RF-4: SI se ingresan 5 códigos erróneos seguidos, ENTONCES EL SISTEMA bloquea el segundo paso durante 15
  minutos.
- RF-5: CUANDO se usa un código de respaldo, EL SISTEMA lo invalida y avisa por correo.
- RF-6: CUANDO el usuario desactiva el segundo factor o regenera los códigos de respaldo, EL SISTEMA exige la contraseña
  y un código válido.
- RF-7: MIENTRAS el segundo factor está activo, CUANDO se recupera la contraseña (spec 021), EL SISTEMA lo mantiene
  activo y lo sigue pidiendo al iniciar sesión.

### Recuperación de correo (interpretación adoptada; por confirmar)

- RF-8: CUANDO un usuario con sesión pide cambiar su correo, EL SISTEMA exige la contraseña y, si tiene segundo factor,
  un código válido.
- RF-9: CUANDO se confirma el enlace enviado al correo nuevo, EL SISTEMA reemplaza el correo y avisa al anterior.
- RF-10: SI el correo nuevo ya pertenece a otra cuenta, ENTONCES EL SISTEMA no cambia nada.
- RF-11: MIENTRAS el correo nuevo no se confirma, EL SISTEMA sigue usando el anterior.

### Recuperación de cuenta (interpretación adoptada; por confirmar)

- RF-12: CUANDO un usuario sin acceso a su correo ni a su contraseña presenta un código de respaldo sin usar junto con su
  correo, EL SISTEMA le permite fijar un correo y una contraseña nuevos.
- RF-13: SI el usuario no tiene segundo factor ni códigos de respaldo, ENTONCES EL SISTEMA no ofrece recuperar la cuenta
  sin acceso al correo.

### Añadidos al planificar (por confirmar)

- RF-14: CUANDO el usuario pide activar el segundo factor, EL SISTEMA exige su contraseña.
- RF-15: CUANDO se activa el segundo factor, EL SISTEMA deja sin efecto las demás sesiones de la cuenta.

## Requisitos no funcionales

- RNF-1: Ni el secreto del segundo factor ni los códigos de respaldo aparecen en respuestas posteriores a su entrega ni
  en los registros.
- RNF-2: Quien lea la base de datos no puede usar los códigos de respaldo.
- RNF-3: Las respuestas de las recuperaciones no revelan si un correo está registrado.
- RNF-4: Las reglas de códigos, intentos y bloqueos tienen pruebas escritas antes que el código y pasan sin conexión.

## Casos límite

- Código correcto pero ya caducado: cuenta como erróneo.
- Se agotan los códigos de respaldo: el sistema lo avisa y permite regenerarlos con un código válido.
- El reloj del dispositivo del usuario tiene un desfase pequeño: se acepta una ventana de tolerancia que fijará la
  versión aprobada.
- Se activa el segundo factor con otra sesión abierta: las demás sesiones dejan de servir .

## Fuera de alcance

- Segundo factor por SMS o llaves físicas.
- Segundo factor obligatorio.
- Recuperación atendida a mano por el equipo.

## Impacto en otras specs

- Spec 002: el inicio de sesión puede tener un segundo paso.
- Spec 003: deja de excluir el cambio de correo.
- Spec 018: los escenarios de autenticación siguen válidos para cuentas sin segundo factor.

## Criterios de finalización

- [ ] RF-1 a RF-15 cubiertos por pruebas en verde.
- [ ] En el navegador: activar, entrar con código, entrar con respaldo, desactivar y cambiar el correo.
- [ ] Una cuenta sin segundo factor inicia sesión como antes.

## Dudas resueltas (2026-12-12, opción recomendada; por confirmar)

- «Recuperación de correo» es cambiar el correo de la cuenta (RF-8 a RF-11).
- «Recuperación de cuenta» es recuperar el acceso (RF-12), no restaurar una cuenta eliminada.
- RF-8 exige sesión iniciada: quien no tiene sesión ni correo usa RF-12.
- El segundo factor es un código de una aplicación de autenticación (TOTP), con ±30 s de tolerancia.
- Se mantiene como una sola spec.

## Dependencias nuevas

- `qrcode` 1.5.4 (interfaz): dibuja en el navegador el código QR de la activación, así el secreto no sale a ningún
  servicio. `@types/qrcode` solo en desarrollo.
