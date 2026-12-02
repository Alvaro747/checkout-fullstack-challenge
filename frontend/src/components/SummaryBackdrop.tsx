import { useCallback, useRef } from 'react';
import { errorDismissed, payOrder, stepChanged } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { placeLabel } from '../utils/delivery';
import { formatCOP, orderTotals } from '../utils/money';
import type { Product } from '../types';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { useFocusTrap } from './ui/useFocusTrap';

/**
 * Backdrop de Material Design: la capa trasera muestra el contexto (qué, con qué tarjeta y adónde)
 * y la capa frontal, anclada abajo, el recibo con el botón de pago.
 */
export function SummaryBackdrop({ product }: { product: Product }) {
  const dispatch = useAppDispatch();
  const { quantity, card, delivery, config, busy, error } = useAppSelector(
    (s) => s.checkout,
  );
  const ref = useRef<HTMLDivElement>(null);
  const edit = useCallback(() => dispatch(stepChanged('DELIVERY')), [dispatch]);
  useFocusTrap(ref, busy ? undefined : edit);

  if (!config || !card) return null;
  const totals = orderTotals(product.priceInCents, quantity, config.fees);
  const retryAfter = error?.retryAfterSeconds;

  return (
    <div
      ref={ref}
      className="backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-title"
      tabIndex={-1}
    >
      <section className="backdrop__back">
        <div className="backdrop__bar">
          <button
            type="button"
            className="link-btn link-btn--light"
            onClick={edit}
            disabled={busy}
          >
            ‹ Editar datos
          </button>
          <h2 id="summary-title" className="backdrop__title">
            Resumen
          </h2>
        </div>
        <ul className="context">
          <li className="context__row">
            <img
              className="context__thumb"
              src={product.imageUrl}
              alt=""
              width={44}
              height={44}
            />
            <span>
              <strong>{product.name}</strong>
              <small>Cantidad: {quantity}</small>
            </span>
          </li>
          <li className="context__row">
            <span className="context__icon context__icon--card">
              <CardBrandLogo brand={card.brand} size="sm" />
            </span>
            <span>
              <strong className="mono">
                {card.brand ?? 'Tarjeta'} •••• {card.lastFour}
              </strong>
              <small>
                {card.installments}{' '}
                {card.installments === 1 ? 'cuota' : 'cuotas'}
              </small>
            </span>
          </li>
          <li className="context__row">
            <span className="context__icon" aria-hidden="true">
              ⌂
            </span>
            <span>
              <strong>{delivery.addressLine}</strong>
              <small>{placeLabel(delivery.city, delivery.region)}</small>
            </span>
          </li>
        </ul>
      </section>

      <section className="backdrop__front" aria-label="Tu pedido">
        <h3 className="receipt__title">Tu pedido</h3>
        <dl className="receipt">
          <div className="receipt__row">
            <dt>Producto × {quantity}</dt>
            <dd className="mono">{formatCOP(totals.productAmountInCents)}</dd>
          </div>
          <div className="receipt__row">
            <dt>Tarifa base</dt>
            <dd className="mono">{formatCOP(totals.baseFeeInCents)}</dd>
          </div>
          <div className="receipt__row">
            <dt>Envío</dt>
            <dd className="mono">{formatCOP(totals.deliveryFeeInCents)}</dd>
          </div>
          <div className="receipt__row receipt__row--total">
            <dt>
              Total <small>{config.currency}</small>
            </dt>
            <dd className="mono">{formatCOP(totals.totalAmountInCents)}</dd>
          </div>
        </dl>

        {error && (
          <Banner
            onDismiss={() => dispatch(errorDismissed())}
            action={
              error.code === 'TOO_MANY_REQUESTS'
                ? undefined
                : {
                    label: 'Reintentar',
                    onClick: () => void dispatch(payOrder()),
                  }
            }
          >
            {error.message}
            {retryAfter ? ` Intenta de nuevo en ${retryAfter} s.` : ''}
          </Banner>
        )}

        <Button block loading={busy} onClick={() => void dispatch(payOrder())}>
          {busy
            ? 'Enviando pago…'
            : `Pagar ${formatCOP(totals.totalAmountInCents)}`}
        </Button>
        <p className="receipt__note">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path
              d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z"
              fill="currentColor"
            />
          </svg>
          Tus datos de tarjeta no pasan por nuestros servidores
        </p>
      </section>
    </div>
  );
}
