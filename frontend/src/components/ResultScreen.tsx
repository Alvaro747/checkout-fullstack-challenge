import { useEffect, useRef, useState } from 'react';
import {
  finishCheckout,
  pollTimedOut,
  pollTransaction,
  retryWithAnotherCard,
} from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { formatCOP } from '../utils/money';
import { nextPollDelay, POLLING_TIMEOUT_MS } from '../utils/polling';
import { isFinal, type Transaction } from '../types';
import { Button } from './ui/Button';

const time = (date: Date) =>
  date.toLocaleTimeString('es-CO', {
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
  const { timedOut, retry } = usePolling(transaction);
  const [sentAt] = useState(() => new Date());
  return (
    <main className="pending" aria-labelledby="pending-title">
      <header className="pending__bar">
        <span className="pending__brand">Molienda</span>
        <span className="pending__step">Paso 4 de 4</span>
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
          Procesando el pago de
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
            Pedido creado{' '}
            <time className="mono">
              {time(new Date(transaction.createdAt))}
            </time>
          </li>
          <li className="timeline__item timeline__item--done">
            Enviado a tu banco <time className="mono">{time(sentAt)}</time>
          </li>
          <li
            className="timeline__item timeline__item--current"
            aria-live="polite"
          >
            {timedOut ? 'Tu pago sigue en proceso' : 'Esperando confirmación…'}
          </li>
        </ol>
        {timedOut ? (
          <Button variant="primary" onClick={retry}>
            Consultar de nuevo
          </Button>
        ) : (
          <p className="pending__hint">
            Puedes recargar o cerrar la app: retomamos donde ibas.
          </p>
        )}
      </div>
    </main>
  );
}

const COPY = {
  APPROVED: { title: '¡Pago aprobado!', icon: '✓' },
  DECLINED: { title: 'Pago rechazado', icon: '!' },
  VOIDED: { title: 'Pago anulado', icon: '!' },
  ERROR: { title: 'No pudimos procesar el pago', icon: '!' },
} as const;

const DELIVERY_LABEL = {
  PENDING: 'Pendiente',
  ASSIGNED: 'Entrega asignada',
  ON_HOLD: 'En espera de reembolso',
  CANCELLED: 'Cancelada',
} as const;

function FinalView({ transaction }: { transaction: Transaction }) {
  const dispatch = useAppDispatch();
  const status = transaction.status as keyof typeof COPY;
  const approved = status === 'APPROVED';
  const onHold = transaction.delivery.status === 'ON_HOLD';
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  const message = approved
    ? onHold
      ? 'Tu pago se aprobó, pero el producto se agotó justo antes. Te devolveremos el dinero.'
      : 'Tu pedido quedó asignado para entrega.'
    : status === 'DECLINED'
      ? 'Tu banco no aprobó la transacción. No se realizó ningún cobro y el producto sigue disponible.'
      : status === 'VOIDED'
        ? 'La transacción fue anulada. No se realizó ningún cobro.'
        : 'Hubo un problema con el sistema de pagos. No se realizó ningún cobro; puedes intentarlo de nuevo.';

  return (
    <main
      className={`result result--${approved ? 'ok' : 'bad'}`}
      aria-labelledby="result-title"
    >
      <header className="result__bar">Molienda</header>
      <div className="result__body">
        <span className="result__icon" aria-hidden="true">
          {COPY[status].icon}
        </span>
        <h1
          id="result-title"
          className="result__title"
          tabIndex={-1}
          ref={titleRef}
        >
          {COPY[status].title}
        </h1>
        <p className="result__text">{message}</p>
        {transaction.statusMessage && !approved && (
          <p className="result__reason">Motivo: {transaction.statusMessage}</p>
        )}
        <dl className="receipt receipt--card">
          <div className="receipt__row">
            <dt>Referencia</dt>
            <dd className="mono">{transaction.reference}</dd>
          </div>
          {approved && (
            <div className="receipt__row">
              <dt>Total pagado</dt>
              <dd className="mono">
                {formatCOP(transaction.amounts.totalAmountInCents)}
              </dd>
            </div>
          )}
          {card(transaction) && (
            <div className="receipt__row">
              <dt>Tarjeta</dt>
              <dd className="mono">{card(transaction)}</dd>
            </div>
          )}
          {approved && (
            <div className="receipt__row">
              <dt>Entrega</dt>
              <dd>{transaction.delivery.addressLine}</dd>
            </div>
          )}
          <div className="receipt__row">
            <dt>Estado</dt>
            <dd>
              {approved
                ? DELIVERY_LABEL[transaction.delivery.status]
                : status === 'DECLINED'
                  ? 'Rechazado'
                  : status === 'VOIDED'
                    ? 'Anulado'
                    : 'Error'}
            </dd>
          </div>
        </dl>
      </div>
      <div className="result__actions">
        {!approved && (
          <Button block onClick={() => dispatch(retryWithAnotherCard())}>
            Intentar con otra tarjeta
          </Button>
        )}
        <Button
          block
          variant={approved ? 'primary' : 'secondary'}
          onClick={() => void dispatch(finishCheckout())}
        >
          Volver al producto
        </Button>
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
