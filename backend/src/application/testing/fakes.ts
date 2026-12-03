import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import { DomainError, persistenceError } from '../../domain/errors';
import { Customer } from '../../domain/customer';
import { deliveryOutcome } from '../../domain/delivery';
import { Product } from '../../domain/product';
import { FinalTransactionStatus, Transaction } from '../../domain/transaction';
import type {
  Acceptance,
  ChargeRequest,
  PaymentGateway,
  PaymentResult,
} from '../../domain/payment-gateway';
import type { ReferenceGenerator } from '../../domain/reference-generator';
import type {
  CustomerRepository,
  DeliveryRepository,
  NewCustomer,
  NewTransaction,
  ProductRepository,
  TransactionRepository,
} from '../../domain/repositories';

/**
 * Dobles en memoria de los puertos, solo para tests. Implementan las mismas reglas que los
 * adaptadores reales (stock condicional, finalize idempotente, reserva atómica del cobro),
 * así los casos de uso se prueban sin base de datos ni red.
 */

let sequence = 0;
const nextId = () =>
  `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`;

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: nextId(),
  sku: 'MOL-CER-01',
  name: 'Molino manual cerámico',
  description: 'Muelas cerámicas.',
  imageUrl: '/images/products/molino-manual.webp',
  priceInCents: 18_990_000,
  currency: 'COP',
  stock: 12,
  ...overrides,
});

export class InMemoryStore {
  products = new Map<string, Product>();
  customers = new Map<string, Customer>();
  transactions = new Map<string, Transaction>();
  failing = false;

  withProducts(...products: Product[]): this {
    products.forEach((p) => this.products.set(p.id, { ...p }));
    return this;
  }

  guard<T>(operation: string, run: () => T): ResultAsync<T, DomainError> {
    return this.failing
      ? errAsync(persistenceError(operation))
      : okAsync(run());
  }
}

export class InMemoryProducts implements ProductRepository {
  constructor(private readonly store: InMemoryStore) {}

  findAll() {
    return this.store.guard('products.findAll', () => [
      ...this.store.products.values(),
    ]);
  }

  findById(id: string) {
    return this.store.guard(
      'products.findById',
      () => this.store.products.get(id) ?? null,
    );
  }
}

export class InMemoryCustomers implements CustomerRepository {
  constructor(private readonly store: InMemoryStore) {}

  findOrCreate(data: NewCustomer) {
    return this.store.guard('customers.findOrCreate', () => {
      const existing = [...this.store.customers.values()].find(
        (c) => c.email === data.email,
      );
      if (existing) return existing;
      const customer = { id: nextId(), ...data };
      this.store.customers.set(customer.id, customer);
      return customer;
    });
  }

  findById(id: string) {
    return this.store.guard(
      'customers.findById',
      () => this.store.customers.get(id) ?? null,
    );
  }
}

export class InMemoryDeliveries implements DeliveryRepository {
  constructor(private readonly store: InMemoryStore) {}

  findById(id: string) {
    return this.store.guard(
      'deliveries.findById',
      () =>
        [...this.store.transactions.values()].find((t) => t.delivery.id === id)
          ?.delivery ?? null,
    );
  }
}

export class InMemoryTransactions implements TransactionRepository {
  constructor(
    private readonly store: InMemoryStore,
    private readonly now: () => Date = () => new Date('2026-12-01T12:00:00Z'),
  ) {}

  createPending(data: NewTransaction) {
    return this.store.guard('transactions.createPending', () => {
      const id = nextId();
      const { delivery, ...rest } = data;
      const transaction: Transaction = {
        ...rest,
        id,
        status: 'PENDING',
        statusMessage: null,
        gatewayTransactionId: null,
        paymentStartedAt: null,
        card: null,
        createdAt: this.now(),
        finalizedAt: null,
        delivery: {
          id: nextId(),
          transactionId: id,
          productId: data.productId,
          customerId: data.customerId,
          ...delivery,
          status: 'PENDING',
          statusReason: null,
        },
      };
      this.store.transactions.set(id, transaction);
      return transaction;
    });
  }

  findById(id: string) {
    return this.store.guard(
      'transactions.findById',
      () => this.store.transactions.get(id) ?? null,
    );
  }

