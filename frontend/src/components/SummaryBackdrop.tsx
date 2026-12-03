import { useCallback, useRef } from 'react';
import { errorDismissed, stepChanged } from '../store/checkoutSlice';
import { payOrder } from '../store/checkoutThunks';
import { useT } from '../i18n';
import { errorMessage } from '../i18n/errors';
import { useAppDispatch, useAppSelector } from '../store';
import { formatCOP, orderTotals } from '../utils/money';
import type { Product } from '../types';
import { Banner } from './ui/Banner';
import { Button } from './ui/Button';
import { OrderReceipt } from './summary/OrderReceipt';
import { SummaryContext } from './summary/SummaryContext';
import { useFocusTrap } from './ui/useFocusTrap';

/**
 * Backdrop de Material Design: la capa trasera muestra el contexto (qué, con qué tarjeta y adónde)
 * y la capa frontal, anclada abajo, el recibo con el botón de pago.
 */
export function SummaryBackdrop({ product }: { product: Product }) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const { quantity, card, delivery, config, busy, error } = useAppSelector(
    (s) => s.checkout,
  );
  const ref = useRef<HTMLDivElement>(null);
  const edit = useCallback(() => dispatch(stepChanged('DELIVERY')), [dispatch]);
  useFocusTrap(ref, busy ? undefined : edit);

  if (!config || !card) return null;
  const totals = orderTotals(product.priceInCents, quantity, config.fees);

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
            {t('summary.edit')}
          </button>
          <h2 id="summary-title" className="backdrop__title">
            {t('summary.title')}
          </h2>
        </div>
        <SummaryContext
          product={product}
          quantity={quantity}
          card={card}
          delivery={delivery}
        />
      </section>

      <section className="backdrop__front" aria-label={t('summary.order')}>
        <h3 className="receipt__title">{t('summary.order')}</h3>
        <OrderReceipt
          totals={totals}
          quantity={quantity}
          currency={config.currency}
        />

        {error && (
          <Banner
            onDismiss={() => dispatch(errorDismissed())}
            action={
              error.code === 'TOO_MANY_REQUESTS'
                ? undefined
                : {
                    label: t('common.retry'),
                    onClick: () => void dispatch(payOrder()),
                  }
            }
          >
            {errorMessage(t, error)}
          </Banner>
        )}

        <Button block loading={busy} onClick={() => void dispatch(payOrder())}>
          {busy
            ? t('summary.sending')
            : t('summary.pay', {
                amount: formatCOP(totals.totalAmountInCents),
              })}
        </Button>
        <p className="receipt__note">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path
              d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z"
              fill="currentColor"
            />
          </svg>
          {t('summary.safe')}
        </p>
      </section>
    </div>
  );
}
