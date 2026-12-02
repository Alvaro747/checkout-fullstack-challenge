import {
  parseExpiry,
  digitsOnly,
  type CardBrand,
  type CardForm,
} from '../utils/card';
import { ApiError, FRIENDLY_MESSAGES } from './api';

export interface CardToken {
  token: string;
  brand: CardBrand | null;
  lastFour: string;
}

interface TokenResponse {
  data?: { id?: string; brand?: string; last_four?: string };
  error?: { type?: string; messages?: Record<string, string[] | string> };
}

const REJECTED =
  'La pasarela no aceptó esta tarjeta. Revisa los datos o usa otra tarjeta.';

/**
 * Envía la tarjeta directo del navegador a la pasarela, con la llave pública, y devuelve un token.
 * Así el número y el CVC nunca pasan por nuestra API ni se guardan en ningún lado.
 */
export async function tokenizeCard(
  target: { url: string; publicKey: string },
  card: CardForm,
): Promise<CardToken> {
  const expiry = parseExpiry(card.expiry);
  let response: Response;
  try {
    response = await fetch(target.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${target.publicKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        number: digitsOnly(card.number),
        cvc: card.cvc,
        exp_month: expiry?.month,
        exp_year: expiry?.year,
        card_holder: card.holder.trim().replace(/\s+/g, ' '),
      }),
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', FRIENDLY_MESSAGES.NETWORK_ERROR!);
  }

  const body = (await response
    .json()
    .catch(() => null)) as TokenResponse | null;
  const data = body?.data;
  if (response.ok && data?.id) {
    const brand = data.brand?.toUpperCase();
    return {
      token: data.id,
      brand: brand === 'VISA' || brand === 'MASTERCARD' ? brand : null,
      lastFour: data.last_four ?? digitsOnly(card.number).slice(-4),
    };
  }
  if (response.status >= 500 || response.status === 0) {
    throw new ApiError(
      'PAYMENT_GATEWAY_UNAVAILABLE',
      FRIENDLY_MESSAGES.PAYMENT_GATEWAY_UNAVAILABLE!,
    );
  }
  throw new ApiError('CARD_TOKENIZATION_FAILED', REJECTED, response.status);
}
