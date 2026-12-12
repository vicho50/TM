// Validación pura de la configuración (RF-1, RF-2, RF-3, RF-10, RF-11, RF-12, RF-15, RF-20 de
// la 001; RF-17, RF-27 y RF-28 de la 002).
// Recibe el entorno como objeto: no lee process.env ni tiene efectos al importarse (D2).
// loadConfig es la única parte con E/S: carga el archivo de variables con dotenv sin
// sobrescribir las del proceso (RF-21, D1) y delega en parseConfig.
// Los valores no se recortan; los espacios solo cuentan para decidir si están vacíos (D18).
// Los mensajes van en español, en minúscula y sin punto final, y nunca incluyen las URI de
// la base, que pueden llevar credenciales (RNF-3).

import { isIP } from "node:net";
import { resolve } from "node:path";
import dotenv, { type DotenvPopulateInput } from "dotenv";

// Valor de desarrollo del secreto de sesión, NO secreto: se admite en development y test
// (RF-27) y se rechaza en production, también con espacios alrededor (RF-28).
export const DEV_JWT_SECRET = "solo-desarrollo-no-usar-en-produccion";

export type NodeEnv = "development" | "test" | "production";
export type EnvSource = Readonly<Record<string, string | undefined>>;

export interface DatabaseConfig {
  uri: string;
  name: string;
}

/** Spec 013: Steam configurado. Sin `STEAM_API_KEY` no existe (RF-22). */
export interface SteamConfig {
  /** Secreto de la instancia: nunca en respuestas, mensajes ni registros (RNF-2). */
  apiKey: string;
  /** Origen (sin ruta ni barra final) con que el navegador abre esta instancia (RNF-4). */
  publicUrl: string;
}

/** Spec 014: Riot Games configurado. Sin `RIOT_API_KEY` no existe (RF-38). */
export interface RiotConfig {
  /** Secreto de la instancia: nunca en respuestas, mensajes ni registros (RNF-4). */
  apiKey: string;
}

/**
 * Spec 015: Leetify. A diferencia de Steam y Riot, siempre existe: sin clave se consulta igual
 * (D24), así que nunca es una «fuente no configurada».
 */
export interface LeetifyConfig {
  /** Secreto opcional de la instancia: nunca en respuestas, mensajes ni registros (RNF-2). */
  apiKey: string | null;
}

/**
 * Spec 021: envío de correo. `smtp` si hay `SMTP_URL`; `log` (se escribe en el registro) solo en
 * desarrollo sin ella (RF-14); en otro caso no existe y no se envían correos (RF-13).
 */
export type MailConfig =
  /** `url` lleva la contraseña: nunca en respuestas, mensajes ni registros (RNF-4). */
  | { transport: "smtp"; url: string; from: string; publicUrl: string }
  | { transport: "log"; publicUrl: string };

/** Dirección de la interfaz en desarrollo cuando no se define `PUBLIC_URL`. */
export const DEV_PUBLIC_URL = "http://localhost:5173";

export interface Config {
  nodeEnv: NodeEnv;
  port: number;
  host: string | null; // null = todas las interfaces
  db: DatabaseConfig; // ya elegida según el entorno
  jwtSecret: string; // tal como viene, sin recortar (D18 de la 001)
  steam: SteamConfig | null; // spec 013: null = Steam no configurado (RF-22)
  riot: RiotConfig | null; // spec 014: null = Riot no configurado (RF-38)
  leetify: LeetifyConfig; // spec 015: siempre presente; su clave es opcional (D24)
  mail: MailConfig | null; // spec 021: null = no se envían correos (RF-13)
}

export type ConfigResult = { ok: true; config: Config } | { ok: false; errors: string[] };

const NODE_ENVS: readonly NodeEnv[] = ["development", "test", "production"];

const MESSAGES = {
  missing: (names: readonly string[]) => `faltan variables de entorno obligatorias: ${names.join(", ")}`,
  invalidNodeEnv: "NODE_ENV debe ser exactamente development, test o production",
  invalidPort: "PORT debe ser un número entero entre 1 y 65535",
  invalidHost: (host: string, port: number) =>
    `HOST no es una dirección válida: no se puede escuchar en ${host}:${port}`,
  sameDatabase:
    "la base de prueba no puede ser la de desarrollo: TEST_MONGODB_URI y TEST_MONGODB_DBNAME coinciden con MONGODB_URI y MONGODB_DBNAME",
  devJwtSecretInProduction: "JWT_SECRET tiene el valor de desarrollo, que no se admite en producción",
  steamKeyWithoutUrl: "STEAM_API_KEY requiere PUBLIC_URL, la dirección de esta instancia",
  invalidPublicUrl:
    "PUBLIC_URL no es válida: debe ser una dirección http o https con servidor y puerto, sin ruta, consulta ni #",
  publicUrlNotHttps: "PUBLIC_URL debe usar https en producción",
  invalidSmtpUrl: "SMTP_URL no es válida: debe empezar por smtp:// o smtps:// e indicar el servidor",
  smtpWithoutFrom: "SMTP_URL requiere MAIL_FROM, el remitente de los correos",
  smtpWithoutUrl: "SMTP_URL requiere PUBLIC_URL, la dirección de esta instancia",
  header: "configuración inválida, el servidor no arranca:",
} as const;

