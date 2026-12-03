import { useCallback } from 'react';
import { useT } from '../../i18n';
import { useAppDispatch } from '../../store';
import { confirmationDismissed } from '../../store/checkoutSlice';
import { Toast } from '../ui/Toast';

/** «Compra confirmada» con el stock nuevo, al volver al producto tras un pago aprobado. */
export function PurchaseToast({ stock }: { stock: number }) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const dismiss = useCallback(
    () => dispatch(confirmationDismissed()),
    [dispatch],
  );
  return (
    <Toast
      title={t('product.confirmed')}
      message={
        stock <= 0
          ? t('product.stockSoldOut')
          : t('product.stockLeft', { count: stock })
      }
      onDismiss={dismiss}
    />
  );
}
