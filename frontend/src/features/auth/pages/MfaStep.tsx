import { AlertCircle, ArrowRight } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { isSessionCleared } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { NO_MESSAGE_TEXT, RESTART_LOGIN_TEXT, SENDING_TEXT } from '@/shared/utils/copy';
import { useAuth } from '../useAuth';

interface MfaStepProps {
  challenge: string;
  redirectTo: string;
  /** Vuelve al primer paso, con el motivo si lo hay. */
  onRestart: (message: string | null) => void;
}

/** Segundo paso del inicio de sesión (spec 022, RF-3, RF-4). */
export function MfaStep({ challenge, redirectTo, onRestart }: MfaStepProps) {
  const { verifyMfa } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setError(null);
    if (code.trim() === '') {
      setError('Escribe el código.');
      return;
    }
    sending.current = true;
    setSubmitting(true);
    try {
      await verifyMfa(challenge, code.trim(), redirectTo);
    } catch (failure) {
      if (!isSessionCleared(failure)) {
        const message = failure instanceof Error && failure.message ? failure.message : NO_MESSAGE_TEXT;
        if (message === RESTART_LOGIN_TEXT) onRestart(message);
        else setError(message);
      }
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form className="access" onSubmit={handleSubmit} noValidate>
      <header className="access__head">
        <h2 className="doc-title">Segundo paso</h2>
        <p className="note">
          Escribe el código de tu aplicación de autenticación o uno de tus códigos de respaldo.
        </p>
      </header>

      {error ? (
        <Notice tone="error" role="alert">
          <Icon as={AlertCircle} size={15} />
          {error}
        </Notice>
      ) : null}

      <div className="access__fields">
        <TextField
          label="Código"
          autoComplete="one-time-code"
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>

      <AppButton type="submit" tone="pen" block className="access__submit" disabled={submitting}>
        {submitting ? <Spinner /> : <Icon as={ArrowRight} size={15} />}
        {submitting ? SENDING_TEXT : 'Verificar'}
      </AppButton>

      <p className="access__foot">
        <AppButton type="button" size="sm" onClick={() => onRestart(null)}>
          Volver
        </AppButton>
      </p>
    </form>
  );
}
