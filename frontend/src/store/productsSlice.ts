import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, toAppError } from '../services/api';
import type { AppError, Product } from '../types';

type LoadStatus = 'idle' | 'loading' | 'succeeded' | 'failed';

export interface ProductsState {
  items: Product[];
  listStatus: LoadStatus;
  listError: AppError | null;
  byId: Record<string, Product>;
  detailStatus: LoadStatus;
  detailError: AppError | null;
}

export const initialProductsState: ProductsState = {
  items: [],
  listStatus: 'idle',
  listError: null,
  byId: {},
  detailStatus: 'idle',
  detailError: null,
};

export const fetchProducts = createAsyncThunk<
  Product[],
  void,
  { rejectValue: AppError }
>('products/fetchAll', async (_, { rejectWithValue }) => {
  try {
    return await api.getProducts();
  } catch (error) {
    return rejectWithValue(toAppError(error));
  }
});

export const fetchProduct = createAsyncThunk<
  Product,
  string,
  { rejectValue: AppError }
>('products/fetchOne', async (id, { rejectWithValue }) => {
  try {
    return await api.getProduct(id);
  } catch (error) {
    return rejectWithValue(toAppError(error));
  }
});

/** Solo el stock (GET /products/:id/stock): tras una compra o un OUT_OF_STOCK. */
export const refreshStock = createAsyncThunk<
  { productId: string; stock: number },
  string,
  { rejectValue: AppError }
>('products/refreshStock', async (id, { rejectWithValue }) => {
  try {
    const { productId, stock } = await api.getStock(id);
    return { productId, stock };
  } catch (error) {
    return rejectWithValue(toAppError(error));
  }
});

const productsSlice = createSlice({
  name: 'products',
  initialState: initialProductsState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchProducts.pending, (state) => {
        state.listStatus = 'loading';
        state.listError = null;
      })
      .addCase(fetchProducts.fulfilled, (state, { payload }) => {
        state.listStatus = 'succeeded';
        state.items = payload;
        for (const product of payload) state.byId[product.id] = product;
      })
      .addCase(fetchProducts.rejected, (state, { payload }) => {
        state.listStatus = 'failed';
        state.listError = payload ?? null;
      })
      .addCase(fetchProduct.pending, (state) => {
        state.detailStatus = 'loading';
        state.detailError = null;
      })
      .addCase(fetchProduct.fulfilled, (state, { payload }) => {
        state.detailStatus = 'succeeded';
        state.byId[payload.id] = payload;
        state.items = state.items.map((item) =>
          item.id === payload.id ? payload : item,
        );
      })
      .addCase(fetchProduct.rejected, (state, { payload }) => {
        state.detailStatus = 'failed';
        state.detailError = payload ?? null;
      })
      .addCase(refreshStock.fulfilled, (state, { payload }) => {
        const product = state.byId[payload.productId];
        if (product) product.stock = payload.stock;
        const item = state.items.find((p) => p.id === payload.productId);
        if (item) item.stock = payload.stock;
      });
  },
});

export default productsSlice.reducer;
