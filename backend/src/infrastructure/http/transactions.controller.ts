import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CreateTransaction } from '../../application/create-transaction';
import { GetTransaction } from '../../application/get-transaction';
import { PayTransaction } from '../../application/pay-transaction';
import { ApiErrors } from './api-docs';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { PayTransactionDto } from './dto/pay-transaction.dto';
import { TransactionResponse } from './dto/transaction.response';
import { unwrapOrThrow } from './errors';
import { UuidParam } from './validation';

/** Las operaciones que escriben o cobran tienen un límite más estricto que el resto de la API. */
const STRICT_LIMIT = { default: { limit: 10, ttl: 60_000 } };

const ID_PARAM = {
  name: 'id',
  format: 'uuid',
  description: 'Id de la transacción (UUID v4).',
};

@ApiTags('Transacciones')
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransaction,
    private readonly payTransaction: PayTransaction,
    private readonly getTransaction: GetTransaction,
  ) {}

  @Post()
  @Throttle(STRICT_LIMIT)
  @ApiOperation({
    summary: 'Crea la transacción en PENDING',
    description:
      'Paso 1 del pago. Valida el producto y el stock, registra al cliente (si su email ya existe, ' +
      'lo reutiliza sin modificar sus datos) y crea la transacción y su entrega en PENDING. ' +
      'Los montos los calcula el servidor: precio × cantidad + tarifa base + envío. El stock todavía no se descuenta.',
  })
  @ApiCreatedResponse({
    type: TransactionResponse,
    description:
      'Transacción creada, con su número (reference) y el desglose de montos.',
  })
  @ApiErrors(['VALIDATION_ERROR', 'PRODUCT_NOT_FOUND', 'OUT_OF_STOCK'])
  async create(
    @Body() dto: CreateTransactionDto,
  ): Promise<TransactionResponse> {
    const tx = unwrapOrThrow(
      await this.createTransaction.execute({
        productId: dto.productId,
        quantity: dto.quantity,
        customer: dto.customer,
        delivery: {
          ...dto.delivery,
          postalCode: dto.delivery.postalCode ?? null,
        },
      }),
    );
    return TransactionResponse.from(tx);
  }

  @Post(':id/payment')
  @HttpCode(202)
  @Throttle(STRICT_LIMIT)
  @ApiOperation({
    summary: 'Envía el cobro a la pasarela',
    description:
      'Paso 2 del pago. Revalida el stock, reserva el cobro (nunca se cobra dos veces) y lo envía con el token ' +
      'de la tarjeta. Responde 202 con el estado actual: normalmente PENDING. Después hay que consultar ' +
      'GET /transactions/:id cada pocos segundos hasta un estado final. Si la pasarela no responde, ' +
      'la transacción se reconcilia por referencia y nunca queda un cobro sin registrar.',
  })
  @ApiParam(ID_PARAM)
  @ApiAcceptedResponse({
    type: TransactionResponse,
    description:
      'Cobro enviado. status puede ser PENDING o, si la pasarela ya respondió, un estado final.',
  })
  @ApiErrors([
    'VALIDATION_ERROR',
    'TRANSACTION_NOT_FOUND',
    'TRANSACTION_NOT_PENDING',
    'PAYMENT_IN_PROGRESS',
    'OUT_OF_STOCK',
    'PAYMENT_DATA_REJECTED',
  ])
  async pay(
    @Param('id', UuidParam('id')) id: string,
    @Body() dto: PayTransactionDto,
  ): Promise<TransactionResponse> {
    const tx = unwrapOrThrow(
      await this.payTransaction.execute({ transactionId: id, ...dto }),
    );
    return TransactionResponse.from(tx);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Estado de la transacción (polling)',
    description:
      'Solo lectura: no cambia nada. El servidor cierra los pagos en segundo plano cada pocos ' +
      'segundos (consulta la pasarela; APPROVED descuenta el stock y asigna la entrega; DECLINED, ' +
      'VOIDED o ERROR la cancelan), así la compra termina aunque el cliente cierre la pestaña. ' +
      'El front consulta este endpoint hasta ver un estado final.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: TransactionResponse })
  @ApiErrors(['VALIDATION_ERROR', 'TRANSACTION_NOT_FOUND'])
  async status(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<TransactionResponse> {
    const tx = unwrapOrThrow(await this.getTransaction.execute(id));
    return TransactionResponse.from(tx);
  }
}
