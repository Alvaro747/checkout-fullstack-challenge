import { useEffect, useMemo } from 'react';
import { useT } from '../../i18n';
import { useAppDispatch, useAppSelector } from '../../store';
import { fetchLocations } from '../../store/locationsSlice';
import { citiesOf } from '../../utils/places';
import { Banner } from '../ui/Banner';
import { Combobox } from '../ui/Combobox';

interface PlaceFieldsProps {
  region: string;
  city: string;
  onChange: (place: { region: string; city: string }) => void;
  errorOf: (field: 'region' | 'city') => string | undefined;
  touch: (field: 'region' | 'city') => () => void;
}

/** Departamento y ciudad de la DIVIPOLA, con buscador. La ciudad depende del departamento. */
export function PlaceFields({
  region,
  city,
  onChange,
  errorOf,
  touch,
}: PlaceFieldsProps) {
  const dispatch = useAppDispatch();
  const { t } = useT();
  const { departments, status } = useAppSelector((state) => state.locations);

  useEffect(() => {
    void dispatch(fetchLocations());
  }, [dispatch]);

  const departmentNames = useMemo(
    () => departments.map((d) => d.name),
    [departments],
  );
  const cities = useMemo(
    () => citiesOf(departments, region),
    [departments, region],
  );
  const loading = status !== 'succeeded';
  const noResults = (query: string) => t('delivery.noResults', { query });

  return (
    <>
      {status === 'failed' && (
        <Banner
          action={{
            label: t('common.retry'),
            onClick: () => void dispatch(fetchLocations()),
          }}
        >
          {t('delivery.locationsFailed')}
        </Banner>
      )}
      <div className="grid-2">
        <Combobox
          label={t('delivery.region')}
          name="region"
          options={departmentNames}
          value={region}
          placeholder={t(loading ? 'delivery.loading' : 'delivery.search')}
          noResults={noResults}
          disabled={loading}
          onChange={(next) =>
            // Otro departamento: la ciudad anterior ya no aplica.
            onChange({
              region: next,
              city: citiesOf(departments, next).includes(city) ? city : '',
            })
          }
          onBlur={touch('region')}
          error={errorOf('region')}
        />
        <Combobox
          label={t('delivery.city')}
          name="city"
          options={cities}
          value={city}
          placeholder={t(
            region ? 'delivery.search' : 'delivery.chooseRegionFirst',
          )}
          noResults={noResults}
          disabled={loading || cities.length === 0}
          onChange={(next) => onChange({ region, city: next })}
          onBlur={touch('city')}
          error={errorOf('city')}
        />
      </div>
    </>
  );
}
