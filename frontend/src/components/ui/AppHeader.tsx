import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useT } from '../../i18n';
import { useAppDispatch } from '../../store';
import { languageChanged } from '../../store/uiSlice';

/** Botón ES/EN: cambia el idioma de toda la interfaz (se recuerda en este navegador). */
export function LanguageToggle() {
  const dispatch = useAppDispatch();
  const { t, language } = useT();
  return (
    <button
      type="button"
      className="lang-toggle"
      aria-label={t('app.language')}
      onClick={() => dispatch(languageChanged(language === 'es' ? 'en' : 'es'))}
    >
      {t('app.languageShort')}
    </button>
  );
}

/** Barra superior: marca o «‹ Catálogo» a la izquierda; sello de pago seguro e idioma a la derecha. */
export function AppHeader({ back, end }: { back?: boolean; end?: ReactNode }) {
  const { t } = useT();
  return (
    <header className="app-header">
      {back ? (
        <Link to="/" className="app-header__back">
          {t('app.back')}
        </Link>
      ) : (
        <Link to="/" className="app-header__brand">
          <span className="logo-mark" aria-hidden="true" />
          Molienda
        </Link>
      )}
      <div className="app-header__end">
        {end ?? (
          <span className="app-header__secure">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M4 7V5a4 4 0 1 1 8 0v2h.5A1.5 1.5 0 0 1 14 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-5A1.5 1.5 0 0 1 3.5 7H4Zm2 0h4V5a2 2 0 1 0-4 0v2Z"
                fill="currentColor"
              />
            </svg>
            {t('app.secure')}
          </span>
        )}
        <LanguageToggle />
      </div>
    </header>
  );
}
