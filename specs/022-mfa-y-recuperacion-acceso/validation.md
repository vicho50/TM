# Validación 022 — MFA y recuperación de acceso
Fecha: 2026-12-12

| Criterio | Estado | Evidencia |
|---|---|---|
| RF-1 a RF-15 con pruebas en verde | Cumplido | `tests/controllers/mfa.test.ts`, `accessRecovery.test.ts`, `unit/totp`, `unit/mfaSecrets`; backend 3156 pruebas (3155 en verde y 1 omitida que ya lo estaba), frontend 245, extremo a extremo 7 de 7 |
| Navegador: activar, entrar con código y con respaldo, desactivar, cambiar correo, recuperar cuenta | Cumplido | Recorrido automatizado a 1280 px y 375 px, sin errores de consola |
| Una cuenta sin segundo factor entra como antes | Cumplido | Pruebas de inicio de sesión existentes sin cambios |

## Sin verificar
- Con una aplicación de autenticación real en un teléfono: los códigos se comprobaron contra los vectores del RFC 6238
  y un generador propio. Conviene escanear el QR una vez.
- Envío real de correo (ver validación 021).

## Riesgo conocido
El secreto TOTP se cifra con una clave derivada de `JWT_SECRET`. Si se cambia, los códigos de la aplicación dejan de
validar y los usuarios deben entrar con un código de respaldo y volver a activar.
