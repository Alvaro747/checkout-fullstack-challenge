import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetProduct, GetProducts } from '../../application/queries';
import { ApiErrorResponse } from './dto/api-error.response';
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
  @ApiOperation({ summary: 'Lista los productos con su stock' })
  @ApiOkResponse({ type: [ProductResponse] })
  async list(): Promise<ProductResponse[]> {
    const products = unwrapOrThrow(await this.getProducts.execute());
    return products.map((product) => ProductResponse.from(product));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un producto' })
  @ApiOkResponse({ type: ProductResponse })
  @ApiBadRequestResponse({
    description: 'VALIDATION_ERROR: el id no es un UUID.',
    type: ApiErrorResponse,
  })
  @ApiNotFoundResponse({
    description: 'PRODUCT_NOT_FOUND: el producto no existe.',
    type: ApiErrorResponse,
  })
  async detail(
    @Param('id', UuidParam('id')) id: string,
  ): Promise<ProductResponse> {
    const product = unwrapOrThrow(await this.getProduct.execute(id));
    return ProductResponse.from(product);
  }
}
