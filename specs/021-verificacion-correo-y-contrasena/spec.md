# Spec 021 — Verificación de correo y recuperación de contraseña
Estado: aprobada (2026-12-12, usuario). RF-12 a RF-16, RNF-6 y RNF-7 se añadieron al planificar: **por confirmar**

Historial: borrador del 2026-12-03, a partir de las tarjetas «Login: Verificador de correo electrónico» y «Login:
Recuperación de contraseña» del tablero TM.

- 2026-12-12: el usuario aprueba la spec con las opciones recomendadas: una cuenta sin verificar puede hacer todo y ve un
  aviso; el envío es por SMTP configurable; plazos de 24 h, 30 min y 60 s; y se dan por buenas las propuestas del
  borrador.
- 2026-12-12: al planificar aparecieron casos sin definir (envío sin configurar, límite en la recuperación, fallo al
  reenviar). Se añaden RF-12 a RF-16, RNF-6 y RNF-7.

## Contexto y objetivo

Hoy alguien puede registrarse con un correo que no es suyo o que está mal escrito, y quien olvida su contraseña no tiene
forma de volver a entrar. La spec 002 dejó fuera de alcance la verificación de correo y la recuperación de contraseña.

Esta spec agrega las dos cosas. Ambas se apoyan en lo mismo: enviar a un correo un enlace de un solo uso que caduca.

## Usuarios

- Persona que se registra y debe demostrar que el correo es suyo.
- Usuario registrado antes de esta spec, con un correo sin verificar.
- Usuario que olvidó su contraseña.

## Historias de usuario

- HU-1. Como usuario, quiero verificar mi correo para poder recuperar mi cuenta si pierdo el acceso.
- HU-2. Como usuario, quiero pedir que me reenvíen la verificación si el correo no me llegó o el enlace caducó.
- HU-3. Como usuario que olvidó su contraseña, quiero fijar una nueva desde un enlace enviado a mi correo.

## Definiciones

- **Enlace de un solo uso**: enlace enviado por correo que sirve para una única operación, solo una vez y solo hasta que
  caduca.
- **Correo verificado**: correo cuyo dueño abrió un enlace de verificación vigente.

## Requisitos funcionales

### Verificación de correo

- RF-1: CUANDO alguien se registra, EL SISTEMA deja su correo como no verificado y le envía un enlace de verificación.
- RF-2: CUANDO se abre un enlace de verificación vigente, EL SISTEMA marca el correo como verificado.
- RF-3: SI el enlace de verificación caducó, ya se usó, fue reemplazado o no existe, ENTONCES EL SISTEMA no cambia nada y
  ofrece pedir uno nuevo.
- RF-4: MIENTRAS el correo del usuario no está verificado, EL SISTEMA le muestra un aviso con la acción de reenviar el
  enlace.
- RF-5: CUANDO el usuario pide reenviar la verificación, EL SISTEMA invalida los enlaces anteriores y envía uno nuevo.
- RF-6: SI se piden dos envíos para la misma cuenta con menos de 60 segundos entre ellos, ENTONCES EL SISTEMA
  rechaza el segundo e indica cuánto falta.

### Recuperación de contraseña

- RF-7: CUANDO alguien pide recuperar la contraseña indicando un correo, EL SISTEMA responde con el mismo texto exista o
  no una cuenta con ese correo.
- RF-8: CUANDO el correo indicado pertenece a una cuenta, EL SISTEMA le envía un enlace de recuperación.
- RF-9: CUANDO se envía desde un enlace de recuperación vigente una contraseña que cumple las reglas del registro (spec
  002, RF-4), EL SISTEMA la reemplaza y la guarda con el mismo resguardo que en el registro (spec 002, RF-2).
- RF-10: SI el enlace de recuperación caducó, ya se usó, fue reemplazado o no existe, ENTONCES EL SISTEMA no cambia la
  contraseña y ofrece pedir uno nuevo.
- RF-11: CUANDO la contraseña se reemplaza, EL SISTEMA deja sin efecto todas las sesiones abiertas de esa cuenta y envía
  al correo un aviso del cambio.

