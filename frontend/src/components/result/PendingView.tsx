import { useState } from 'react';
import { useT } from '../../i18n';
import type { Transaction } from '../../types';
import { formatCOP } from '../../utils/money';
import { Button } from '../ui/Button';
import { cardLabel, clockTime } from './format';
import { usePolling } from './usePolling';

/** Pantalla oscura de espera: el monto, la referencia y el avance real del polling. */
export function PendingView({ transaction }: { transaction: Transaction }) {
  const { t, locale } = useT();
  const { timedOut, retry } = usePolling(transaction);
  const [sentAt] = useState(() => new Date());
  const label = cardLabel(transaction, t('card.generic'));
  return (
    <main className="pending" aria-labelledby="pending-title">
      <header className="pending__bar">
        <span className="pending__brand">Molienda</span>
        <span className="pending__step">{t('pending.step')}</span>
      </header>
      <div className="pending__body">
        <div
          className={`rings${timedOut ? ' rings--still' : ''}`}
          aria-hidden="true"
        >
          <span className="rings__arc" />
          <span className="rings__core" />
        </div>
        <p id="pending-title" className="pending__label">
          {t('pending.processing')}
        </p>
        <p className="pending__amount mono">
          {formatCOP(transaction.amounts.totalAmountInCents)}
        </p>
        <p className="pending__meta mono">
          {label && <span>{label}</span>}
          <span>Ref. {transaction.reference}</span>
        </p>
        <ol className="timeline">
          <li className="timeline__item timeline__item--done">
            {t('pending.created')}{' '}
            <time className="mono">
              {clockTime(new Date(transaction.createdAt), locale)}
            </time>
          </li>
          <li className="timeline__item timeline__item--done">
            {t('pending.sent')}{' '}
            <time className="mono">{clockTime(sentAt, locale)}</time>
          </li>
          <li
            className="timeline__item timeline__item--current"
            aria-live="polite"
          >
            {t(timedOut ? 'pending.stillProcessing' : 'pending.waiting')}
          </li>
        </ol>
        {timedOut ? (
          <Button variant="primary" onClick={retry}>
            {t('pending.checkAgain')}
          </Button>
        ) : (
          <p className="pending__hint">{t('pending.hint')}</p>
        )}
      </div>
    </main>
  );
}
