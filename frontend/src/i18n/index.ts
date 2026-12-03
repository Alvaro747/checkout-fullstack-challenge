import { useCallback } from 'react';
import { useAppSelector } from '../store';
import { en, es, type MessageKey } from './messages';

export type Language = 'es' | 'en';
export type { MessageKey };
export type Params = Record<string, string | number>;

export const LANGUAGES: Language[] = ['es', 'en'];
export const LANGUAGE_STORAGE_KEY = 'molienda.language';
const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { es, en };
const LOCALES: Record<Language, string> = { es: 'es-CO', en: 'en-US' };

/** Reemplaza {name} y {count|singular|plural}. */
export function translate(
  language: Language,
  key: MessageKey,
  params: Params = {},
): string {
  return DICTIONARIES[language][key].replace(
    /\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g,
    (match, name: string, one?: string, other?: string) => {
      const value = params[name];
      if (value === undefined) return match;
      if (one === undefined) return String(value);
      return `${value} ${Number(value) === 1 ? one : other}`;
    },
  );
}

export const localeOf = (language: Language): string => LOCALES[language];

/** Idioma guardado; si no hay, el del navegador (inglés solo si el navegador está en inglés). */
export function detectLanguage(
  storage: Storage | undefined = globalThis.localStorage,
  browser: readonly string[] = globalThis.navigator?.languages ?? [],
): Language {
  try {
    const saved = storage?.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    // Almacenamiento bloqueado: se usa el del navegador.
  }
  const first = browser[0]?.toLowerCase() ?? 'es';
  return first.startsWith('en') ? 'en' : 'es';
}

export function saveLanguage(
  language: Language,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  try {
    storage?.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Sin almacenamiento: el idioma dura solo esta visita.
  }
}

/** `t('clave', { count })` en el idioma actual del store. */
export function useT() {
  const language = useAppSelector((state) => state.ui.language);
  const t = useCallback(
    (key: MessageKey, params?: Params) => translate(language, key, params),
    [language],
  );
  return { t, language, locale: localeOf(language) };
}
