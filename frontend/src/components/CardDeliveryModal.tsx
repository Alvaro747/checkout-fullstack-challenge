import { useCallback, useRef } from 'react';
import {
  checkoutClosed,
  errorDismissed,
  stepChanged,
} from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { CardForm } from './CardForm';
import { DeliveryForm } from './DeliveryForm';
import { Banner } from './ui/Banner';
import { useFocusTrap } from './ui/useFocusTrap';

/** Modal (bottom sheet en móvil, diálogo centrado en escritorio) con los pasos Tarjeta y Entrega. */
export function CardDeliveryModal() {
  const dispatch = useAppDispatch();
  const { step, card, error } = useAppSelector((state) => state.checkout);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => dispatch(checkoutClosed()), [dispatch]);
  useFocusTrap(ref, close);

  const onDelivery = step === 'DELIVERY';

  return (
    <div className="overlay" onClick={close}>
      <div
        ref={ref}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="sheet__grip" aria-hidden="true" />
        <div className="sheet__header">
          {onDelivery ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => dispatch(stepChanged('CARD'))}
            >
              ‹ Tarjeta
            </button>
          ) : (
            <span />
          )}
          <h2 id="sheet-title" className="sheet__title">
            Pago con tarjeta
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Cerrar"
            onClick={close}
          >
            ✕
          </button>
        </div>

        <ol className="steps" aria-label="Pasos">
          <li
            className={`steps__item${onDelivery ? ' steps__item--done' : ' steps__item--current'}`}
          >
            1 · Tarjeta{onDelivery && card ? ' ✓' : ''}
          </li>
          <li
            className={`steps__item${onDelivery ? ' steps__item--current' : ''}`}
          >
            2 · Entrega
          </li>
        </ol>

        {error && (
          <Banner onDismiss={() => dispatch(errorDismissed())}>
            {error.message}
          </Banner>
        )}

        {onDelivery ? <DeliveryForm /> : <CardForm />}
      </div>
    </div>
  );
}
