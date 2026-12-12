# Plan 021 — Verificación de correo y recuperación de contraseña

Estado: aprobado (2026-12-12, con la autorización general del usuario)

Spec: `specs/021-verificacion-correo-y-contrasena/spec.md` (aprobada el 2026-12-12). Este plan no contiene código: solo
firmas, decisiones y pruebas. El reloj llega siempre como parámetro.

## 0. Qué se encontró en el código y condiciona el plan

1. **La sesión es un JWT sin estado.** `withUser` solo comprueba que el usuario existe, así que RF-11 (dejar sin efecto
   las sesiones abiertas) necesita un dato nuevo en el usuario y en la credencial (D-1).
2. **No existe envío de correo** ni dependencia que lo haga.
3. **Las integraciones opcionales ya tienen un patrón** (Steam, Riot): se configuran por entorno y llegan a `createApp`
   como opción. El correo sigue el mismo (D-4).
4. **`PUBLIC_URL` ya existe** para Steam y sirve para construir los enlaces (RNF-7).
5. **`SteamAttempt` es el modelo de un enlace de un solo uso** (hash SHA-256, índice TTL, consumo atómico). Se sigue la
   misma forma.
6. **Las pruebas E2E corren en modo producción sin claves**, así que sin SMTP no ven nada nuevo (RF-13). Hay que
   asegurar que el lanzador no herede `SMTP_URL` de `backend/.env`.

## 1. Archivos

### 1.1 Backend (`backend/`)

| Archivo | Cambio | Responsabilidad | RF |
|---|---|---|---|
| `package.json` | modifica | `nodemailer` 10.6.6 exacta (trae sus tipos; Node ≥ 20). | RNF-6 |
| `.env.example` | modifica | `SMTP_URL` y `MAIL_FROM` comentadas y explicadas, sin valores reales. | RNF-4, RNF-6 |
| `src/domain/emailToken.ts` | **nuevo** | Propósitos, plazos, caducidad, espera entre envíos y forma del token. Puro. | RF-3, RF-6, RF-12, RNF-1 |
| `src/domain/mailMessages.ts` | **nuevo** | Asunto, texto y enlace de los tres correos. Puro. | RF-1, RF-8, RF-11, RNF-5, RNF-7 |
| `src/services/credentials.ts` | modifica | Se extrae `validatePassword`, que usan el registro y la recuperación. | RF-9 |
| `src/utils/config.ts` | modifica | `Config.mail`. | RF-13, RF-14, RNF-4, RNF-7 |
| `src/services/mailer.ts` | **nuevo** | `Mailer`, envío por SMTP y envío al registro. Única pieza que usa `nodemailer`. | RF-14, RNF-3 |
| `src/models/emailToken.ts` | **nuevo** | Un documento por usuario y propósito; hash del token; índice TTL. | RF-5, RNF-2 |
| `src/models/collections.ts` | modifica | `emailTokens: tmu_emailtokens`. | — |
| `src/services/emailTokens.ts` | **nuevo** | Emitir (con espera), consumir una sola vez, liberar y borrar. | RF-3, RF-5, RF-6, RF-10, RF-12 |
| `src/models/user.ts` | modifica | `emailVerifiedAt` y `sessionVersion`; `toOwnUserJson` añade `emailVerified`. | RF-2, RF-4, RF-11 |
| `src/services/sessionToken.ts` | modifica | Claim `sv`, solo cuando es mayor que 0. | RF-11 |
| `src/utils/middleware.ts` | modifica | `withUser` exige que la versión coincida. | RF-11 |
| `src/controllers/auth.ts` | modifica | El inicio de sesión firma la versión del usuario. | RF-11 |
| `src/controllers/users.ts` | modifica | El registro envía la verificación; la eliminación borra los enlaces (paso C7). | RF-1 |
| `src/controllers/email.ts` | **nuevo** | `/api/email`: disponibilidad, reenvío y confirmación. | RF-2 a RF-6, RF-13, RF-15, RF-16 |
| `src/controllers/password.ts` | **nuevo** | `/api/password`: pedir el enlace y restablecer. | RF-7 a RF-12 |
| `src/app.ts`, `src/index.ts`, `src/server.ts` | modifican | Opción `mailIntegration`, rutas, construcción del `Mailer` e índices. | RF-13 |
| `requests/recovery.rest` | **nuevo** | Recorrido manual. | — |
| `tests/controllers/mailHelpers.ts` | **nuevo** | `Mailer` falso que guarda los mensajes y puede fallar. | RNF-3 |

