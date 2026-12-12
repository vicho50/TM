// Correos de la spec 021 (RF-1, RF-8, RF-11, RNF-5, RNF-7). Funciones puras.
// - El token va en el fragmento (`#`) de la dirección: el navegador no lo envía al servidor, así que
//   no queda en sus registros.
// - Ningún correo incluye el nombre ni el usuario de la cuenta: cualquiera puede registrarse con el
//   correo de otra persona y ese texto saldría desde nuestro servidor.

export interface MailContent {
  subject: string;
  text: string;
}

export interface LinkMailInput {
  /** Origen configurado de la instancia, sin barra final (RNF-7). */
  publicUrl: string;
  token: string;
}

export const MAIL_PATHS = { verify: "/verificar/correo", reset: "/restablecer", change: "/correo/confirmar" } as const;

export function verificationMail({ publicUrl, token }: LinkMailInput): MailContent {
  return {
    subject: "TeamMatchUp: confirma tu correo",
    text: [
      "Para confirmar que este correo es tuyo, abre este enlace:",
      "",
      `${publicUrl}${MAIL_PATHS.verify}#${token}`,
      "",
      "El enlace dura 24 horas y sirve una sola vez.",
      "Si no creaste una cuenta en TeamMatchUp, ignora este mensaje.",
    ].join("\n"),
  };
}

export function resetMail({ publicUrl, token }: LinkMailInput): MailContent {
  return {
    subject: "TeamMatchUp: restablece tu contraseña",
    text: [
      "Para elegir una contraseña nueva, abre este enlace:",
      "",
      `${publicUrl}${MAIL_PATHS.reset}#${token}`,
      "",
      "El enlace dura 30 minutos y sirve una sola vez.",
      "Si no pediste cambiar tu contraseña, ignora este mensaje: sigue siendo la misma.",
    ].join("\n"),
  };
}

export function passwordChangedMail(): MailContent {
  return {
    subject: "TeamMatchUp: tu contraseña cambió",
    text: [
      "La contraseña de tu cuenta de TeamMatchUp acaba de cambiar y las sesiones anteriores se cerraron.",
      "",
      "Si no fuiste tú, usa «¿Olvidaste tu contraseña?» en la pantalla de acceso para recuperarla.",
    ].join("\n"),
  };
}

// Spec 022 (RF-5, RF-9, RF-12). Tampoco llevan el nombre de la cuenta ni otra dirección de correo.

export function emailChangeMail({ publicUrl, token }: LinkMailInput): MailContent {
  return {
    subject: "TeamMatchUp: confirma tu correo nuevo",
    text: [
      "Para usar este correo en tu cuenta de TeamMatchUp, abre este enlace:",
      "",
      `${publicUrl}${MAIL_PATHS.change}#${token}`,
      "",
      "El enlace dura 30 minutos y sirve una sola vez.",
      "Si no lo pediste, ignora este mensaje.",
    ].join("\n"),
  };
}

export function emailChangedMail(): MailContent {
  return {
    subject: "TeamMatchUp: el correo de tu cuenta cambió",
    text: [
      "Tu cuenta de TeamMatchUp dejó de usar este correo: se confirmó uno nuevo.",
      "",
      "Si no fuiste tú y tienes códigos de respaldo, usa «Recuperar mi cuenta» en la pantalla de acceso.",
    ].join("\n"),
  };
}

export function backupCodeUsedMail(codesLeft: number): MailContent {
  return {
    subject: "TeamMatchUp: se usó un código de respaldo",
    text: [
      "Se usó uno de los códigos de respaldo de tu cuenta de TeamMatchUp.",
      `Te quedan ${codesLeft}.`,
      "",
      "Si no fuiste tú, cambia tu contraseña y genera códigos nuevos.",
    ].join("\n"),
  };
}

export function accountRecoveredMail(codesLeft: number): MailContent {
  return {
    subject: "TeamMatchUp: se recuperó tu cuenta",
    text: [
      "Con un código de respaldo se cambiaron el correo y la contraseña de tu cuenta de TeamMatchUp.",
      `Te quedan ${codesLeft} códigos de respaldo.`,
      "",
      "Si no fuiste tú, alguien tiene tus códigos de respaldo: recupera la cuenta y genera otros.",
    ].join("\n"),
  };
}
