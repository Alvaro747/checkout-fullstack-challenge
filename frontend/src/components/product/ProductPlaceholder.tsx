import { Link } from 'react-router';
import { useT } from '../../i18n';
import { errorMessage } from '../../i18n/errors';
import { useAppDispatch, useAppSelector } from '../../store';
import { fetchProduct } from '../../store/productsSlice';
import { AppHeader } from '../ui/AppHeader';
import { Banner } from '../ui/Banner';

/** Mientras carga el producto, o si no se pudo cargar (con reintento si fue la red). */
export function ProductPlaceholder({ productId }: { productId: string }) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const { detailStatus, detailError } = useAppSelector(
    (state) => state.products,
  );
  const notFound = detailError?.code === 'PRODUCT_NOT_FOUND';

  return (
    <div className="page">
      <AppHeader back />
      <main className="product product--empty">
        {detailStatus === 'failed' ? (
          <>
            <Banner
              action={
                notFound
                  ? undefined
                  : {
                      label: t('common.retry'),
                      onClick: () => void dispatch(fetchProduct(productId)),
                    }
              }
            >
              {detailError && errorMessage(t, detailError)}
            </Banner>
            <Link to="/" className="link">
              {t('catalog.link')}
            </Link>
          </>
        ) : (
          <div
            className="product__skeleton"
            aria-busy="true"
            aria-label={t('product.loading')}
          />
        )}
      </main>
    </div>
  );
}
