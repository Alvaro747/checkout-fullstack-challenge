import { api, ApiError } from '../services/api';
import { otherProduct, product } from '../test/fixtures';
import { createStore } from '.';
import { fetchProduct, fetchProducts, refreshStock } from './productsSlice';

afterEach(() => jest.restoreAllMocks());

const store = () => createStore(undefined, false);

it('loads the catalog and indexes it by id', async () => {
  jest.spyOn(api, 'getProducts').mockResolvedValue([product, otherProduct]);
  const s = store();
  const pending = s.dispatch(fetchProducts());
  expect(s.getState().products.listStatus).toBe('loading');
  await pending;
  const state = s.getState().products;
  expect(state.listStatus).toBe('succeeded');
  expect(state.items).toHaveLength(2);
  expect(state.byId[product.id]).toEqual(product);
});

it('keeps the error when the catalog fails', async () => {
  jest
    .spyOn(api, 'getProducts')
    .mockRejectedValue(new ApiError('NETWORK_ERROR', 'x'));
  const s = store();
  await s.dispatch(fetchProducts());
  expect(s.getState().products).toMatchObject({
    listStatus: 'failed',
    listError: { code: 'NETWORK_ERROR' },
  });
});

it('loads one product and updates it in the list', async () => {
  jest.spyOn(api, 'getProducts').mockResolvedValue([product, otherProduct]);
  jest.spyOn(api, 'getProduct').mockResolvedValue({ ...product, stock: 3 });
  const s = store();
  await s.dispatch(fetchProducts());
  const pending = s.dispatch(fetchProduct(product.id));
  expect(s.getState().products.detailStatus).toBe('loading');
  await pending;
  expect(s.getState().products.byId[product.id]?.stock).toBe(3);
  expect(s.getState().products.items[0]?.stock).toBe(3);
  expect(s.getState().products.items[1]).toEqual(otherProduct);
});

it('keeps the error when a product does not exist', async () => {
  jest
    .spyOn(api, 'getProduct')
    .mockRejectedValue(new ApiError('PRODUCT_NOT_FOUND', 'x', 404));
  const s = store();
  await s.dispatch(fetchProduct('nope'));
  expect(s.getState().products).toMatchObject({
    detailStatus: 'failed',
    detailError: {
      code: 'PRODUCT_NOT_FOUND',
      message: 'Este producto ya no está disponible.',
    },
  });
});

it('refreshes only the stock', async () => {
  jest.spyOn(api, 'getProducts').mockResolvedValue([product]);
  jest
    .spyOn(api, 'getStock')
    .mockResolvedValue({ productId: product.id, stock: 1, available: true });
  const s = store();
  await s.dispatch(fetchProducts());
  await s.dispatch(refreshStock(product.id));
  expect(s.getState().products.byId[product.id]?.stock).toBe(1);
  expect(s.getState().products.items[0]?.stock).toBe(1);
});

it('ignores a stock refresh for an unknown product or a failure', async () => {
  const s = store();
  jest
    .spyOn(api, 'getStock')
    .mockResolvedValueOnce({ productId: 'x', stock: 1, available: true });
  await s.dispatch(refreshStock('x'));
  jest
    .spyOn(api, 'getStock')
    .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'x'));
  const result = await s.dispatch(refreshStock('x'));
  expect(result.type).toBe('products/refreshStock/rejected');
  expect(s.getState().products.byId).toEqual({});
});