  findAwaitingPayment(limit: number) {
    return this.store.guard('transactions.findAwaitingPayment', () =>
      [...this.store.transactions.values()]
        .filter((tx) => tx.status === 'PENDING' && tx.paymentStartedAt)
        .sort(
          (a, b) =>
            a.paymentStartedAt!.getTime() - b.paymentStartedAt!.getTime(),
        )
        .slice(0, limit)
        .map((tx) => tx.id),
    );
  }

  startPayment(id: string) {
    return this.store.guard('transactions.startPayment', () => {
      const tx = this.store.transactions.get(id);
      if (!tx || tx.status !== 'PENDING' || tx.paymentStartedAt) return false;
      tx.paymentStartedAt = this.now();
      return true;
    });
  }

  savePayment(
    id: string,
    payment: Pick<PaymentResult, 'gatewayTransactionId' | 'card'>,
  ) {
    return this.store.guard('transactions.savePayment', () => {
      const tx = this.store.transactions.get(id)!;
      tx.gatewayTransactionId = payment.gatewayTransactionId;
      tx.card = payment.card ?? tx.card;
      return tx;
    });
  }

  finalize(
    id: string,
    status: FinalTransactionStatus,
    statusMessage: string | null,
  ) {
    return this.store.guard('transactions.finalize', () => {
      const tx = this.store.transactions.get(id)!;
      if (tx.status !== 'PENDING') return tx; // idempotente
      let stockReserved = false;
      if (status === 'APPROVED') {
        const product = this.store.products.get(tx.productId)!;
        if (product.stock >= tx.quantity) {
          product.stock -= tx.quantity;
          stockReserved = true;
        }
      }
      const outcome = deliveryOutcome(status, stockReserved);
      tx.status = status;
      tx.statusMessage = statusMessage;
      tx.finalizedAt = this.now();
      tx.delivery = {
        ...tx.delivery,
        status: outcome.status,
        statusReason: outcome.reason,
      };
      return tx;
    });
  }
}

type Reply<T> = () => ResultAsync<T, DomainError>;

/** Pasarela falsa: cada respuesta se configura por test. */
export class FakeGateway implements PaymentGateway {
  charges: ChargeRequest[] = [];
  chargeReply: Reply<PaymentResult> = () =>
    okAsync(this.payment({ status: 'PENDING' }));
  lookupReply: Reply<PaymentResult | null> = () => okAsync(null);
  acceptanceReply: Reply<Acceptance> = () =>
    okAsync({
      acceptanceToken: 'acc_tok',
      acceptancePermalink: 'https://example.com/terminos.pdf',
      personalAuthToken: 'auth_tok',
      personalAuthPermalink: 'https://example.com/datos.pdf',
    });

  payment(overrides: Partial<PaymentResult> = {}): PaymentResult {
    return {
      gatewayTransactionId: 'gw-123',
      status: 'PENDING',
      statusMessage: null,
      card: { brand: 'VISA', lastFour: '4242' },
      ...overrides,
    };
  }

  publicKey() {
    return 'pub_test_123';
  }

  cardTokenizationUrl() {
    return 'https://sandbox.example.com/v1/tokens/cards';
  }

  getAcceptance() {
    return this.acceptanceReply();
  }

  charge(request: ChargeRequest) {
    this.charges.push(request);
    return this.chargeReply();
  }

  getTransaction() {
    return this.lookupReply();
  }

  findByReference() {
    return this.lookupReply();
  }
}

export class SequentialReferences implements ReferenceGenerator {
  private count = 0;

  next() {
    return `TX-TEST${String(++this.count).padStart(4, '0')}`;
  }
}

export const FEES = { baseFeeInCents: 300_000, deliveryFeeInCents: 1_000_000 };

export const aCheckout = (productId: string, quantity = 1) => ({
  productId,
  quantity,
  customer: {
    email: 'ana@correo.co',
    fullName: 'Ana Gómez',
    phoneNumber: '3001234567',
  },
  delivery: {
    addressLine: 'Cl. 10 #5-20, apto 301',
    city: 'Medellín',
    region: 'Antioquia',
    postalCode: null,
  },
});
