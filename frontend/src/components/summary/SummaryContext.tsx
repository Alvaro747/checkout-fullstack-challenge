import { useT } from '../../i18n';
import type { CardSummary } from '../../store/checkoutState';
import type { Product } from '../../types';
import { maskedCard } from '../../utils/card';
import type { DeliveryForm } from '../../utils/delivery';
import { placeLabel } from '../../utils/places';
import { CardBrandLogo } from '../ui/CardBrandLogo';

interface SummaryContextProps {
  product: Product;
  quantity: number;
  card: CardSummary;
  delivery: DeliveryForm;
}

/** Capa trasera del Backdrop: qué se compra, con qué tarjeta y adónde llega. */
export function SummaryContext({
  product,
  quantity,
  card,
  delivery,
}: SummaryContextProps) {
  const { t } = useT();
  return (
    <ul className="context">
      <li className="context__row">
        <img
          className="context__thumb"
          src={product.imageUrl}
          alt=""
          width={44}
          height={44}
        />
        <span>
          <strong>{product.name}</strong>
          <small>{t('summary.quantity', { count: quantity })}</small>
        </span>
      </li>
      <li className="context__row">
        <span className="context__icon context__icon--card">
          <CardBrandLogo brand={card.brand} size="sm" />
        </span>
        <span>
          <strong className="mono">
            {maskedCard(card.brand, card.lastFour, t('card.generic'))}
          </strong>
          <small>
            {t('card.installmentsCount', { count: card.installments })}
          </small>
        </span>
      </li>
      <li className="context__row">
        <span className="context__icon" aria-hidden="true">
          ⌂
        </span>
        <span>
          <strong>{delivery.addressLine}</strong>
          <small>{placeLabel(delivery.city, delivery.region)}</small>
        </span>
      </li>
    </ul>
  );
}
