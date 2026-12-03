import type { MessageKey } from '../i18n';
import type { AppError, CheckoutConfig, Transaction } from '../types';
import type { CardBrand } from '../utils/card';
import { EMPTY_DELIVERY, type DeliveryForm } from '../utils/delivery';

/** PRODUCT → CARD → DELIVERY → SUMMARY → RESULT → PRODUCT */
export type CheckoutStep =
  'PRODUCT' | 'CARD' | 'DELIVERY' | 'SUMMARY' | 'RESULT';

/** Lo único que queda de la tarjeta tras tokenizarla. */
export interface CardSummary {
  brand: CardBrand | null;
  lastFour: string;
  installments: number;
}

export interface CheckoutState {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  delivery: DeliveryForm;
  card: CardSummary | null;
  /** Solo en memoria: nunca se persiste (ver store/persistence.ts). */
  cardToken: string | null;
  /** Solo en memoria: los tokens de aceptación se piden de nuevo en cada sesión. */
  config: CheckoutConfig | null;
  transaction: Transaction | null;
  busy: boolean;
  error: AppError | null;
  /** Claves de texto (i18n): la interfaz las traduce al idioma actual. */
  cardError: MessageKey | null;
  notice: MessageKey | null;
  pollTimedOut: boolean;
  /** Compra aprobada recién cerrada: la página de producto muestra el aviso con el stock nuevo. */
  confirmation: { productId: string; reference: string } | null;
}

export const initialCheckoutState: CheckoutState = {
  step: 'PRODUCT',
  productId: null,
  quantity: 1,
  delivery: EMPTY_DELIVERY,
  card: null,
  cardToken: null,
  config: null,
  transaction: null,
  busy: false,
  error: null,
  cardError: null,
  notice: null,
  pollTimedOut: false,
  confirmation: null,
};