### 1.2 Frontend (`frontend/`)

| Archivo | Cambio | Responsabilidad | RF |
|---|---|---|---|
| `src/domain/types.ts` | modifica | `User.emailVerified`. | RF-4 |
| `src/domain/emailNotice.ts` (+ `.test.ts`) | **nuevo** | `showVerifyNotice` y `readLinkToken`. | RF-4, RF-13 |
| `src/services/apiContract.ts`, `http/httpApi.ts`, `mock/mockApi.ts`, `mock/seed.ts` | modifican | Operaciones `email` y `password`. En modo simulado: no disponible. | RF-13 |
| `src/features/recovery/pages/VerifyEmailPage.tsx` | **nuevo** | Confirma el enlace al abrirse (una sola vez, también con el doble montaje). | RF-2, RF-3 |
| `src/features/recovery/pages/ForgotPasswordPage.tsx` | **nuevo** | Pide el enlace. | RF-7 |
| `src/features/recovery/pages/ResetPasswordPage.tsx` | **nuevo** | Contraseña nueva y su repetición. | RF-9, RF-10 |
| `src/features/recovery/components/VerifyEmailNotice.tsx` | **nuevo** | Aviso con «Reenviar». | RF-4, RF-5, RF-6, RF-15, RF-16 |
| `src/features/auth/createAuthStore.ts` | modifica | `endSession(notice)`: cierra la sesión y lleva a login con un aviso. | RF-11 |
| `src/features/auth/pages/LoginPage.tsx` | modifica | Enlace «¿Olvidaste tu contraseña?», solo si está disponible. | RF-13 |
| `src/app/router.tsx`, `routes.ts`, `layouts/AppLayout.tsx` | modifican | Rutas `/verificar/correo`, `/recuperar`, `/restablecer` y el aviso. | RF-4 |
| `src/shared/utils/copy.ts` | modifica | Textos. | RNF-5 |

### 1.3 Otros

- `e2etests/lib/processEnv.ts` (+ prueba): deja vacías `SMTP_URL` y `MAIL_FROM` (spec 018).
- `README.md`: variables nuevas en ejecución local y despliegue.

## 2. Contratos

### 2.1 Funciones puras

- `tokenExpiry(purpose, now): Date` — 24 h (`verify`) o 30 min (`reset`). Caducado cuando `now >= expiresAt`.
- `secondsUntilResend(sentAt, now): number` — 0 si ya se puede; si no, segundos redondeados hacia arriba.
- `isTokenShape(value: unknown): value is string` — 43 caracteres base64url; lo demás se descarta sin consultar la base.
- `verificationMail({ publicUrl, token })`, `resetMail({ publicUrl, token })`, `passwordChangedMail()`.
- `validatePassword(body): Validation<string>` — mismos mensajes y orden que hoy en el registro.

### 2.2 Configuración

| Caso | `Config.mail` |
|---|---|
| `SMTP_URL` definida | `{ transport: "smtp", url, from, publicUrl }`. Exige `MAIL_FROM` y `PUBLIC_URL` (https en producción); la URL empieza por `smtp://` o `smtps://`. Si no, el servidor no arranca. |
| Sin `SMTP_URL`, `development` | `{ transport: "log", publicUrl }`; usa `PUBLIC_URL` si es válida y, si no, `http://localhost:5173` sin dar error (no cambia la spec 013). |
| Sin `SMTP_URL`, `test` o `production` | `null` (RF-13). |

Ningún mensaje de error ni registro incluye `SMTP_URL`, que lleva la contraseña.

### 2.3 Datos

- `User`: `emailVerifiedAt: Date | null` (por defecto `null`) y `sessionVersion: number` (por defecto 0). Las cuentas
  anteriores no tienen los campos: cuentan como sin verificar y versión 0, sin migración.
- `EmailToken`: `{ user, purpose: "verify" | "reset", tokenHash, sentAt, expiresAt }`, con índices únicos en
  `{ user, purpose }` y en `tokenHash`, y TTL en `expiresAt`.

### 2.4 Servicio de enlaces

