import { Logger } from '@nestjs/common';
import type { PrismaService } from './prisma.service';
import { PrismaTransactionRepository } from './prisma-transaction.repository';

const deliveryRow = {
  id: 'd-1',
  transactionId: 't-1',
  productId: 'p-1',
  customerId: 'c-1',
  recipientName: 'Ana Gómez',
  phoneNumber: '3001234567',
  addressLine: 'Cl. 10 #5-20',
  city: 'Bogotá',
  region: 'Cundinamarca',
  postalCode: null,
  status: 'PENDING',
  statusReason: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 't-1',
  reference: 'TX-8F2K91QZ',
  productId: 'p-1',
  customerId: 'c-1',
  quantity: 2,
  productAmountInCents: 37_980_000,
  baseFeeInCents: 300_000,
  deliveryFeeInCents: 1_000_000,
  totalAmountInCents: 39_280_000,
  currency: 'COP',
  status: 'PENDING',
  statusMessage: null,
  paymentStartedAt: null,
  gatewayTransactionId: null,
  cardBrand: null,
  cardLastFour: null,
  createdAt: new Date('2026-12-01T12:00:00Z'),
  updatedAt: new Date('2026-12-01T12:00:00Z'),
  finalizedAt: null,
  delivery: deliveryRow,
  ...overrides,
});

const fakePrisma = () => {
  const db = {
    transaction: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    product: { updateMany: jest.fn() },
    delivery: { update: jest.fn() },
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) =>
    Promise.resolve(work(db)),
  );
  return db;
};

