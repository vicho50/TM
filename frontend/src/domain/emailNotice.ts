import type { User } from './types';

/**
 * Spec 021, RF-4 y RF-13: el aviso de correo sin verificar aparece solo si se sabe que la
 * instancia puede enviar correos (`available` llega de la consulta; mientras carga, no).
 */
export function showVerifyNotice(
  user: Pick<User, 'emailVerified'> | null,
  available: boolean | undefined,
): boolean {
  return available === true && user?.emailVerified === false;
}

/** El token de un enlace de correo viaja en el fragmento (`#token`), que no llega al servidor. */
export function readLinkToken(hash: string): string | null {
  const token = hash.startsWith('#') ? hash.slice(1) : hash;
  return token === '' ? null : token;
}