- `issueToken(userId, purpose, now)` → `{ ok: true, token }` o `{ ok: false, retryAfterSeconds }`. Un solo `upsert`
  condicionado a `sentAt <= now - 60 s`; si ya hay uno reciente, el índice único rechaza la inserción y eso es la espera.
  Reemplazar el hash invalida el enlace anterior (RF-5).
- `consumeToken(token, purpose, now)` → `userId | null`. Borra al encontrar, así que de dos peticiones solo gana una.
- `releaseToken(userId, purpose, token)` (RF-15) y `deleteTokens(userId)`.

### 2.5 HTTP

| Método y ruta | Sesión | Respuestas |
|---|---|---|
| `GET /api/email` | no | 200 `{ available }` |
| `POST /api/email/verification` | sí | 200 `{ message }`; 400 «tu correo ya está verificado»; 429 «espera N segundos antes de pedir otro correo» con `Retry-After`; 503 «no se pudo enviar el correo, inténtalo de nuevo» |
| `POST /api/email/verification/confirm` `{ token }` | no | 200 `{ message }`; 400 «el enlace no es válido o ya caducó» |
| `POST /api/password/forgot` `{ email }` | no | 200 `{ message: "si hay una cuenta con ese correo, te enviamos un enlace" }`; 400 (falta o no es texto) |
| `POST /api/password/reset` `{ token, password }` | no | 200 `{ message }`; 400 (contraseña inválida, o enlace no válido) |

Sin `mailIntegration`, todas las que envían o consumen enlaces responden 503 «el envío de correos no está disponible».

### 2.6 Flujos

```
registro:        crear usuario → si hay correo: emitir enlace → enviar sin esperar → 201
                 (un fallo al emitir o enviar se registra y no cambia la respuesta)
forgot:          validar correo → buscar usuario → si existe: emitir (la espera se ignora, RF-12)
                 → enviar sin esperar → siempre el mismo 200
reset:           forma del token → validar contraseña (no gasta el enlace) → consumir
                 → guardar hash y subir sessionVersion en una escritura → avisar sin esperar → 200
reenvío:         verificado → 400; emitir (429) → enviar esperando → si falla, liberar y 503
confirmar:       consumir → marcar emailVerifiedAt
```

### 2.7 Interfaz

- El token viaja en el fragmento (`/restablecer#<token>`): no llega al servidor de la interfaz ni a sus registros.
- `/verificar/correo` y `/restablecer` van fuera de `ProtectedRoute` y de `PublicOnlyRoute`, porque sirven con o sin
  sesión. `/recuperar` va con `/login`.
- Tras restablecer con sesión abierta, `endSession('passwordChanged')`. Sin sesión, navega a login con ese aviso.
- Tras verificar con sesión abierta, se vuelve a pedir `me` y el aviso desaparece.

## 3. Decisiones

| # | Decisión | Alternativa descartada y por qué |
|---|---|---|
| D-1 | `sessionVersion` en el usuario; `withUser` la compara en la misma consulta `User.exists` (`sv` ausente vale 0 o campo ausente). | Comparar la fecha del cambio con `iat`: falla dentro del mismo segundo. Lista de credenciales revocadas: añade estado por credencial. |
| D-2 | `sv` solo se firma cuando es mayor que 0. | Firmarlo siempre: cambia el contenido de todas las credenciales (spec 002, RNF-3) y sus pruebas sin beneficio. |
| D-3 | SMTP con `nodemailer`. | Implementar SMTP a mano: TLS y autenticación son fáciles de hacer mal. API HTTP de un proveedor: ata el proyecto a uno. |
| D-4 | `mailIntegration` opcional en `createApp`, como Steam y Riot. | Un `Mailer` siempre presente: obligaría a configurar correo en las E2E y en producción. |
| D-5 | Colección propia de enlaces, un documento por usuario y propósito. | Campos en `User`: mezclan datos efímeros y no caducan solos. JWT como enlace: no es de un solo uso sin guardar estado. |
| D-6 | Los correos no incluyen el nombre ni el usuario de la cuenta. | Saludar por nombre: cualquiera podría registrarse con el correo de otro y poner un texto engañoso que saldría desde el servidor. |
| D-7 | Registro y recuperación envían sin esperar al servicio de correo; el reenvío sí espera. | Esperar siempre: la recuperación tardaría distinto según exista la cuenta y el registro dependería del servicio. |
| D-8 | Abrir el enlace de recuperación no comprueba nada hasta enviar el formulario. | Una ruta para validarlo antes: añade superficie para probar tokens. |

