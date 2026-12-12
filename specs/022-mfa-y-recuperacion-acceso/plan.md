# Plan 022 — MFA y recuperación de acceso
Estado: aprobado (2026-12-12, con la autorización general del usuario)

Spec: `specs/022-mfa-y-recuperacion-acceso/spec.md`. Depende de la 021.

## Archivos

| Archivo | Responsabilidad | RF |
|---|---|---|
| `backend/src/domain/totp.ts` | Base32, código TOTP (RFC 6238, SHA-1, 6 dígitos, 30 s), verificación con ±1 paso y sin reutilización. Puro salvo `node:crypto`. | RF-2, RF-3 |
| `backend/src/domain/mfaRules.ts` | Bloqueo (5 fallos, 15 min), normalización de códigos, mensajes. | RF-4 |
| `backend/src/services/mfaSecrets.ts` | Cifrado AES-256-GCM del secreto (clave derivada de `JWT_SECRET` con HKDF); códigos de respaldo y sus hashes. | RNF-1, RNF-2 |
| `backend/src/services/mfa.ts` | Comprobar un código (TOTP o respaldo) con bloqueo y consumo atómicos. | RF-3 a RF-6 |
| `backend/src/services/sessionIssue.ts` | Emitir cookie y comprobante (lo usan inicio de sesión, segundo paso y cambios que anulan las demás sesiones). | RF-3 |
| `backend/src/services/sessionToken.ts` | Credencial del segundo paso (5 min, sin comprobante: no sirve como sesión). | RF-3 |
| `backend/src/controllers/mfa.ts` | `/api/mfa`: estado, preparar, activar, desactivar, regenerar códigos. | RF-1, RF-2, RF-6 |
| `backend/src/controllers/auth.ts` | `login` responde `{ mfaRequired, challenge }`; `POST /auth/mfa`; `POST /auth/recover`. | RF-3, RF-12, RF-13 |
| `backend/src/controllers/email.ts` | `POST /email/change` y `/email/change/confirm`. | RF-8 a RF-11 |
| `backend/src/models/user.ts`, `emailToken.ts` | Campo `mfa`; propósito `change` con el correo nuevo. | RF-2, RF-9 |
| `frontend/src/features/security/` | Sección «Seguridad» en Configuración y página `/recuperar-cuenta`. | RF-1 a RF-13 |
| `frontend/src/features/auth/` | Segundo paso del inicio de sesión. | RF-3 |

Dependencia nueva: `qrcode` (frontend) para dibujar el código en el navegador; el secreto no sale a ningún tercero.

## Decisiones

| # | Decisión | Alternativa descartada |
|---|---|---|
| D-1 | TOTP propio con `node:crypto` y vectores del RFC en las pruebas. | Una librería de TOTP: son 20 líneas estándar. |
| D-2 | Secreto cifrado con clave derivada de `JWT_SECRET`. | Variable nueva obligatoria: complica el despliegue. Si se cambia `JWT_SECRET`, el TOTP deja de validar y quedan los códigos de respaldo (van con hash, no dependen de él). |
| D-3 | Códigos de respaldo de 80 bits, guardados como SHA-256. | bcrypt: no hace falta con códigos al azar y haría lenta la comprobación. |
| D-4 | El segundo paso es una credencial aparte de 5 min con la versión de las sesiones. | Guardar el intento en la base. |
| D-5 | La recuperación sin correo usa su propio contador de fallos. | Compartirlo: un extraño podría bloquear el inicio de sesión de otro. |
| D-6 | La recuperación sin correo mantiene el segundo factor activo. | Desactivarlo: un solo código dejaría la cuenta sin protección. |

## Pruebas

`unit/totp` (vectores RFC 6238), `unit/mfaRules`, `unit/mfaSecrets`, `controllers/mfa` (activar, entrar, bloqueo, reutilización,
respaldo de un solo uso, simultáneos), `controllers/emailChange` y `controllers/accountRecovery`. Recorrido en navegador.
