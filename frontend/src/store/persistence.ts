import { EMPTY_DELIVERY } from '../utils/delivery';
import {
  initialCheckoutState,
  type CheckoutState,
  type CheckoutStep,
} from './checkoutState';

export const STORAGE_KEY = 'molienda.checkout.v1';

/**
 * Lo que se guarda para retomar tras recargar, en sessionStorage: sobrevive a la recarga y se
 * borra al cerrar la pestaña, así los datos de entrega no quedan en el navegador.
 * Nunca se guardan el número de la tarjeta, el CVC, el token de la tarjeta ni los tokens de aceptación.
 * (Si la pestaña se cierra durante el pago, la compra igual termina: la cierra el servidor.)
 */
export type PersistedCheckout = Pick<
  CheckoutState,
  'step' | 'productId' | 'quantity' | 'delivery' | 'card' | 'transaction'
>;

const STEPS: CheckoutStep[] = [
  'PRODUCT',
  'CARD',
  'DELIVERY',
  'SUMMARY',
  'RESULT',
];

export function toPersisted(state: CheckoutState): PersistedCheckout {
  const { step, productId, quantity, delivery, card, transaction } = state;
  return { step, productId, quantity, delivery, card, transaction };
}

/**
 * Restaura el checkout tras recargar. El token de la tarjeta se perdió (vive en memoria),
 * así que cualquier paso antes del pago vuelve a la tarjeta con la entrega ya llena.
 */
export function restore(saved: unknown): CheckoutState | undefined {
  if (!saved || typeof saved !== 'object') return undefined;
  const data = saved as Partial<PersistedCheckout>;
  if (
    !data.step ||
    !STEPS.includes(data.step) ||
    typeof data.productId !== 'string'
  ) {
    return undefined;
  }

  const state: CheckoutState = {
    ...initialCheckoutState,
    productId: data.productId,
    quantity:
      Number.isInteger(data.quantity) && data.quantity! > 0
        ? data.quantity!
        : 1,
    delivery: { ...EMPTY_DELIVERY, ...data.delivery },
    transaction: data.transaction ?? null,
  };

  if (data.step === 'RESULT') {
    return state.transaction
      ? { ...state, step: 'RESULT', card: data.card ?? null }
      : state;
  }
  if (data.step === 'PRODUCT') return state;
  return {
    ...state,
    step: 'CARD',
    notice: data.step === 'CARD' ? null : 'checkout.reenterCard',
  };
}

export function loadCheckout(
  storage: Storage | undefined = globalThis.sessionStorage,
) {
  try {
    // Versiones anteriores guardaban el checkout en localStorage: se borra.
    globalThis.localStorage?.removeItem(STORAGE_KEY);
    const raw = storage?.getItem(STORAGE_KEY);
    return raw ? restore(JSON.parse(raw)) : undefined;
  } catch {
    return undefined;
  }
}

export function saveCheckout(
  state: CheckoutState,
  storage: Storage | undefined = globalThis.sessionStorage,
): void {
  try {
    if (state.step === 'PRODUCT' && !state.transaction && !state.productId) {
      storage?.removeItem(STORAGE_KEY);
    } else {
      storage?.setItem(STORAGE_KEY, JSON.stringify(toPersisted(state)));
    }
  } catch {
    // Almacenamiento lleno o bloqueado (modo privado): la app sigue funcionando sin persistir.
  }
}
