import { useT } from '../../i18n';
import { errorMessage } from '../../i18n/errors';
import { useAppDispatch } from '../../store';
import { errorDismissed } from '../../store/checkoutSlice';
import type { AppError } from '../../types';
import { Banner } from '../ui/Banner';

const RETRYABLE = new Set<AppError['code']>([
  'PAYMENT_GATEWAY_UNAVAILABLE',
  'NETWORK_ERROR',
]);

/** Error que devolvió el checkout al producto; ofrece reintentar si fue de red o de la pasarela. */
export function CheckoutErrorBanner({
  error,
  onRetry,
}: {
  error: AppError;
  onRetry: () => void;
}) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  return (
    <Banner
      onDismiss={() => dispatch(errorDismissed())}
      action={
        RETRYABLE.has(error.code)
          ? { label: t('common.retry'), onClick: onRetry }
          : undefined
      }
    >
      {errorMessage(t, error)}
    </Banner>
  );
}
