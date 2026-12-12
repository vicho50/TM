import { useRef, useState, type FormEvent } from 'react';
import { isSessionCleared } from '@/services/api';
import { NO_MESSAGE_TEXT } from '@/shared/utils/copy';

/** Envío de un formulario de seguridad: una sola petición a la vez y el mensaje del servidor. */
export function useSubmit() {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);

  const run = async (action: () => Promise<void>, event?: FormEvent) => {
    event?.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      if (!isSessionCleared(failure)) {
        setError(failure instanceof Error && failure.message ? failure.message : NO_MESSAGE_TEXT);
      }
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  return { error, submitting, run };
}
