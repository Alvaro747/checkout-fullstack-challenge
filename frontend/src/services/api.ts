import type {
  CheckoutConfig,
  CreateTransactionBody,
  Department,
  ErrorCode,
  PayTransactionBody,
  Product,
  Stock,
  Transaction,
} from '../types';
import { ApiError } from './apiError';

/** Misma ruta en desarrollo (proxy de Vite) y en producción (CloudFront): nunca hay CORS. */
export const API_BASE = '/api/v1';

interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR');
  }

  const body = (await response.json().catch(() => null)) as
    T | ErrorBody | null;
  if (response.ok && body !== null) return body as T;

  const error = (body as ErrorBody | null)?.error;
  const retryAfter = Number(response.headers.get('Retry-After'));
  throw new ApiError(
    (error?.code as ErrorCode | undefined) ?? 'INTERNAL_ERROR',
    error?.message,
    response.status,
    error?.details,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  );
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

const id = (value: string) => encodeURIComponent(value);

export const api = {
  getProducts: () => request<Product[]>('/products'),
  getProduct: (productId: string) =>
    request<Product>(`/products/${id(productId)}`),
  getStock: (productId: string) =>
    request<Stock>(`/products/${id(productId)}/stock`),
  getCheckoutConfig: () => request<CheckoutConfig>('/checkout/config'),
  getLocations: () => request<Department[]>('/locations'),
  createTransaction: (body: CreateTransactionBody) =>
    post<Transaction>('/transactions', body),
  payTransaction: (transactionId: string, body: PayTransactionBody) =>
    post<Transaction>(`/transactions/${id(transactionId)}/payment`, body),
  getTransaction: (transactionId: string) =>
    request<Transaction>(`/transactions/${id(transactionId)}`),
};
