# Validación 021 — Verificación de correo y recuperación de contraseña
Fecha: 2026-12-12

## Criterios de finalización

| Criterio | Estado | Evidencia |
|---|---|---|
| RF-1 a RF-16 con pruebas en verde, sin conexión ni credenciales | Cumplido | `npm test` de backend y frontend (backend: 3120 pruebas, con 45 fallos iniciales en `userProfile` y `userRead` por listas de campos desactualizadas, corregidas y vueltas a correr en verde; frontend: 243; extremo a extremo: 7 de 7) |
| Recorrido en navegador | Cumplido | Registro, reenvío, verificación, recuperación y cambio de contraseña a 375 px, con el correo escrito en el registro del servidor |
| Respuesta de recuperación idéntica exista o no la cuenta | Cumplido | `tests/controllers/passwordRecovery.test.ts` |
| La sesión anterior deja de servir tras recuperar | Cumplido | Misma prueba y recorrido en navegador |

## Sin verificar
- Envío real por SMTP: no hay servidor de correo configurado. Hay que elegir proveedor y remitente, y comprobar que
  el servidor del curso permite la salida SMTP.

## Por confirmar
- RF-12 a RF-16, RNF-6 y RNF-7, añadidos al planificar.

## Pruebas anteriores modificadas
Se añadió `emailVerified` a las listas de campos propios (`auth`, `users`, `userProfile`, `userRead`, `userModel`),
`mail` a las configuraciones esperadas (`config`) y `EmailToken` a `collections`. Ningún comportamiento anterior cambió.

## Observado, fuera de alcance
`npm audit` del backend ya informaba avisos altos o críticos antes de esta spec (mongoose, mongodb, cross-spawn,
body-parser). `nodemailer` no aparece en ellos.
