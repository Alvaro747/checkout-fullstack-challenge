import { useCallback, useEffect, useRef, useState } from 'react';
import { useT, type MessageKey } from '../i18n';
import { finishCheckout, pollTransaction } from '../store/checkoutThunks';
import { pollTimedOut, retryWithAnotherCard } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { formatCOP } from '../utils/money';
import { nextPollDelay, POLLING_TIMEOUT_MS } from '../utils/polling';
import { isFinal, type Transaction } from '../types';
import { Button } from './ui/Button';

const time = (date: Date, locale: string) =>
  date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

const card = (tx: Transaction) =>
  tx.card ? `${tx.card.brand} •••• ${tx.card.lastFour}` : null;

/** Consulta el estado con espera creciente hasta un estado final o hasta ~60 s. */
function usePolling(transaction: Transaction) {
  const dispatch = useAppDispatch();
  const timedOut = useAppSelector((state) => state.checkout.pollTimedOut);
  const [round, setRound] = useState(0);
  const pending = transaction.status === 'PENDING';

  useEffect(() => {
    if (!pending || timedOut) return;
    const startedAt = Date.now();
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    const tick = async () => {
      const result = await dispatch(pollTransaction());
      if (cancelled) return;
      const done =
        pollTransaction.fulfilled.match(result) &&
        isFinal(result.payload.status);
      if (
        done ||
        (pollTransaction.rejected.match(result) &&
          result.payload?.code === 'TRANSACTION_NOT_FOUND')
      ) {
        return;
      }
      attempt += 1;
      if (Date.now() - startedAt >= POLLING_TIMEOUT_MS) {
        dispatch(pollTimedOut(true));
        return;
      }
      timer = setTimeout(() => void tick(), nextPollDelay(attempt));
    };

    timer = setTimeout(() => void tick(), nextPollDelay(0));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, pending, timedOut, round]);

  return {
    timedOut,
    retry: () => {
      dispatch(pollTimedOut(false));
      setRound((n) => n + 1);
    },
  };
}

function PendingView({ transaction }: { transaction: Transaction }) {
  const { t, locale } = useT();
  const { timedOut, retry } = usePolling(transaction);
  const [sentAt] = useState(() => new Date());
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
          {card(transaction) && <span>{card(transaction)}</span>}
          <span>Ref. {transaction.reference}</span>
        </p>
        <ol className="timeline">
          <li className="timeline__item timeline__item--done">
            {t('pending.created')}{' '}
            <time className="mono">
              {time(new Date(transaction.createdAt), locale)}
            </time>
          </li>
          <li className="timeline__item timeline__item--done">
            {t('pending.sent')}{' '}
            <time className="mono">{time(sentAt, locale)}</time>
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

type FinalStatus = Exclude<Transaction['status'], 'PENDING'>;

const MESSAGE: Record<Exclude<FinalStatus, 'APPROVED'>, MessageKey> = {
  DECLINED: 'result.declinedText',
  VOIDED: 'result.voidedText',
  ERROR: 'result.errorText',
};

/** Tras un pago aprobado se vuelve solo al producto (paso 5 del PDF), salvo que el usuario se quede. */
export const AUTO_RETURN_SECONDS = 10;

function useAutoReturn(enabled: boolean, onReturn: () => void) {
  const [seconds, setSeconds] = useState(AUTO_RETURN_SECONDS);
  const [active, setActive] = useState(enabled);
  useEffect(() => {
    if (!active) return;
    if (seconds <= 0) {
      onReturn();
      return;
    }
    const timer = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [active, seconds, onReturn]);
  return { active, seconds, stop: () => setActive(false) };
}

function FinalView({ transaction }: { transaction: Transaction }) {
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
          {card(transaction) && (
            <div className="receipt__row">
              <dt>{t('result.card')}</dt>
              <dd className="mono">{card(transaction)}</dd>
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

export function ResultScreen() {
  const transaction = useAppSelector((state) => state.checkout.transaction);
  if (!transaction) return null;
  return transaction.status === 'PENDING' ? (
    <PendingView transaction={transaction} />
  ) : (
    <FinalView transaction={transaction} />
  );
}
