import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../database/prisma.service';
import { ApiErrors } from './api-docs';
import { apiError } from './errors';

/** Lo usan el despliegue y el monitoreo para saber si la API y la BD responden. */
@ApiTags('Salud')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({
    summary: 'Estado de la API y de la base de datos',
    description:
      'No tiene rate limiting: lo consultan el balanceador y el monitoreo.',
  })
  @ApiOkResponse({
    description: 'La API y PostgreSQL responden.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok'] },
        database: { type: 'string', enum: ['up'] },
      },
      example: { status: 'ok', database: 'up' },
    },
  })
  @ApiErrors(['DATABASE_UNAVAILABLE'], { rateLimited: false })
  async check(): Promise<{ status: 'ok'; database: 'up' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw apiError('DATABASE_UNAVAILABLE');
    }
    return { status: 'ok', database: 'up' };
  }
}
