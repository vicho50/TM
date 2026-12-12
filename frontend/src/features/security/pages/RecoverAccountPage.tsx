import { AlertCircle, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/app/routes';
import '@/features/auth/pages/authForm.css';
import { useAuth } from '@/features/auth/useAuth';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { SENDING_TEXT } from '@/shared/utils/copy';
import { isValid, validEmail, validPassword, type FieldErrors } from '@/shared/utils/validation';
import { useSubmit } from '../useSubmit';

interface RecoverForm {
  email: string;
  code: string;
  newEmail: string;
  password: string;
  confirmPassword: string;
}

const EMPTY: RecoverForm = { email: '', code: '', newEmail: '', password: '', confirmPassword: '' };

/** Recuperación sin correo ni contraseña, con un código de respaldo (spec 022, RF-12, RF-13). */
export default function RecoverAccountPage() {
  useDocumentTitle('Recuperar mi cuenta');

  const { endSession } = useAuth();
  const [form, setForm] = useState<RecoverForm>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<RecoverForm>>({});
  const { error, submitting, run } = useSubmit();

  const update = (field: keyof RecoverForm) => (event: { target: { value: string } }) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const submit = async () => {
    const nextErrors: FieldErrors<RecoverForm> = {
      email: validEmail(form.email),
      code: form.code.trim() === '' ? 'Escribe un código de respaldo.' : undefined,
      newEmail: validEmail(form.newEmail),
      password: validPassword(form.password),
      confirmPassword: form.confirmPassword === form.password ? undefined : 'Las contraseñas no coinciden.',
    };
    setErrors(nextErrors);
    if (!isValid(nextErrors)) return;
    await api.auth.recover({
      email: form.email.trim(),
      code: form.code.trim(),
      newEmail: form.newEmail.trim(),
      password: form.password,
    });
    // Las sesiones de la cuenta quedaron anuladas: se limpia la de este navegador.
    await endSession('accountRecovered');
  };

  return (
    <form
      className="access"
      noValidate
      onSubmit={(event) => void run(submit, event)}
    >
      <header className="access__head">
        <h2 className="doc-title">Recuperar mi cuenta</h2>
        <p className="note">
          Si perdiste el acceso a tu correo, un código de respaldo del segundo factor te permite fijar un
          correo y una contraseña nuevos. Sin segundo factor no es posible.
        </p>
      </header>

      {error ? (
        <Notice tone="error" role="alert">
          <Icon as={AlertCircle} size={15} />
          {error}
        </Notice>
      ) : null}

      <div className="access__fields">
        <TextField label="Correo de la cuenta" type="email" value={form.email} onChange={update('email')} error={errors.email} />
        <TextField label="Código de respaldo" autoComplete="off" value={form.code} onChange={update('code')} error={errors.code} />
        <TextField label="Correo nuevo" type="email" autoComplete="email" value={form.newEmail} onChange={update('newEmail')} error={errors.newEmail} />
        <TextField label="Contraseña nueva" type="password" autoComplete="new-password" value={form.password} onChange={update('password')} error={errors.password} />
        <TextField label="Repite la contraseña" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={update('confirmPassword')} error={errors.confirmPassword} />
      </div>

      <AppButton type="submit" tone="pen" block className="access__submit" disabled={submitting}>
        {submitting ? <Spinner /> : <Icon as={ArrowRight} size={15} />}
        {submitting ? SENDING_TEXT : 'Recuperar cuenta'}
      </AppButton>

      <p className="access__foot">
        <Link to={ROUTES.login}>Volver a Entrar</Link>
      </p>
    </form>
  );
}
