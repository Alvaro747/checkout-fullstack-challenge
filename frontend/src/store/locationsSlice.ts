import { createSlice } from '@reduxjs/toolkit';
import { api } from '../services/api';
import type { AppError, Department } from '../types';
import { createAppThunk } from './appThunk';

interface LocationsState {
  departments: Department[];
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: AppError | null;
}

const initialState: LocationsState = {
  departments: [],
  status: 'idle',
  error: null,
};

/** Departamentos y municipios para la entrega. Se piden una vez por sesión. */
export const fetchLocations = createAppThunk<Department[]>(
  'locations/fetch',
  () => api.getLocations(),
  {
    condition: (_, { getState }) => {
      const { status } = getState().locations;
      return status !== 'loading' && status !== 'succeeded';
    },
  },
);

const locationsSlice = createSlice({
  name: 'locations',
  initialState,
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
