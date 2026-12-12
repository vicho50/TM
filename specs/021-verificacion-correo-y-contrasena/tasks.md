# Tareas 021 — Verificación de correo y recuperación de contraseña

Estado: implementadas (2026-12-12); pendiente de la revisión del usuario

10 tareas. Reglas para todas:

- Una tarea cada vez, en este orden, siguiendo `plan.md`. Al terminar una, se marca y se para.
- En el backend, primero las pruebas: rojo por la razón correcta y después verde. Las dos salidas van a
  `validation.md` (lo crea T1).
- «Verde en el backend»: `npm test`, `npm run typecheck` y `npm run lint` en `backend/`. «Verde en el frontend»:
  `npm test`, `typecheck`, `lint` y `build` en `frontend/`. Sin `.only`, `any` ni `@ts-ignore`.
- Las pruebas usan un envío de correo falso: sin red ni credenciales.

## Bloque A — Backend

- [x] **T1. Reglas puras.** RF-3, RF-6, RF-9, RF-12, RNF-1, RNF-5, RNF-7
  - `domain/emailToken.ts`, `domain/mailMessages.ts` y `validatePassword` en `services/credentials.ts`.
  - Hecho cuando: las pruebas nuevas están en verde, las del registro siguen en verde sin cambiar sus expectativas y
    `domainIsolation` pasa.

- [x] **T2. Configuración y envío.** RF-13, RF-14, RNF-3, RNF-4, RNF-6, RNF-7
  - `Config.mail`, `services/mailer.ts`, `nodemailer@10.6.6` con `--save-exact`, `.env.example`,
    `tests/controllers/mailHelpers.ts` y el vaciado de `SMTP_URL` y `MAIL_FROM` en `e2etests/lib/processEnv.ts`.
  - Hecho cuando: las pruebas de configuración, plantilla, envío y lanzador E2E están en verde y `npm audit` no muestra
    vulnerabilidades altas o críticas.

- [x] **T3. Enlaces de un solo uso.** RF-3, RF-5, RF-6, RF-10, RF-12, RNF-2
  - `models/emailToken.ts`, colección `tmu_emailtokens`, `services/emailTokens.ts` e índices en `prepareDatabase`.
  - Hecho cuando: hay pruebas de emisión, espera, reemplazo, caducidad, consumo simultáneo y de que la base no guarda
    el token, todas en verde.

- [x] **T4. Verificación de correo.** RF-1 a RF-6, RF-13, RF-15, RF-16
  - `emailVerifiedAt`, `emailVerified` en los datos propios, envío en el registro, `controllers/email.ts`, `createApp` e
    `index.ts`.
  - Hecho cuando: `controllers/emailVerification.test.ts` está en verde y las listas exactas de datos propios están al
    día.

- [x] **T5. Versión de las sesiones.** RF-11
  - `sessionVersion`, claim `sv`, `withUser` e inicio de sesión.
  - Hecho cuando: una credencial anterior a subir la versión responde 401 y una nueva funciona; las pruebas de la spec
    002 siguen en verde sin cambiar sus expectativas sobre la credencial.

- [x] **T6. Recuperación de contraseña.** RF-7 a RF-13
  - `controllers/password.ts`, borrado de enlaces al eliminar la cuenta y `requests/recovery.rest`.
  - Hecho cuando: `controllers/passwordRecovery.test.ts` y la cascada de eliminación están en verde.

**Punto de control:** backend completo. Se para y se pide revisión antes de seguir.

## Bloque B — Interfaz

- [x] **T7. Contrato y acceso a datos.** RF-4, RF-13
  - `User.emailVerified`, operaciones `email` y `password` en el contrato, cliente HTTP y modo simulado, y
    `domain/emailNotice.ts` con sus pruebas escritas antes.
  - Hecho cuando: verde en el frontend.

- [x] **T8. Aviso y página de verificación.** RF-2 a RF-6, RF-13, RF-15, RF-16, RNF-5
  - `VerifyEmailNotice`, `VerifyEmailPage`, ruta y textos.
  - Hecho cuando: verde en el frontend y en el navegador se registra, se reenvía y se verifica; el aviso desaparece.

- [x] **T9. Recuperar y restablecer.** RF-7 a RF-11, RF-13, RNF-5
  - `ForgotPasswordPage`, `ResetPasswordPage`, enlace en login y `endSession` con su prueba escrita antes.
  - Hecho cuando: verde en el frontend y en el navegador se restablece la contraseña, con y sin sesión abierta; la
    sesión anterior deja de servir.

- [x] **T10. Cierre.** Criterios de finalización
  - Suite E2E, `README.md`, recorrido completo en el navegador (375 px y 1280 px, ambos temas) y `validation.md`.
  - Hecho cuando: E2E en verde y cada criterio de la spec tiene su evidencia anotada.