const HOSTNAME_LABEL = /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

export function isBlank(value: string | undefined): boolean {
  return value === undefined || value.trim() === "";
}

export function parsePort(raw: string): number | null {
  if (!/^[0-9]+$/.test(raw)) return null;
  const port = Number(raw);
  return port >= 1 && port <= 65535 ? port : null;
}

export function isValidHostSyntax(host: string): boolean {
  if (isIP(host) !== 0) return true;
  if (host.length === 0 || host.length > 253) return false;
  const labels = host.split(".");
  if (!labels.every((label) => HOSTNAME_LABEL.test(label))) return false;
  // RFC 1123 §2.1 / RFC 3696 §2: la última etiqueta no puede ser solo numérica (D20).
  return !/^[0-9]+$/.test(labels[labels.length - 1] ?? "");
}

/**
 * Origen de `PUBLIC_URL` (spec 013, RNF-4) o `null` si no es una dirección `http(s)` con servidor
 * y puerto opcional, sin ruta, consulta, `#` ni usuario. Se rechazan los espacios en vez de
 * recortarlos (D18). Una barra final se acepta y se quita.
 */
export function parsePublicUrl(raw: string): string | null {
  if (raw !== raw.trim() || raw.includes("?") || raw.includes("#")) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname === "" || url.username !== "" || url.password !== "" || url.pathname !== "/") return null;
  return url.origin;
}

function isSmtpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (url.protocol === "smtp:" || url.protocol === "smtps:") && url.hostname !== "";
  } catch {
    return false;
  }
}

// Spec 021 (RF-13, RF-14, RNF-4, RNF-7). Añade sus errores a `errors`; ninguno incluye `SMTP_URL`.
function parseMail(env: EnvSource, nodeEnv: NodeEnv | null, errors: string[]): MailConfig | null {
  const smtpUrl = env.SMTP_URL;
  const rawUrl = env.PUBLIC_URL;
  const publicUrl = rawUrl === undefined || isBlank(rawUrl) ? null : parsePublicUrl(rawUrl);

  if (smtpUrl === undefined || isBlank(smtpUrl)) {
    // Sin SMTP, una `PUBLIC_URL` inválida no es un error (spec 013, RF-22).
    return nodeEnv === "development" ? { transport: "log", publicUrl: publicUrl ?? DEV_PUBLIC_URL } : null;
  }
  if (!isSmtpUrl(smtpUrl)) errors.push(MESSAGES.invalidSmtpUrl);
  const from = env.MAIL_FROM;
  if (from === undefined || isBlank(from)) errors.push(MESSAGES.smtpWithoutFrom);
  // Con clave de Steam, los errores de `PUBLIC_URL` ya los informa su bloque: no se repiten.
  const reported = !isBlank(env.STEAM_API_KEY);
  if (rawUrl === undefined || isBlank(rawUrl)) {
    if (!reported) errors.push(MESSAGES.smtpWithoutUrl);
  } else if (publicUrl === null) {
    if (!reported) errors.push(MESSAGES.invalidPublicUrl);
  } else if (nodeEnv === "production" && !publicUrl.startsWith("https://")) {
    if (!reported) errors.push(MESSAGES.publicUrlNotHttps);
  }
  if (from === undefined || isBlank(from) || publicUrl === null) return null;
  return { transport: "smtp", url: smtpUrl, from, publicUrl };
}

function isNodeEnv(value: string): value is NodeEnv {
  return (NODE_ENVS as readonly string[]).includes(value);
}

