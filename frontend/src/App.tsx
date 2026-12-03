import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { useT } from './i18n';
import { CatalogPage } from './pages/CatalogPage';
import { ProductPage } from './pages/ProductPage';

export function App() {
  const { t, language } = useT();

  // El idioma de la página (lectores de pantalla, traductores) y el título siguen al elegido.
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t('app.title');
  }, [language, t]);

  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route path="/products/:id" element={<ProductPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
