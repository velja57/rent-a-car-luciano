import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { datesQuery } from '../lib/useRentalDates';
import BrandMark from './BrandMark';
import { CardDeposit, CardPrice, CardStatus, CarProfile, cardSpecs, SpecIcon } from './FleetCardParts';

// "Seat Ibiza 1.0 TSI" -> marka "Seat" i model "Ibiza" (motor se piše posebno).
function splitName(car) {
  const [brand, ...rest] = car.name.split(' ');
  return { brand, model: rest.join(' ').replace(car.engine, '').trim() };
}

// Jedno vozilo na stranici /vozila: levo podaci, u sredini vozilo iz profila,
// desno cena i dugmad. Parametri su isti kao za FleetCard.
export default function FleetRow({ car: rawCar, index, dates, availability, checking, onReserve }) {
  const { lang, t, paths, localize } = useI18n();
  const car = localize(rawCar);
  const { brand, model } = splitName(rawCar);
  const days = dates?.days ?? 0;
  const unavailable = availability === false;
  const detailsHref = `${paths.vehicle(car.id)}${datesQuery(dates?.pickup, dates?.ret)}`;

  return (
    <li className={`fleet-row${unavailable ? ' fleet-row--unavailable' : ''}`}>
      <div className="fleet-row__info">
        <h2 className="fleet-row__name">
          <span className="fleet-row__brand">
            <BrandMark brand={brand} />
            {brand}
          </span>{' '}
          <Link to={detailsHref}>
            {model} <span className="fleet-row__engine">{car.engine}</span>
          </Link>
        </h2>
        <p className="fleet-row__meta">
          {car.power} {t.powerUnit} · {t.year(car.year)}
        </p>
        <ul className="fleet-row__specs">
          {cardSpecs(car, t, lang).map((spec) => (
            <li key={spec.key}>
              <SpecIcon name={spec.key} />
              <span className="fleet-row__spec-label">{spec.label}</span>
              {spec.value}
            </li>
          ))}
        </ul>
        <p className="fleet-row__tags">
          <span>{car.category}</span>
          {car.recommended && <span className="fleet-row__tag--best">{t.common.recommended}</span>}
        </p>
      </div>

      <Link className="fleet-row__media car-stage" to={detailsHref} aria-label={t.card.mediaLabel(car.name)}>
        <CarProfile car={car} className="fleet-row__img" sizes="(max-width: 900px) 92vw, 540px" eager={index < 2} />
      </Link>

      <div className="fleet-row__side">
        <CardStatus days={days} availability={availability} checking={checking} />
        <CardPrice car={car} days={days} />
        <CardDeposit car={car} />
        <div className="fleet-card__actions">
          <Link className="fleet-card__btn" to={detailsHref}>
            {t.card.details}
          </Link>
          <button
            type="button"
            className="fleet-card__btn fleet-card__btn--primary"
            disabled={unavailable}
            onClick={(e) => onReserve(rawCar, e.currentTarget)}
          >
            {unavailable ? t.card.busyButton : t.card.reserve}
          </button>
        </div>
      </div>
    </li>
  );
}
