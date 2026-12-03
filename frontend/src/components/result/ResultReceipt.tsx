import { useT } from '../../i18n';
import type { Transaction } from '../../types';
import { formatCOP } from '../../utils/money';
import { cardLabel, type FinalStatus } from './format';

/** Recibo del resultado: referencia, total, tarjeta, entrega y estado. */
export function ResultReceipt({ transaction }: { transaction: Transaction }) {
  const { t } = useT();
  const status = transaction.status as FinalStatus;
  const approved = status === 'APPROVED';
  const label = cardLabel(transaction, t('card.generic'));
  return (
    <dl className="receipt receipt--card">
      <div className="receipt__row">
        <dt>{t('result.reference')}</dt>
        <dd className="mono">{transaction.reference}</dd>
      </div>
      {approved && (
        <div className="receipt__row">
          <dt>{t('result.totalPaid')}</dt>
          <dd className="mono">
            {formatCOP(transaction.amounts.totalAmountInCents)}
          </dd>
        </div>
      )}
      {label && (
        <div className="receipt__row">
          <dt>{t('result.card')}</dt>
          <dd className="mono">{label}</dd>
        </div>
      )}
      {approved && (
        <div className="receipt__row">
          <dt>{t('result.delivery')}</dt>
          <dd>{transaction.delivery.addressLine}</dd>
        </div>
      )}
      <div className="receipt__row">
        <dt>{t('result.status')}</dt>
        <dd>
          {status === 'APPROVED'
            ? t(`result.delivery${transaction.delivery.status}`)
            : t(`result.status${status}`)}
        </dd>
      </div>
    </dl>
  );
}
