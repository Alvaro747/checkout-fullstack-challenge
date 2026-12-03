import { useCallback, useRef } from 'react';
import {
  checkoutClosed,
  errorDismissed,
  stepChanged,
} from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { CardForm } from './CardForm';
import { DeliveryForm } from './DeliveryForm';
import { useT } from '../i18n';
import { errorMessage } from '../i18n/errors';
import { Banner } from './ui/Banner';
import { useFocusTrap } from './ui/useFocusTrap';

/** Modal (bottom sheet en móvil, diálogo centrado en escritorio) con los pasos Tarjeta y Entrega. */
export function CardDeliveryModal() {
  const dispatch = useAppDispatch();
  const { t } = useT();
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
              {t('checkout.backToCard')}
            </button>
          ) : (
            <span />
          )}
          <h2 id="sheet-title" className="sheet__title">
            {t('checkout.title')}
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('common.close')}
            onClick={close}
          >
            ✕
          </button>
        </div>

        <ol className="steps" aria-label={t('checkout.steps')}>
          <li
            className={`steps__item${onDelivery ? ' steps__item--done' : ' steps__item--current'}`}
          >
            {t('checkout.stepCard')}
            {onDelivery && card ? ' ✓' : ''}
          </li>
          <li
            className={`steps__item${onDelivery ? ' steps__item--current' : ''}`}
          >
            {t('checkout.stepDelivery')}
          </li>
        </ol>

        {error && (
          <Banner onDismiss={() => dispatch(errorDismissed())}>
            {errorMessage(t, error)}
          </Banner>
        )}

        {onDelivery ? <DeliveryForm /> : <CardForm />}
      </div>
    </div>
  );
}
