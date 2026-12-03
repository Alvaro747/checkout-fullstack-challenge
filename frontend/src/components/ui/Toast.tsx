import { useT } from '../../i18n';
import { useEffect } from 'react';

interface ToastProps {
  title: string;
  message: string;
  onDismiss: () => void;
  durationMs?: number;
}

export function Toast({
  title,
  message,
  onDismiss,
  durationMs = 5000,
}: ToastProps) {
  const { t } = useT();
  useEffect(() => {
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [onDismiss, durationMs]);

  return (
    <div className="toast" role="status">
      <span className="toast__icon" aria-hidden="true">
        ✓
      </span>
      <div>
        <p className="toast__title">{title}</p>
        <p className="toast__text">{message}</p>
      </div>
      <button
        type="button"
        className="toast__close"
        aria-label={t('common.dismiss')}
        onClick={onDismiss}
      >
        ✕
      </button>
    </div>
  );
}
