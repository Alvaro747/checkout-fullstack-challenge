import type { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { AppConfig } from '../config';
import { PrismaService } from './prisma.service';

jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn().mockImplementation((options: unknown) => ({ options })),
}));

jest.mock('../../generated/prisma/client', () => ({
  PrismaClient: class {
    constructor(public readonly options: unknown) {}
    $connect = jest.fn().mockResolvedValue(undefined);
    $disconnect = jest.fn().mockResolvedValue(undefined);
  },
}));

const configWith = (databaseUrl: string) =>
  ({ get: jest.fn().mockReturnValue(databaseUrl) }) as unknown as ConfigService<
    AppConfig,
    true
  >;

describe('PrismaService', () => {
  it('creates the pg adapter with the configured database URL', () => {
    new PrismaService(configWith('postgresql://db/checkout'));

    expect(PrismaPg).toHaveBeenCalledWith({
      connectionString: 'postgresql://db/checkout',
    });
  });

  it('connects on module init and disconnects on module destroy', async () => {
    const service = new PrismaService(configWith('postgresql://db/checkout'));
    const connect = jest.spyOn(service, '$connect');
    const disconnect = jest.spyOn(service, '$disconnect');

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
