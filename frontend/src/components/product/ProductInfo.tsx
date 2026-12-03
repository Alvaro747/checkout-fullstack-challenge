import type { Product } from '../../types';
import { formatCOP } from '../../utils/money';
import { StockChip } from '../ui/StockChip';

/** Imagen, nombre, descripción, precio y stock del producto. */
export function ProductInfo({
  product,
  highlightStock,
}: {
  product: Product;
  highlightStock: boolean;
}) {
  return (
    <>
      <div className="product__media">
        <img
          src={product.imageUrl}
          alt={product.name}
          width={480}
          height={360}
        />
      </div>
      <div className="product__info">
        <h1 className="display product__name">{product.name}</h1>
        <p className="product__description">{product.description}</p>
        <div className="product__price-row">
          <span className="product__price mono">
            {formatCOP(product.priceInCents)}
          </span>
          <StockChip stock={product.stock} highlight={highlightStock} />
        </div>
      </div>
    </>
  );
}
