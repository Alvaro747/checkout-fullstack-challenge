import { useT } from '../i18n';
import { errorMessage } from '../i18n/errors';
import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { fetchProducts } from '../store/productsSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { formatCOP } from '../utils/money';
import { AppHeader } from '../components/ui/AppHeader';
import { Banner } from '../components/ui/Banner';
import { StockChip } from '../components/ui/StockChip';

export function CatalogPage() {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const { items, listStatus, listError } = useAppSelector(
    (state) => state.products,
  );
  const { step, productId } = useAppSelector((state) => state.checkout);

  useEffect(() => {
    void dispatch(fetchProducts());
  }, [dispatch]);

  // Hay un checkout en curso (p. ej. tras recargar): se retoma en su producto.
  if (step !== 'PRODUCT' && productId)
    return <Navigate to={`/products/${productId}`} replace />;

  return (
    <div className="page">
      <AppHeader />
      <main className="catalog">
        <div className="catalog__intro">
          <h1 className="display">{t('catalog.title')}</h1>
          <p className="muted">
            {t('catalog.subtitle', { count: items.length || 5 })}
          </p>
        </div>

        {listError && (
          <Banner
            action={{
              label: t('common.retry'),
              onClick: () => void dispatch(fetchProducts()),
            }}
          >
            {errorMessage(t, listError)}
          </Banner>
        )}

        {listStatus === 'loading' && items.length === 0 ? (
          <ul
            className="catalog__grid"
            aria-busy="true"
            aria-label={t('catalog.loading')}
          >
            {[0, 1, 2, 3, 4].map((n) => (
              <li
                key={n}
                className={`tile tile--skeleton${n === 0 ? ' tile--featured' : ''}`}
              />
            ))}
          </ul>
        ) : (
          <ul className="catalog__grid">
            {items.map((product, index) => (
              <li
                key={product.id}
                className={`tile${index === 0 ? ' tile--featured' : ''}`}
              >
                <Link to={`/products/${product.id}`} className="tile__link">
                  <span className="tile__media">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      width={480}
                      height={360}
                      loading={index < 3 ? 'eager' : 'lazy'}
                    />
                    {index === 0 && (
                      <span className="tile__badge">
                        {t('catalog.bestSeller')}
                      </span>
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
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
