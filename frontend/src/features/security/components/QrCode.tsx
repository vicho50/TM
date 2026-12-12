import { useEffect, useState } from 'react';

/**
 * Código QR de la dirección `otpauth://` (spec 022, RF-2). Se dibuja en el navegador: el secreto no
 * sale a ningún servicio. La librería se carga solo cuando hace falta.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void import('qrcode')
      .then((qr) => qr.toDataURL(value, { margin: 2, width: 208 }))
      .then((url) => {
        if (current) setImage(url);
      })
      // Sin imagen queda la clave escrita, que sirve igual.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [value]);

  return image === null ? null : <img className="security__qr" src={image} alt={label} />;
}
