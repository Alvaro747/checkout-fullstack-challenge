import { useT } from '../../i18n';

export const LOW_STOCK = 3;

export function StockChip({
  stock,
  highlight = false,
}: {
  stock: number;
  highlight?: boolean;
}) {
  const { t } = useT();
  const kind = stock <= 0 ? 'out' : stock <= LOW_STOCK ? 'low' : 'ok';
  const text =
    kind === 'out'
      ? t('stock.out')
      : t(kind === 'low' ? 'stock.low' : 'stock.available', { count: stock });
  return (
    <span
      className={`chip chip--${kind}${highlight ? ' chip--flash' : ''}`}
      data-testid="stock"
    >
      {text}
    </span>
  );
}