**Limitación que queda:** la recuperación hace una escritura más cuando la cuenta existe, así que un cronometraje fino
podría distinguirlo. No se iguala porque el registro ya revela qué correos existen (spec 002).

## 4. Pruebas

Tests primero en el backend (rojo → verde). Ninguna usa red ni credenciales (RNF-3).

- `unit/emailToken.test.ts`: plazos en el límite exacto; espera a 0, 59 y 60 s; forma del token.
- `unit/mailMessages.test.ts`: enlaces con `publicUrl` y el token en el fragmento; textos en español; sin datos del
  usuario.
- `unit/config.test.ts`: la tabla de §2.2 y que ningún error incluya `SMTP_URL`.
- `unit/envExample.test.ts`: `SMTP_URL` y `MAIL_FROM` comentadas y sin valores reales.
- `unit/mailer.test.ts`: con un transporte falso, remitente y destinatario; el envío al registro escribe el mensaje.
- `unit/sessionToken.test.ts`: con y sin `sv`; `sv` inválido → «token inválido».
- `unit/emailTokenModel.test.ts`, `unit/collections.test.ts`.
- `controllers/emailVerification.test.ts`: registro con y sin correo configurado y con envío que falla; confirmar una
  vez, caducado, reemplazado, inexistente; reenvío con 401, 400, 429, 503 y reintento inmediato; dos reenvíos
  simultáneos envían uno solo.
- `controllers/passwordRecovery.test.ts`: misma respuesta con y sin cuenta; silencio dentro de los 60 s; correo con
  mayúsculas; contraseña inválida no gasta el enlace; enlace de un solo uso, también con dos peticiones simultáneas;
  sesión anterior → 401 y la nueva funciona; aviso enviado; la base no guarda el token en claro.
- `controllers/userDeletionCascade.test.ts`: los enlaces se borran.
- Se actualizan las listas exactas de datos propios (`userModel`, `users`, `auth`) para incluir `emailVerified`.
- Frontend (Vitest): `emailNotice.test.ts` y `createAuthStore.test.ts` (`endSession`).
- E2E: sin escenarios nuevos; la suite actual debe seguir en verde.
- Navegador: registro, verificación, reenvío y recuperación en desarrollo, tomando los enlaces del registro del
  servidor.

## 5. Riesgos

- **El servidor del curso puede bloquear la salida SMTP.** Sin configurarlo, todo sigue igual (RF-13). Conviene probarlo
  antes del despliegue.
- **Falta elegir el proveedor y su remitente** para producción. Es una tarea de despliegue, fuera del código.

## 6. Trazabilidad

| Requisito | Dónde | Tarea |
|---|---|---|
| RF-1 | registro, `mailMessages` | T4 |
| RF-2, RF-3 | `email.ts`, `emailTokens.ts`, `VerifyEmailPage` | T3, T4, T8 |
| RF-4 | `emailVerified`, `VerifyEmailNotice` | T4, T8 |
| RF-5, RF-6 | `emailTokens.ts`, `email.ts` | T3, T4, T8 |
| RF-7, RF-8 | `password.ts`, `ForgotPasswordPage` | T6, T9 |
| RF-9, RF-10 | `validatePassword`, `password.ts`, `ResetPasswordPage` | T1, T6, T9 |
| RF-11 | `sessionVersion`, `withUser`, `endSession` | T5, T6, T9 |
| RF-12 | `password.ts` | T6 |
| RF-13 | `config.ts`, `createApp`, interfaz | T2, T4, T6, T8, T9 |
| RF-14 | `config.ts`, `mailer.ts` | T2 |
| RF-15, RF-16 | `email.ts`, aviso | T4, T8 |
| RNF-1 | `emailToken.ts` | T1 |
| RNF-2 | `emailTokens.ts` | T3 |
| RNF-3, RNF-4, RNF-6 | `mailer.ts`, `config.ts`, `.env.example` | T2 |
| RNF-5 | `mailMessages.ts`, `copy.ts` | T1, T8, T9 |
| RNF-7 | `mailMessages.ts`, `config.ts` | T1, T2 |
