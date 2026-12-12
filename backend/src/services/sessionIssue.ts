// Apertura de sesión: cookie y comprobante (spec 002, RF-8). La usan el inicio de sesión, su segundo
// paso y los cambios que dejan sin efecto las demás sesiones (spec 022, RF-15).
import type { Response } from "express";
import type { NodeEnv } from "../utils/config.ts";
import {
  CSRF_HEADER,
  SESSION_COOKIE,
  createCsrfToken,
  sessionCookieOptions,
  signSessionToken,
} from "./sessionToken.ts";

export interface SessionSubject {
  _id: { toString(): string };
  username: string;
  sessionVersion?: number | undefined;
}

export interface IssueSessionOptions {
  jwtSecret: string;
  nodeEnv: NodeEnv;
  nowSeconds: number;
  /** Para mantener el comprobante de la sesión actual; sin él se crea uno nuevo. */
  csrf?: string | undefined;
}

export function issueSession(response: Response, user: SessionSubject, options: IssueSessionOptions): void {
  const csrf = options.csrf ?? createCsrfToken();
  const claims = { id: user._id.toString(), username: user.username, csrf, sessionVersion: user.sessionVersion ?? 0 };
  const token = signSessionToken(claims, options.jwtSecret, options.nowSeconds);
  response.cookie(SESSION_COOKIE, token, sessionCookieOptions(options.nodeEnv));
  response.setHeader(CSRF_HEADER, csrf);
}
