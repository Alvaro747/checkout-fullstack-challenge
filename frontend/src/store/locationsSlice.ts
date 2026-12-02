import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, toAppError } from '../services/api';
import type { AppError, Department } from '../types';

export interface LocationsState {
  departments: Department[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: AppError | null;
}

export const initialLocationsState: LocationsState = {
  departments: [],
  status: 'idle',
  error: null,
};

/** Departamentos y municipios para la entrega. Se piden una vez por sesión. */
export const fetchLocations = createAsyncThunk<
  Department[],
  void,
  { state: { locations: LocationsState }; rejectValue: AppError }
>(
  'locations/fetch',
  async (_, { rejectWithValue }) => {
    try {
      return await api.getLocations();
    } catch (error) {
      return rejectWithValue(toAppError(error));
    }
  },
  {
    condition: (_, { getState }) => {
      const { status } = getState().locations;
      return status !== 'loading' && status !== 'succeeded';
    },
  },
);

const locationsSlice = createSlice({
  name: 'locations',
  initialState: initialLocationsState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchLocations.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchLocations.fulfilled, (state, { payload }) => {
        state.status = 'succeeded';
        state.departments = payload;
      })
      .addCase(fetchLocations.rejected, (state, { payload }) => {
        state.status = 'failed';
        state.error = payload ?? null;
      });
  },
});

export default locationsSlice.reducer;
