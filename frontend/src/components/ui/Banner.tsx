import type { ReactNode } from 'react';

interface BannerProps {
  tone?: 'error' | 'info';
  children: ReactNode;
  action?: { label: string; onClick: () => void };
  onDismiss?: () => void;
}

export function Banner({
  tone = 'error',
  children,
  action,
  onDismiss,
}: BannerProps) {
  return (
    <div
      className={`banner banner--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <p className="banner__text">{children}</p>
      {action && (
        <button
          type="button"
          className="banner__action"
          onClick={action.onClick}
        >
          {action.label}
        </button>
      )}
      {onDismiss && (
        <button
          type="button"
          className="banner__close"
          aria-label="Cerrar aviso"
          onClick={onDismiss}
        >
          ✕
        </button>
      )}
    </div>
  );
}
