import type {
  CheckoutConfig,
  Department,
  Product,
  Transaction,
} from '../types';

export const product: Product = {
  id: '6f1c1f1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f',
  sku: 'MOL-001',
  name: 'Molino manual cerámico',
  description: 'Muelas cerámicas ajustables.',
  imageUrl: '/images/products/molino-manual.webp',
  priceInCents: 18_990_000,
  currency: 'COP',
  stock: 12,
};

export const otherProduct: Product = {
  ...product,
  id: '7a2d2a2f-2c3b-4d4e-9f0a-1b2c3d4e5f60',
  sku: 'PRE-001',
  name: 'Prensa francesa 600 ml',
  stock: 2,
};

export const config: CheckoutConfig = {
  currency: 'COP',
  fees: { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 },
  publicKey: 'pub_test_123',
  cardTokenizationUrl: 'https://sandbox.example.com/v1/tokens/cards',
  acceptance: {
    acceptanceToken: 'acc_tok',
    acceptancePermalink: 'https://example.com/terminos.pdf',
    personalAuthToken: 'auth_tok',
    personalAuthPermalink: 'https://example.com/datos.pdf',
  },
};

export const transaction = (
  overrides: Partial<Transaction> = {},
): Transaction => ({
  id: 'b3c1d2e3-f4a5-4b6c-8d7e-9f0a1b2c3d4e',
  reference: 'TX-8F2K91AB',
  status: 'PENDING',
  statusMessage: null,
  paymentStarted: false,
  productId: product.id,
  customerId: 'c1',
  quantity: 1,
  amounts: {
    productAmountInCents: 18_990_000,
    baseFeeInCents: 300_000,
    deliveryFeeInCents: 1_000_000,
    totalAmountInCents: 20_290_000,
    currency: 'COP',
  },
  card: null,
  delivery: {
    id: 'd1',
    status: 'PENDING',
    statusReason: null,
    addressLine: 'Cl. 10 #5-20, apto 301',
    city: 'Medellín',
    region: 'Antioquia',
  },
  createdAt: '2026-12-02T15:00:00.000Z',
  finalizedAt: null,
  ...overrides,
});

export const delivery = {
  fullName: 'Ana Gómez',
  email: 'ana@correo.co',
  phoneNumber: '300 123 4567',
  addressLine: 'Cl. 10 #5-20, apto 301',
  city: 'Medellín',
  region: 'Antioquia',
  acceptTerms: true,
  acceptPersonalData: true,
};

/** Respuesta mínima de fetch para los tests (jsdom no trae Response). */
export const jsonResponse = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () =>
      body === undefined
        ? Promise.reject(new Error('no json'))
        : Promise.resolve(body),
    headers: { get: (name: string) => headers[name] ?? null },
  }) as unknown as Response;

/** Subconjunto de la DIVIPOLA para los tests. */
export const departments: Department[] = [
  {
    code: '05',
    name: 'Antioquia',
    cities: [
      { code: '05001', name: 'Medellín' },
      { code: '05266', name: 'Envigado' },
    ],
  },
  {
    code: '11',
    name: 'Bogotá, D.C.',
    cities: [{ code: '11001', name: 'Bogotá, D.C.' }],
  },
  {
    code: '76',
    name: 'Valle del Cauca',
    cities: [{ code: '76001', name: 'Cali' }],
  },
];
