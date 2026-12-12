import { AlertCircle, ArrowRight } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import { readLinkToken } from '@/domain/emailNotice';
import '@/features/auth/pages/authForm.css';
import { useAuth } from '@/features/auth/useAuth';
import { api, isSessionCleared } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { NO_MESSAGE_TEXT, SENDING_TEXT } from '@/shared/utils/copy';
import { isValid, validPassword, type FieldErrors } from '@/shared/utils/validation';

interface ResetForm {
  password: string;
  confirmPassword: string;
}

/** Destino del enlace de recuperación (spec 021, RF-9 a RF-11). */
export default function ResetPasswordPage() {
  useDocumentTitle('Contraseña nueva');

  const { endSession } = useAuth();
  const token = readLinkToken(useLocation().hash);
  const [form, setForm] = useState<ResetForm>({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState<FieldErrors<ResetForm>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);

  const update = (field: keyof ResetForm) => (event: { target: { value: string } }) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending.current) return;
    setSubmitError(null);
    const nextErrors: FieldErrors<ResetForm> = {
      password: validPassword(form.password),
      confirmPassword:
        form.confirmPassword === form.password ? undefined : 'Las contraseñas no coinciden.',
    };
    setErrors(nextErrors);
    if (!isValid(nextErrors)) return;

    sending.current = true;
    setSubmitting(true);
    try {
      // Sin token en la dirección, el servidor responde que el enlace no es válido.
      await api.password.reset(token ?? '', form.password);
      // El servidor anuló todas las sesiones: se limpia la de este navegador (RF-11).
      await endSession('passwordChanged');
    } catch (error) {
      if (!isSessionCleared(error)) {
        setSubmitError(error instanceof Error && error.message ? error.message : NO_MESSAGE_TEXT);
      }
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form className="access" onSubmit={handleSubmit} noValidate>
      <header className="access__head">
        <h2 className="doc-title">Contraseña nueva</h2>
        <p className="note">Al cambiarla se cierran las sesiones abiertas.</p>
      </header>

      {submitError ? (
        <>
          <Notice tone="error" role="alert">
            <Icon as={AlertCircle} size={15} />
            {submitError}
          </Notice>
          <p className="note">
            <Link to={ROUTES.forgotPassword}>Pedir un enlace nuevo</Link>
          </p>
        </>
      ) : null}

      <div className="access__fields">
        <TextField
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={form.password}
          onChange={update('password')}
          error={errors.password}
        />
        <TextField
          label="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          value={form.confirmPassword}
          onChange={update('confirmPassword')}
          error={errors.confirmPassword}
        />
      </div>

      <AppButton type="submit" tone="pen" block className="access__submit" disabled={submitting}>
        {submitting ? <Spinner /> : <Icon as={ArrowRight} size={15} />}
        {submitting ? SENDING_TEXT : 'Cambiar contraseña'}
      </AppButton>
    </form>
  );
}
