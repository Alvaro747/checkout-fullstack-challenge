import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import type { PrismaService } from '../database/prisma.service';

const prismaWith = (queryRaw: jest.Mock) =>
  ({ $queryRaw: queryRaw }) as unknown as PrismaService;

describe('HealthController', () => {
  it('reports ok when the database answers', async () => {
    const controller = new HealthController(
      prismaWith(jest.fn().mockResolvedValue([{ '?column?': 1 }])),
    );

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('responds 503 when the database is down', async () => {
    const controller = new HealthController(
      prismaWith(jest.fn().mockRejectedValue(new Error('connection refused'))),
    );

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
