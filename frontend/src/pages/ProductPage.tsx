import { useT } from '../i18n';
import { errorMessage } from '../i18n/errors';
import { useCallback, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import {
  confirmationDismissed,
  errorDismissed,
  quantityChanged,
} from '../store/checkoutSlice';
import { loadConfig, openCheckout } from '../store/checkoutThunks';
import { fetchProduct } from '../store/productsSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { formatCOP } from '../utils/money';
import { CardDeliveryModal } from '../components/CardDeliveryModal';
import { ResultScreen } from '../components/ResultScreen';
import { SummaryBackdrop } from '../components/SummaryBackdrop';
import { AppHeader } from '../components/ui/AppHeader';
import { Banner } from '../components/ui/Banner';
import { Button } from '../components/ui/Button';
import { QuantitySelector } from '../components/ui/QuantitySelector';
import { StockChip } from '../components/ui/StockChip';
import { Toast } from '../components/ui/Toast';

const MAX_PER_ORDER = 10;

export function ProductPage() {
  const { id = '' } = useParams();
  const dispatch = useAppDispatch();
  const { t } = useT();
  const product = useAppSelector((state) => state.products.byId[id]);
  const { detailStatus, detailError } = useAppSelector(
    (state) => state.products,
  );
  const checkout = useAppSelector((state) => state.checkout);
  const { step, busy, error, confirmation, config } = checkout;
  const ownsCheckout = checkout.productId === id;
  const quantity = ownsCheckout ? checkout.quantity : 1;

  useEffect(() => {
    void dispatch(fetchProduct(id));
  }, [dispatch, id]);

  // Recarga con el modal o el resumen abiertos: la configuración no se persiste.
  const needsConfig =
    ownsCheckout && step !== 'PRODUCT' && step !== 'RESULT' && !config;
  useEffect(() => {
    if (needsConfig) void dispatch(loadConfig());
  }, [dispatch, needsConfig]);

  const dismissToast = useCallback(
    () => dispatch(confirmationDismissed()),
    [dispatch],
  );

  if (!product) {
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
                        onClick: () => void dispatch(fetchProduct(id)),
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

  if (ownsCheckout && step === 'RESULT') return <ResultScreen />;

  const max = Math.max(1, Math.min(product.stock, MAX_PER_ORDER));
  const soldOut = product.stock <= 0;
  const justBought = confirmation?.productId === product.id;

  return (
    <div className="page">
      {justBought && (
        <Toast
          title={t('product.confirmed')}
          message={
            soldOut
              ? t('product.stockSoldOut')
              : t('product.stockLeft', { count: product.stock })
          }
          onDismiss={dismissToast}
        />
      )}
      <AppHeader back />
      <main className="product">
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
            <StockChip stock={product.stock} highlight={justBought} />
          </div>
        </div>

        {error && ownsCheckout && step === 'PRODUCT' && (
          <Banner
            onDismiss={() => dispatch(errorDismissed())}
            action={
              error.code === 'PAYMENT_GATEWAY_UNAVAILABLE' ||
              error.code === 'NETWORK_ERROR'
                ? {
                    label: t('common.retry'),
                    onClick: () =>
                      void dispatch(openCheckout({ productId: id, quantity })),
                  }
                : undefined
            }
          >
            {errorMessage(t, error)}
          </Banner>
        )}

        {!soldOut && (
          <QuantitySelector
            value={Math.min(quantity, max)}
            max={max}
            onChange={(value) =>
              dispatch(quantityChanged({ productId: id, quantity: value }))
            }
          />
        )}

        <div className="paybar">
          <div className="paybar__total">
            <span className="muted">{t('product.subtotal')}</span>
            <span className="mono">
              {formatCOP(product.priceInCents * Math.min(quantity, max))}
            </span>
          </div>
          <Button
            block
            disabled={soldOut}
            loading={busy && step === 'PRODUCT'}
            onClick={() =>
              void dispatch(
                openCheckout({
                  productId: id,
                  quantity: Math.min(quantity, max),
                }),
              )
            }
          >
            {t(soldOut ? 'product.soldOut' : 'product.pay')}
          </Button>
        </div>
      </main>

      {ownsCheckout && (step === 'CARD' || step === 'DELIVERY') && config && (
        <CardDeliveryModal />
      )}
      {ownsCheckout && step === 'SUMMARY' && (
        <SummaryBackdrop product={product} />
      )}
    </div>
  );
}
