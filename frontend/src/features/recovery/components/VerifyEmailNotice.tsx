import { useQuery } from '@tanstack/react-query';
import { MailWarning } from 'lucide-react';
import { useRef, useState } from 'react';
import { queryKeys } from '@/app/providers/queryKeys';
import { showVerifyNotice } from '@/domain/emailNotice';
import { useAuth } from '@/features/auth/useAuth';
import { api, isSessionCleared } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { NO_MESSAGE_TEXT, SENDING_TEXT } from '@/shared/utils/copy';
import './verifyEmailNotice.css';

/**
 * Aviso de correo sin verificar (spec 021, RF-4 a RF-6, RF-15, RF-16). La cuenta funciona igual:
 * solo se ofrece reenviar el enlace. El texto de la espera o del fallo es el del servidor.
 */
export function VerifyEmailNotice() {
  const { user, setUser } = useAuth();
  const pending = user !== null && user.emailVerified === false;
  const mail = useQuery({
    queryKey: queryKeys.emailStatus,
    queryFn: () => api.email.status(),
    enabled: pending,
  });
  const [result, setResult] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);

  if (user === null || !showVerifyNotice(user, mail.data?.available)) return null;

  const resend = async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setResult(null);
    try {
      await api.email.resendVerification();
      setResult(`Te enviamos un enlace a ${user.email}.`);
    } catch (error) {
      if (!isSessionCleared(error)) {
        setResult(error instanceof Error && error.message ? error.message : NO_MESSAGE_TEXT);
        // Puede que ya se haya verificado en otra pestaña: se vuelve a leer el usuario.
        const current = await api.auth.me().catch(() => null);
        if (current !== null) setUser(current);
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <div className="verify-notice">
      <Notice tone="pen">
        <Icon as={MailWarning} size={15} />
        <span className="verify-notice__text" role="status">
          {result ?? `Falta confirmar tu correo. Revisa ${user.email}.`}
        </span>
        <AppButton size="sm" onClick={resend} disabled={sending}>
          {sending ? <Spinner /> : null}
          {sending ? SENDING_TEXT : 'Reenviar enlace'}
        </AppButton>
      </Notice>
    </div>
  );
}
