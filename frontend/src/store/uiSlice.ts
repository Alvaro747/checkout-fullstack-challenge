import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Language } from '../i18n';

export interface UiState {
  language: Language;
}

export const initialUiState: UiState = { language: 'es' };

const uiSlice = createSlice({
  name: 'ui',
  initialState: initialUiState,
  reducers: {
    languageChanged(state, { payload }: PayloadAction<Language>) {
      state.language = payload;
    },
  },
});

export const { languageChanged } = uiSlice.actions;
export default uiSlice.reducer;
