// Modelo `EmailToken`: el enlace de un solo uso vigente de un usuario para un propósito (spec 021,
// RF-5, RNF-2; plan, 2.3).
// - Un documento por usuario y propósito: emitir otro reemplaza el hash, así que el enlace anterior
//   deja de servir sin borrados aparte.
// - Solo se guarda el hash SHA-256 del token; el token en claro viaja en el correo.
// - El índice TTL sobre `expiresAt` borra los vencidos (Mongo lo revisa cada ~60 s: el vencimiento
//   exacto lo decide la consulta del servicio).
import { Schema, model } from "mongoose";
import type { Types } from "mongoose";
import { EMAIL_PURPOSES } from "../domain/emailToken.ts";
import type { EmailPurpose } from "../domain/emailToken.ts";
import { COLLECTIONS } from "./collections.ts";

export interface EmailTokenFields {
  user: Types.ObjectId;
  purpose: EmailPurpose;
  tokenHash: string;
  sentAt: Date;
  expiresAt: Date;
  /** Spec 022 (RF-9): solo en el propósito `change`, el correo que se está confirmando. */
  newEmail?: string;
}

const EmailTokenSchema = new Schema<EmailTokenFields>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  purpose: { type: String, enum: EMAIL_PURPOSES, required: true },
  tokenHash: { type: String, required: true, unique: true },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  newEmail: { type: String },
});

EmailTokenSchema.index({ user: 1, purpose: 1 }, { unique: true });
EmailTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EmailToken = model<EmailTokenFields>("EmailToken", EmailTokenSchema, COLLECTIONS.emailTokens);
