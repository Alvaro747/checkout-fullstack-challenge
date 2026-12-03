import { useT } from '../i18n';
import { errorMessage } from '../i18n/errors';
import { useEffect } from 'react';
import { Navigate } from 'react-router';
import { fetchProducts } from '../store/productsSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { AppHeader } from '../components/ui/AppHeader';
import { Banner } from '../components/ui/Banner';
import { ProductTile } from '../components/catalog/ProductTile';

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
              <ProductTile
                key={product.id}
                product={product}
                featured={index === 0}
                eager={index < 3}
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
