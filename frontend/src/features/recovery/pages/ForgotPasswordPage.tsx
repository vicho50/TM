import { AlertCircle, ArrowRight, Info } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import '@/features/auth/pages/authForm.css';
import { api, isSessionCleared } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { NO_MESSAGE_TEXT, SENDING_TEXT } from '@/shared/utils/copy';
import { validEmail } from '@/shared/utils/validation';

/** Pide el enlace para elegir una contraseña nueva (spec 021, RF-7). */
export default function ForgotPasswordPage() {
  useDocumentTitle('Recuperar contraseña');

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setSubmitError(null);
    const error = validEmail(email);
    setEmailError(error);
    if (error !== undefined) return;

    sending.current = true;
    setSubmitting(true);
    try {
      await api.password.forgot(email.trim());
      setSent(true);
    } catch (caught) {
      if (!isSessionCleared(caught)) {
        setSubmitError(caught instanceof Error && caught.message ? caught.message : NO_MESSAGE_TEXT);
      }
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form className="access" onSubmit={handleSubmit} noValidate>
      <header className="access__head">
        <h2 className="doc-title">Recuperar contraseña</h2>
        <p className="note">Te enviamos un enlace para elegir una nueva.</p>
      </header>

      {submitError ? (
        <Notice tone="error" role="alert">
          <Icon as={AlertCircle} size={15} />
          {submitError}
        </Notice>
      ) : null}
      {sent ? (
        <Notice tone="pen" role="status">
          <Icon as={Info} size={15} />
          Si hay una cuenta con ese correo, te enviamos un enlace. Dura 30 minutos.
        </Notice>
      ) : null}

      <div className="access__fields">
        <TextField
          label="Correo"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(undefined);
          }}
          error={emailError}
        />
      </div>

      <AppButton type="submit" tone="pen" block className="access__submit" disabled={submitting}>
        {submitting ? <Spinner /> : <Icon as={ArrowRight} size={15} />}
        {submitting ? SENDING_TEXT : 'Enviar enlace'}
      </AppButton>

      <p className="access__foot">
        <Link to={ROUTES.login}>Volver a entrar</Link>
      </p>
    </form>
  );
}