export function parseConfig(env: EnvSource): ConfigResult {
  const errors: string[] = [];
  const missing: string[] = [];

  // RF-2 y RF-20: comparación exacta y sensible a mayúsculas.
  let nodeEnv: NodeEnv | null = null;
  const rawEnv = env.NODE_ENV;
  if (rawEnv === undefined || isBlank(rawEnv)) missing.push("NODE_ENV");
  else if (!isNodeEnv(rawEnv)) errors.push(MESSAGES.invalidNodeEnv);
  else nodeEnv = rawEnv;

  // RF-2 y RF-11: PORT es obligatoria en todos los entornos.
  let port: number | null = null;
  const rawPort = env.PORT;
  if (rawPort === undefined || isBlank(rawPort)) missing.push("PORT");
  else {
    port = parsePort(rawPort);
    if (port === null) errors.push(MESSAGES.invalidPort);
  }

  // RF-17: JWT_SECRET es obligatoria en los tres entornos, también sin NODE_ENV válida.
  const rawSecret = env.JWT_SECRET;
  const jwtSecret = rawSecret === undefined || isBlank(rawSecret) ? null : rawSecret;
  if (jwtSecret === null) missing.push("JWT_SECRET");

  // RF-10 y RF-12 (sintaxis): vacía equivale a no definida.
  const rawHost = env.HOST;
  const host = rawHost === undefined || isBlank(rawHost) ? null : rawHost;
  if (host !== null && port !== null && !isValidHostSyntax(host)) {
    errors.push(MESSAGES.invalidHost(host, port));
  }

  // RF-3: solo con entorno válido se miran las variables de base del entorno elegido.
  let db: DatabaseConfig | null = null;
  if (nodeEnv !== null) {
    const [uriKey, nameKey] =
      nodeEnv === "test" ? ["TEST_MONGODB_URI", "TEST_MONGODB_DBNAME"] : ["MONGODB_URI", "MONGODB_DBNAME"];
    const uri = env[uriKey];
    const name = env[nameKey];
    if (uri === undefined || isBlank(uri)) missing.push(uriKey);
    if (name === undefined || isBlank(name)) missing.push(nameKey);
    if (uri !== undefined && !isBlank(uri) && name !== undefined && !isBlank(name)) db = { uri, name };

    // RF-15: valores comparados tal como están escritos.
    if (
      nodeEnv === "test" &&
      db !== null &&
      !isBlank(env.MONGODB_URI) &&
      !isBlank(env.MONGODB_DBNAME) &&
      env.TEST_MONGODB_URI === env.MONGODB_URI &&
      env.TEST_MONGODB_DBNAME === env.MONGODB_DBNAME
    ) {
      errors.push(MESSAGES.sameDatabase);
    }
  }

  // RF-28: en producción se rechaza el valor de desarrollo, comparado ya recortado.
  // En development y test es un valor cualquiera no vacío (RF-27).
  if (nodeEnv === "production" && jwtSecret !== null && jwtSecret.trim() === DEV_JWT_SECRET) {
    errors.push(MESSAGES.devJwtSecretInProduction);
  }

  // Spec 013, RF-22 y RNF-4: Steam es opcional. Sin clave no hay Steam y PUBLIC_URL se ignora;
  // con clave hace falta la dirección de la instancia, y en producción debe ser https. Ningún
  // mensaje incluye la clave (RNF-2).
  let steam: SteamConfig | null = null;
  const rawKey = env.STEAM_API_KEY;
  if (rawKey !== undefined && !isBlank(rawKey)) {
    const rawUrl = env.PUBLIC_URL;
    if (rawUrl === undefined || isBlank(rawUrl)) {
      errors.push(MESSAGES.steamKeyWithoutUrl);
    } else {
      const publicUrl = parsePublicUrl(rawUrl);
      if (publicUrl === null) errors.push(MESSAGES.invalidPublicUrl);
      else if (nodeEnv === "production" && !publicUrl.startsWith("https://")) errors.push(MESSAGES.publicUrlNotHttps);
      else steam = { apiKey: rawKey, publicUrl };
    }
  }

  // Spec 014, RF-17, RF-38 y P14-10: Riot Games es opcional y no requiere PUBLIC_URL. Vacía o solo
  // espacios cuenta como no definida; ningún mensaje ni registro incluye la clave (RNF-4).
  const rawRiotKey = env.RIOT_API_KEY;
  const riot: RiotConfig | null =
    rawRiotKey !== undefined && !isBlank(rawRiotKey) ? { apiKey: rawRiotKey } : null;

  // Spec 015, D24 y RNF-2: la clave de Leetify es opcional y no requiere PUBLIC_URL. Vacía o solo
  // espacios cuenta como no definida; ningún mensaje ni registro incluye la clave.
  const rawLeetifyKey = env.LEETIFY_API_KEY;
  const leetify: LeetifyConfig = {
    apiKey: rawLeetifyKey !== undefined && !isBlank(rawLeetifyKey) ? rawLeetifyKey : null,
  };

  const mail = parseMail(env, nodeEnv, errors);

  if (missing.length > 0) errors.unshift(MESSAGES.missing(missing));
  if (errors.length > 0 || nodeEnv === null || port === null || db === null || jwtSecret === null) {
    return { ok: false, errors };
  }
  return { ok: true, config: { nodeEnv, port, host, db, jwtSecret, steam, riot, leetify, mail } };
}

export function formatConfigErrors(errors: readonly string[]): string {
  return [MESSAGES.header, ...errors.map((error) => `- ${error}`)].join("\n");
}

export interface LoadConfigOptions {
  envFilePath?: string;
  processEnv?: Record<string, string | undefined>;
}

export function loadConfig({
  envFilePath = resolve(process.cwd(), ".env"),
  processEnv = process.env,
}: LoadConfigOptions = {}): ConfigResult {
  // dotenv solo completa las claves que processEnv no tiene (una clave definida aunque esté
  // vacía cuenta como existente), así el entorno del proceso prevalece (RF-21). Si el archivo
  // no existe, devuelve un error sin lanzar y se ignora: solo cuenta el entorno del proceso.
  // Los tipos de dotenv declaran el destino como Record<string, string>, pero process.env
  // admite undefined; dotenv solo comprueba si la clave existe y escribe cadenas, nunca lee
  // los valores, así que la aserción es segura.
  dotenv.config({ path: envFilePath, processEnv: processEnv as DotenvPopulateInput, quiet: true });
  return parseConfig(processEnv);
}
