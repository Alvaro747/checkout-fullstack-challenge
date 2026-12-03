import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Language } from '../i18n';

export interface UiState {
  language: Language;
}

const initialState: UiState = { language: 'es' };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    languageChanged(state, { payload }: PayloadAction<Language>) {
      state.language = payload;
    },
  },
});

export const { languageChanged } = uiSlice.actions;
export default uiSlice.reducer;
