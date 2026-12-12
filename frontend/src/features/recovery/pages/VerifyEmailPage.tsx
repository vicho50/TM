import { AlertCircle, Info } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { readLinkToken } from '@/domain/emailNotice';
import { useAuth } from '@/features/auth/useAuth';
import '@/features/auth/pages/authForm.css';
import { api, isSessionCleared } from '@/services/api';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Working } from '@/shared/components/States';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { NO_MESSAGE_TEXT } from '@/shared/utils/copy';

type Outcome = { kind: 'working' } | { kind: 'done' } | { kind: 'error'; text: string };

const INVALID_LINK_TEXT = 'el enlace no es válido o ya caducó';

/** Destino del enlace de verificación (spec 021, RF-2, RF-3): usa el enlace al abrirse. */
export default function VerifyEmailPage() {
  useDocumentTitle('Confirmar correo');

  const { status, setUser } = useAuth();
  const token = readLinkToken(useLocation().hash);
  const [outcome, setOutcome] = useState<Outcome>(
    token === null ? { kind: 'error', text: INVALID_LINK_TEXT } : { kind: 'working' },
  );
  // El enlace sirve una vez: una sola llamada también con el doble montaje del modo estricto.
  const started = useRef(false);

  useEffect(() => {
    if (token === null || started.current) return;
    started.current = true;
    api.email.confirm(token).then(
      async () => {
        setOutcome({ kind: 'done' });
        if (status !== 'authenticated') return;
        const current = await api.auth.me().catch(() => null);
        if (current !== null) setUser(current);
      },
      (error: unknown) => {
        if (isSessionCleared(error)) return;
        const text = error instanceof Error && error.message ? error.message : NO_MESSAGE_TEXT;
        setOutcome({ kind: 'error', text });
      },
    );
  }, [token, status, setUser]);

  const signedIn = status === 'authenticated';

  return (
    <div className="access">
      <header className="access__head">
        <h2 className="doc-title">Confirmar correo</h2>
      </header>

      {outcome.kind === 'working' ? <Working label="Confirmando…" /> : null}
      {outcome.kind === 'done' ? (
        <Notice tone="pen" role="status">
          <Icon as={Info} size={15} />
          Tu correo quedó verificado.
        </Notice>
      ) : null}
      {outcome.kind === 'error' ? (
        <>
          <Notice tone="error" role="alert">
            <Icon as={AlertCircle} size={15} />
            {outcome.text}
          </Notice>
          <p className="note">
            {signedIn
              ? 'Puedes pedir otro enlace con «Reenviar enlace» en el aviso de la aplicación.'
              : 'Entra en tu cuenta para pedir un enlace nuevo.'}
          </p>
        </>
      ) : null}

      <p className="access__foot">
        <Link to={signedIn ? ROUTES.home : ROUTES.login}>{signedIn ? 'Ir a Inicio' : 'Entrar'}</Link>
      </p>
    </div>
  );
}
