import { describe, expect, it } from 'vitest';
import { readLinkToken, showVerifyNotice } from './emailNotice';

describe('aviso de correo sin verificar (spec 021, RF-4, RF-13)', () => {
  it('se muestra solo con usuario sin verificar y envío disponible', () => {
    expect(showVerifyNotice({ emailVerified: false }, true)).toBe(true);
    expect(showVerifyNotice({ emailVerified: true }, true)).toBe(false);
    expect(showVerifyNotice({ emailVerified: false }, false)).toBe(false);
    expect(showVerifyNotice({ emailVerified: false }, undefined)).toBe(false);
    expect(showVerifyNotice(null, true)).toBe(false);
  });
});

describe('token del enlace', () => {
  it('sale del fragmento de la dirección', () => {
    expect(readLinkToken('#abc_-123')).toBe('abc_-123');
    expect(readLinkToken('#')).toBeNull();
    expect(readLinkToken('')).toBeNull();
  });
});
