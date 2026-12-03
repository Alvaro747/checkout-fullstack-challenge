import { useT } from '../../i18n';
import { formatCOP } from '../../utils/money';
import { Button } from '../ui/Button';

interface PayBarProps {
  subtotalInCents: number;
  soldOut: boolean;
  loading: boolean;
  onPay: () => void;
}

/** Subtotal y «Pagar con tarjeta de crédito», en la zona del pulgar. */
export function PayBar({
  subtotalInCents,
  soldOut,
  loading,
  onPay,
}: PayBarProps) {
  const { t } = useT();
  return (
    <div className="paybar">
      <div className="paybar__total">
        <span className="muted">{t('product.subtotal')}</span>
        <span className="mono">{formatCOP(subtotalInCents)}</span>
      </div>
      <Button block disabled={soldOut} loading={loading} onClick={onPay}>
        {t(soldOut ? 'product.soldOut' : 'product.pay')}
      </Button>
    </div>
  );
}