describe('PrismaTransactionRepository', () => {
  let db: ReturnType<typeof fakePrisma>;
  let repository: PrismaTransactionRepository;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    db = fakePrisma();
    repository = new PrismaTransactionRepository(
      db as unknown as PrismaService,
    );
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('creates the transaction and its delivery together and maps them to the domain', async () => {
    db.transaction.create.mockResolvedValue(row());

    const tx = (
      await repository.createPending({
        reference: 'TX-8F2K91QZ',
        productId: 'p-1',
        customerId: 'c-1',
        quantity: 2,
        currency: 'COP',
        productAmountInCents: 37_980_000,
        baseFeeInCents: 300_000,
        deliveryFeeInCents: 1_000_000,
        totalAmountInCents: 39_280_000,
        delivery: {
          recipientName: 'Ana Gómez',
          phoneNumber: '3001234567',
          addressLine: 'Cl. 10 #5-20',
          city: 'Bogotá',
          region: 'Cundinamarca',
          postalCode: null,
        },
      })
    )._unsafeUnwrap();

    expect(db.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reference: 'TX-8F2K91QZ',
          delivery: {
            create: expect.objectContaining({
              productId: 'p-1',
              customerId: 'c-1',
              recipientName: 'Ana Gómez',
            }) as unknown,
          },
        }) as unknown,
        include: { delivery: true },
      }),
    );
    expect(tx).toMatchObject({
      id: 't-1',
      status: 'PENDING',
      card: null,
      delivery: { id: 'd-1', status: 'PENDING' },
    });
    expect(tx).not.toHaveProperty('cardBrand');
  });

  it('finds by id (or null)', async () => {
    db.transaction.findUnique.mockResolvedValueOnce(
      row({ cardBrand: 'VISA', cardLastFour: '4242' }),
    );
    db.transaction.findUnique.mockResolvedValueOnce(null);

    expect((await repository.findById('t-1'))._unsafeUnwrap()?.card).toEqual({
      brand: 'VISA',
      lastFour: '4242',
    });
    expect((await repository.findById('nope'))._unsafeUnwrap()).toBeNull();
  });

  it('reserves the payment with a conditional update', async () => {
    db.transaction.updateMany.mockResolvedValueOnce({ count: 1 });
    db.transaction.updateMany.mockResolvedValueOnce({ count: 0 });

    expect((await repository.startPayment('t-1'))._unsafeUnwrap()).toBe(true);
    expect((await repository.startPayment('t-1'))._unsafeUnwrap()).toBe(false);
    expect(db.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: 't-1', status: 'PENDING', paymentStartedAt: null },
      data: { paymentStartedAt: expect.any(Date) as unknown },
    });
  });

  it('saves the gateway id and the visible card data', async () => {
    db.transaction.update.mockResolvedValue(
      row({ gatewayTransactionId: 'gw-1' }),
    );

    await repository.savePayment('t-1', {
      gatewayTransactionId: 'gw-1',
      card: { brand: 'VISA', lastFour: '4242' },
    });

    expect(db.transaction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          gatewayTransactionId: 'gw-1',
          cardBrand: 'VISA',
          cardLastFour: '4242',
        },
      }),
    );
  });

  it('saves only the gateway id when the card data is unknown', async () => {
    db.transaction.update.mockResolvedValue(row());

    await repository.savePayment('t-1', {
      gatewayTransactionId: 'gw-1',
      card: null,
    });

    expect(db.transaction.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { gatewayTransactionId: 'gw-1' } }),
    );
  });

  describe('finalize (single database transaction)', () => {
    beforeEach(() => {
      db.transaction.findUniqueOrThrow.mockResolvedValue(row());
    });

    it('APPROVED: closes it, deducts stock only if enough, and assigns the delivery', async () => {
      db.transaction.updateMany.mockResolvedValue({ count: 1 });
      db.product.updateMany.mockResolvedValue({ count: 1 });

      await repository.finalize('t-1', 'APPROVED', null);

      expect(db.transaction.updateMany).toHaveBeenCalledWith({
        where: { id: 't-1', status: 'PENDING' },
        data: {
          status: 'APPROVED',
          statusMessage: null,
          finalizedAt: expect.any(Date) as unknown,
        },
      });
      expect(db.product.updateMany).toHaveBeenCalledWith({
        where: { id: 'p-1', stock: { gte: 2 } },
        data: { stock: { decrement: 2 } },
      });
      expect(db.delivery.update).toHaveBeenCalledWith({
        where: { transactionId: 't-1' },
        data: { status: 'ASSIGNED', statusReason: null },
      });
    });

    it('APPROVED but sold out: delivery ON_HOLD and a warning in the log', async () => {
      db.transaction.updateMany.mockResolvedValue({ count: 1 });
      db.product.updateMany.mockResolvedValue({ count: 0 });

      await repository.finalize('t-1', 'APPROVED', null);

      expect(db.delivery.update).toHaveBeenCalledWith({
        where: { transactionId: 't-1' },
        data: {
          status: 'ON_HOLD',
          statusReason: 'Sin stock al confirmar el pago; requiere reembolso.',
        },
      });
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'transaction.paid_without_stock',
          reference: 'TX-8F2K91QZ',
        }),
      );
    });

    it('DECLINED: does not touch the stock and cancels the delivery', async () => {
      db.transaction.updateMany.mockResolvedValue({ count: 1 });

      await repository.finalize('t-1', 'DECLINED', 'Fondos insuficientes');

      expect(db.product.updateMany).not.toHaveBeenCalled();
      expect(db.delivery.update).toHaveBeenCalledWith({
        where: { transactionId: 't-1' },
        data: { status: 'CANCELLED', statusReason: 'El pago no fue aprobado.' },
      });
    });

    it('is idempotent: if it was already closed, changes nothing', async () => {
      db.transaction.updateMany.mockResolvedValue({ count: 0 });
      db.transaction.findUniqueOrThrow.mockResolvedValue(
        row({ status: 'APPROVED' }),
      );

      const tx = (
        await repository.finalize('t-1', 'APPROVED', null)
      )._unsafeUnwrap();

      expect(tx.status).toBe('APPROVED');
      expect(db.product.updateMany).not.toHaveBeenCalled();
      expect(db.delivery.update).not.toHaveBeenCalled();
    });

    it('turns a database failure into PERSISTENCE_ERROR', async () => {
      db.$transaction.mockRejectedValue(new Error('deadlock detected'));

      expect(
        (await repository.finalize('t-1', 'APPROVED', null))._unsafeUnwrapErr(),
      ).toEqual({
        type: 'PERSISTENCE_ERROR',
        operation: 'transactions.finalize',
      });
    });
  });

  it('fails loudly if a transaction row has no delivery (data corruption)', async () => {
    db.transaction.findUnique.mockResolvedValue(row({ delivery: null }));

    await expect(repository.findById('t-1')).rejects.toThrow(
      'La transacción t-1 no tiene entrega',
    );
  });
});
