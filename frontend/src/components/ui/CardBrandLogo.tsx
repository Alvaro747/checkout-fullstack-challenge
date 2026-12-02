import type { CardBrand } from '../../utils/card';

/** Logos simplificados de las marcas que acepta la tienda, en SVG para no cargar imágenes. */
export function CardBrandLogo({
  brand,
  size = 'md',
}: {
  brand: CardBrand | null;
  size?: 'sm' | 'md';
}) {
  if (brand === 'VISA') {
    return (
      <svg
        className={`brand brand--${size}`}
        viewBox="0 0 48 16"
        role="img"
        aria-label="VISA"
      >
        <text
          x="24"
          y="13"
          textAnchor="middle"
          fontFamily="Arial Black, Arial, sans-serif"
          fontStyle="italic"
          fontWeight="900"
          fontSize="15"
          fill="#1A1F71"
        >
          VISA
        </text>
      </svg>
    );
  }
  if (brand === 'MASTERCARD') {
    return (
      <svg
        className={`brand brand--${size}`}
        viewBox="0 0 40 24"
        role="img"
        aria-label="MasterCard"
      >
        <circle cx="14" cy="12" r="10" fill="#EB001B" />
        <circle cx="26" cy="12" r="10" fill="#F79E1B" />
        <path d="M20 4a10 10 0 0 1 0 16a10 10 0 0 1 0-16z" fill="#FF5F00" />
      </svg>
    );
  }
  return null;
}