### Añadidos al planificar (por confirmar)

- RF-12: CUANDO se pide recuperar la contraseña de una cuenta a la que se envió un enlace de recuperación hace menos de 60
  segundos, EL SISTEMA responde igual que en RF-7 y no envía nada. (Rechazarlo, como en RF-6, revelaría que la cuenta
  existe.)
- RF-13: MIENTRAS la instancia no puede enviar correos, EL SISTEMA no muestra el aviso de RF-4 ni ofrece la
  recuperación, responde que no están disponibles a quien las pida y el resto funciona como antes.
- RF-14: MIENTRAS la instancia es de desarrollo y no tiene un servicio de envío configurado, EL SISTEMA escribe cada
  correo en el registro del servidor en lugar de enviarlo. Fuera del desarrollo nunca escribe enlaces en el registro.
- RF-15: SI un reenvío pedido por el usuario no se puede entregar al servicio de correo, ENTONCES EL SISTEMA lo informa y
  permite volver a intentarlo sin esperar.
- RF-16: SI un usuario con el correo ya verificado pide el reenvío, ENTONCES EL SISTEMA no envía nada y se lo indica.

## Requisitos no funcionales

- RNF-1: Un enlace de verificación caduca a las 24 horas y uno de recuperación a los 30 minutos.
- RNF-2: El sistema no guarda el contenido de los enlaces de forma que quien lea la base de datos pueda usarlos.
- RNF-3: Las pruebas simulan el envío de correo y pasan sin conexión ni credenciales.
- RNF-4: Las credenciales del envío de correo son secretas y no se versionan (constitución, principio 5).
- RNF-5: Los textos y los correos van en español.
- RNF-6 (por confirmar): El envío usa SMTP y se configura con variables de entorno. Justifica una dependencia nueva, el
  cliente de correo `nodemailer` (constitución, principio 1).
- RNF-7 (por confirmar): Las direcciones de los enlaces salen de la dirección configurada de la instancia, nunca de datos
  de la petición.

## Casos límite

- Correo con mayúsculas o espacios en la petición de recuperación: se compara normalizado (spec 002, RF-7).
- El servicio de correo falla durante el registro: la cuenta se crea igual y queda sin verificar.
- Se piden dos recuperaciones: solo sirve el enlace más reciente.
- Se elimina la cuenta con enlaces pendientes: los enlaces dejan de servir.
- Cuentas anteriores a esta spec: quedan sin verificar y pueden pedir la verificación.
- El registro ya revela si un correo tiene cuenta (spec 002, limitación aceptada): RF-7 protege la recuperación, no
  elimina esa limitación.

## Fuera de alcance

- MFA y recuperación de correo o de cuenta (spec 022).
- Cambiar la contraseña con la sesión iniciada (spec 027).
- Límite de intentos de inicio de sesión.
- Inicio de sesión con proveedores externos.

## Impacto en otras specs

- Spec 002: deja de excluir la verificación de correo y la recuperación de contraseña.
- Spec 002: tras recuperar la contraseña, la credencial lleva además la versión de las sesiones de la cuenta (RF-11).
- Spec 003: los datos propios del usuario incluyen si su correo está verificado; eliminar la cuenta borra sus enlaces.
- Spec 018: los escenarios de registro no deben depender de recibir un correo real.

## Criterios de finalización

- [ ] RF-1 a RF-16 cubiertos por pruebas en verde, sin conexión ni credenciales.
- [ ] En el navegador: registro, verificación, reenvío y recuperación de contraseña de punta a punta.
- [ ] La respuesta de recuperación es idéntica para un correo registrado y uno que no lo está.
- [ ] Tras recuperar la contraseña, una sesión abierta antes deja de servir.

## Dudas resueltas (2026-12-12)

- Una cuenta sin verificar puede hacer todo; solo ve el aviso de RF-4.
- Los correos se envían por SMTP configurable. Qué proveedor usará el servidor del curso y si permite la salida SMTP se
  comprueba al desplegar; no condiciona lo que se construye.
- Plazos confirmados: 24 h (verificación), 30 min (recuperación) y 60 s entre envíos.
