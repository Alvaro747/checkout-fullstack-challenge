import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { GetProduct, GetProducts } from '../../application/queries';
import { ApiErrors, RATE_LIMIT_HEADERS } from './api-docs';
import { StockResponse } from './dto/stock.response';
import { ProductResponse } from './dto/product.response';
import { unwrapOrThrow } from './errors';
import { UuidParam } from './validation';

/** Controller delgado: recibe, llama al caso de uso y traduce el Result a HTTP. Sin lógica de negocio. */
@ApiTags('Productos')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly getProducts: GetProducts,
    private readonly getProduct: GetProduct,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lista los productos con su stock',
    description:
      'Devuelve todo el catálogo en orden de publicación. El stock es el disponible en este momento: ' +
      'se descuenta solo cuando un pago queda APPROVED.',
  })
  @ApiOkResponse({
    type: [ProductResponse],
    description: 'Catálogo completo.',
    headers: RATE_LIMIT_HEADERS,
  })
  @ApiErrors([])
  async list(): Promise<ProductResponse[]> {
    const products = unwrapOrThrow(await this.getProducts.execute());
    return products.map((product) => ProductResponse.from(product));
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de un producto',
    description:
      'Úsalo para recargar el stock antes de pagar y al volver a la página del producto.',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'Id del producto (UUID v4).',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  @ApiOkResponse({
    type: ProductResponse,
    description: 'El producto con su stock actual.',
    headers: RATE_LIMIT_HEADERS,
  })
  @ApiErrors(['VALIDATION_ERROR', 'PRODUCT_NOT_FOUND'])
  async detail(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<ProductResponse> {
    const product = unwrapOrThrow(await this.getProduct.execute(id));
    return ProductResponse.from(product);
  }

  @Get(':id/stock')
  @ApiOperation({
    summary: 'Stock disponible de un producto',
    description:
      'Respuesta mínima para recargar el stock sin traer todo el producto (p. ej. al volver del resultado del pago).',
  })
  @ApiParam({
    name: 'id',
    format: 'uuid',
    description: 'Id del producto (UUID v4).',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  @ApiOkResponse({ type: StockResponse, headers: RATE_LIMIT_HEADERS })
  @ApiErrors(['VALIDATION_ERROR', 'PRODUCT_NOT_FOUND'])
  async stock(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<StockResponse> {
    return StockResponse.from(unwrapOrThrow(await this.getProduct.execute(id)));
  }
}
