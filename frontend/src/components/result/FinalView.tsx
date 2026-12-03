import { useCallback, useEffect, useRef } from 'react';
import { useT, type MessageKey } from '../../i18n';
import { useAppDispatch } from '../../store';
import { retryWithAnotherCard } from '../../store/checkoutSlice';
import { finishCheckout } from '../../store/checkoutThunks';
import type { Transaction } from '../../types';
import { Button } from '../ui/Button';
import type { FinalStatus } from './format';
import { ResultReceipt } from './ResultReceipt';
import { useAutoReturn } from './useAutoReturn';

const MESSAGE: Record<Exclude<FinalStatus, 'APPROVED'>, MessageKey> = {
  DECLINED: 'result.declinedText',
  VOIDED: 'result.voidedText',
  ERROR: 'result.errorText',
};

/** Resultado final: siempre dice si hubo cobro; aprobado vuelve solo al producto. */
export function FinalView({ transaction }: { transaction: Transaction }) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const status = transaction.status as FinalStatus;
  const approved = status === 'APPROVED';
  const backToProduct = useCallback(
    () => void dispatch(finishCheckout()),
    [dispatch],
  );
  const autoReturn = useAutoReturn(approved, backToProduct);
  const onHold = transaction.delivery.status === 'ON_HOLD';
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  const message = t(
    status === 'APPROVED'
      ? onHold
        ? 'result.onHoldText'
        : 'result.approvedText'
      : MESSAGE[status],
  );

  return (
    <main
      className={`result result--${approved ? 'ok' : 'bad'}`}
      aria-labelledby="result-title"
    >
      <header className="result__bar">Molienda</header>
      <div className="result__body">
        <span className="result__icon" aria-hidden="true">
          {approved ? '✓' : '!'}
        </span>
        <h1
          id="result-title"
          className="result__title"
          tabIndex={-1}
          ref={titleRef}
        >
          {t(`result.${status}`)}
        </h1>
        <p className="result__text">{message}</p>
        {transaction.statusMessage && !approved && (
          <p className="result__reason">
            {t('result.reason', { reason: transaction.statusMessage })}
          </p>
        )}
        <ResultReceipt transaction={transaction} />
      </div>
      <div className="result__actions">
        {!approved && (
          <Button block onClick={() => dispatch(retryWithAnotherCard())}>
            {t('result.anotherCard')}
          </Button>
        )}
        <Button
          block
          variant={approved ? 'primary' : 'secondary'}
          onClick={backToProduct}
        >
          {t('result.backToProduct')}
        </Button>
        {autoReturn.active && (
          <p className="result__auto" aria-live="polite">
            {t('result.autoReturn', { seconds: autoReturn.seconds })} ·{' '}
            <button
              type="button"
              className="link-btn"
              onClick={autoReturn.stop}
            >
              {t('result.stay')}
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
