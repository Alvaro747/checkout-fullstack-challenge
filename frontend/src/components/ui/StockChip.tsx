export const LOW_STOCK = 3;

export function StockChip({
  stock,
  highlight = false,
}: {
  stock: number;
  highlight?: boolean;
}) {
  const kind = stock <= 0 ? 'out' : stock <= LOW_STOCK ? 'low' : 'ok';
  const text =
    kind === 'out'
      ? 'Agotado'
      : kind === 'low'
        ? `¡Quedan ${stock}!`
        : `${stock} disponibles`;
  return (
    <span
      className={`chip chip--${kind}${highlight ? ' chip--flash' : ''}`}
      data-testid="stock"
    >
      {text}
    </span>
  );
}
