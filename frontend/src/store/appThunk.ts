import { createAsyncThunk } from '@reduxjs/toolkit';
import { toAppError } from '../services/apiError';
import type { AppError } from '../types';
import type { AppDispatch, RootState } from '.';

interface ThunkTools {
  getState: () => RootState;
  dispatch: AppDispatch;
}

/**
 * createAsyncThunk con el estado y el tipo de error de la app.
 * Cualquier excepción se rechaza como AppError serializable: los thunks no repiten try/catch.
 */
export function createAppThunk<Returned, Arg = void>(
  type: string,
  run: (arg: Arg, tools: ThunkTools) => Promise<Returned>,
  options?: {
    condition?: (arg: Arg, tools: { getState: () => RootState }) => boolean;
  },
) {
  return createAsyncThunk<
    Returned,
    Arg,
    { state: RootState; dispatch: AppDispatch; rejectValue: AppError }
  >(
    type,
    async (arg, { getState, dispatch, rejectWithValue }) => {
      try {
        return await run(arg, { getState, dispatch });
      } catch (error) {
        return rejectWithValue(toAppError(error));
      }
    },
    options,
  );
}
