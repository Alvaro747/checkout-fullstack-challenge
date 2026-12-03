import { useEffect } from 'react';
import { useParams } from 'react-router';
import { CardDeliveryModal } from '../components/CardDeliveryModal';
import { CheckoutErrorBanner } from '../components/product/CheckoutErrorBanner';
import { PayBar } from '../components/product/PayBar';
import { ProductInfo } from '../components/product/ProductInfo';
import { ProductPlaceholder } from '../components/product/ProductPlaceholder';
import { PurchaseToast } from '../components/product/PurchaseToast';
import { ResultScreen } from '../components/ResultScreen';
import { SummaryBackdrop } from '../components/SummaryBackdrop';
import { AppHeader } from '../components/ui/AppHeader';
import { QuantitySelector } from '../components/ui/QuantitySelector';
import { useAppDispatch, useAppSelector } from '../store';
import { quantityChanged } from '../store/checkoutSlice';
import { loadConfig, openCheckout } from '../store/checkoutThunks';
import { fetchProduct } from '../store/productsSlice';

const MAX_PER_ORDER = 10;

/** /products/:id: el producto y, encima, el paso del checkout en el que va el cliente. */
export function ProductPage() {
  const { id = '' } = useParams();
  const dispatch = useAppDispatch();
  const product = useAppSelector((state) => state.products.byId[id]);
  const checkout = useAppSelector((state) => state.checkout);
  const { step, busy, error, confirmation, config } = checkout;
  const ownsCheckout = checkout.productId === id;

  useEffect(() => {
    void dispatch(fetchProduct(id));
  }, [dispatch, id]);

  // Recarga con el modal o el resumen abiertos: la configuración no se persiste.
  const needsConfig =
    ownsCheckout && step !== 'PRODUCT' && step !== 'RESULT' && !config;
  useEffect(() => {
    if (needsConfig) void dispatch(loadConfig());
  }, [dispatch, needsConfig]);

  if (!product) return <ProductPlaceholder productId={id} />;
  if (ownsCheckout && step === 'RESULT') return <ResultScreen />;

  const max = Math.max(1, Math.min(product.stock, MAX_PER_ORDER));
  const quantity = Math.min(ownsCheckout ? checkout.quantity : 1, max);
  const soldOut = product.stock <= 0;
  const justBought = confirmation?.productId === product.id;
  const pay = () => void dispatch(openCheckout({ productId: id, quantity }));

  return (
    <div className="page">
      {justBought && <PurchaseToast stock={product.stock} />}
      <AppHeader back />
      <main className="product">
        <ProductInfo product={product} highlightStock={justBought} />
        {error && ownsCheckout && step === 'PRODUCT' && (
          <CheckoutErrorBanner error={error} onRetry={pay} />
        )}
        {!soldOut && (
          <QuantitySelector
            value={quantity}
            max={max}
            onChange={(value) =>
              dispatch(quantityChanged({ productId: id, quantity: value }))
            }
          />
        )}
        <PayBar
          subtotalInCents={product.priceInCents * quantity}
          soldOut={soldOut}
          loading={busy && step === 'PRODUCT'}
          onPay={pay}
        />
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
