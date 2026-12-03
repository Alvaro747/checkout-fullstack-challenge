import { Link } from 'react-router';
import { useT } from '../../i18n';
import type { Product } from '../../types';
import { formatCOP } from '../../utils/money';
import { StockChip } from '../ui/StockChip';

/** Un producto del catálogo. El primero se destaca (ocupa más columnas) y carga antes. */
export function ProductTile({
  product,
  featured,
  eager,
}: {
  product: Product;
  featured: boolean;
  eager: boolean;
}) {
  const { t } = useT();
  return (
    <li className={`tile${featured ? ' tile--featured' : ''}`}>
      <Link to={`/products/${product.id}`} className="tile__link">
        <span className="tile__media">
          <img
            src={product.imageUrl}
            alt={product.name}
            width={480}
            height={360}
            loading={eager ? 'eager' : 'lazy'}
          />
          {featured && (
            <span className="tile__badge">{t('catalog.bestSeller')}</span>
          )}
        </span>
        <span className="tile__body">
          <span className="tile__name">{product.name}</span>
          <span className="tile__price mono">
            {formatCOP(product.priceInCents)}
          </span>
          <StockChip stock={product.stock} />
        </span>
      </Link>
    </li>
  );
}
