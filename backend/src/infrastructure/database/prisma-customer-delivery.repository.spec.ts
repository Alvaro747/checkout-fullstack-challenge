import type { PrismaService } from './prisma.service';
import { PrismaCustomerRepository } from './prisma-customer.repository';
import { PrismaDeliveryRepository } from './prisma-delivery.repository';

const customerRow = {
  id: 'c-1',
  email: 'ana@correo.co',
  fullName: 'Ana Gómez',
  phoneNumber: '3001234567',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('PrismaCustomerRepository', () => {
  it('upserts by email with an empty update so existing data is never overwritten', async () => {
    const upsert = jest.fn().mockResolvedValue(customerRow);
    const repository = new PrismaCustomerRepository({
      customer: { upsert },
    } as unknown as PrismaService);
    const data = {
      email: 'ana@correo.co',
      fullName: 'Ana Gómez',
      phoneNumber: '3001234567',
    };

    const customer = (await repository.findOrCreate(data))._unsafeUnwrap();

    expect(upsert).toHaveBeenCalledWith({
      where: { email: 'ana@correo.co' },
      update: {},
      create: data,
    });
    expect(customer).toEqual({ id: 'c-1', ...data });
  });

  it('finds by id (or null)', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(customerRow)
      .mockResolvedValueOnce(null);
    const repository = new PrismaCustomerRepository({
      customer: { findUnique },
    } as unknown as PrismaService);

    expect((await repository.findById('c-1'))._unsafeUnwrap()?.email).toBe(
      'ana@correo.co',
    );
    expect((await repository.findById('x'))._unsafeUnwrap()).toBeNull();
  });
});

describe('PrismaDeliveryRepository', () => {
  it('finds by id (or null) mapped to the domain', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'd-1',
        transactionId: 't-1',
        productId: 'p-1',
        customerId: 'c-1',
        recipientName: 'Ana Gómez',
        phoneNumber: '3001234567',
        addressLine: 'Cl. 10 #5-20',
        city: 'Bogotá',
        region: 'Cundinamarca',
        postalCode: '110111',
        status: 'ASSIGNED',
        statusReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .mockResolvedValueOnce(null);
    const repository = new PrismaDeliveryRepository({
      delivery: { findUnique },
    } as unknown as PrismaService);

    const delivery = (await repository.findById('d-1'))._unsafeUnwrap();

    expect(delivery).toMatchObject({ id: 'd-1', status: 'ASSIGNED' });
    expect(delivery).not.toHaveProperty('createdAt');
    expect((await repository.findById('x'))._unsafeUnwrap()).toBeNull();
  });
});
