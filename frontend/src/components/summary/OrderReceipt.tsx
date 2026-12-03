import { useT } from '../../i18n';
import { formatCOP, type OrderTotals } from '../../utils/money';

interface OrderReceiptProps {
  totals: OrderTotals;
  quantity: number;
  currency: string;
}

/** Capa frontal del Backdrop: producto, tarifa base, envío y total. */
export function OrderReceipt({
  totals,
  quantity,
  currency,
}: OrderReceiptProps) {
  const { t } = useT();
  return (
    <dl className="receipt">
      <div className="receipt__row">
        <dt>{t('summary.product', { count: quantity })}</dt>
        <dd className="mono">{formatCOP(totals.productAmountInCents)}</dd>
      </div>
      <div className="receipt__row">
        <dt>{t('summary.baseFee')}</dt>
        <dd className="mono">{formatCOP(totals.baseFeeInCents)}</dd>
      </div>
      <div className="receipt__row">
        <dt>{t('summary.deliveryFee')}</dt>
        <dd className="mono">{formatCOP(totals.deliveryFeeInCents)}</dd>
      </div>
      <div className="receipt__row receipt__row--total">
        <dt>
          {t('summary.total')} <small>{currency}</small>
        </dt>
        <dd className="mono">{formatCOP(totals.totalAmountInCents)}</dd>
      </div>
    </dl>
  );
}
