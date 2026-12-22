import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { MAX_POWER } from '../data/fleet';
import { useI18n } from '../i18n';
import { datesQuery } from '../lib/useRentalDates';
import { CardDeposit, CardPrice, CardStatus, CarProfile, cardSpecs, SpecIcon } from './FleetCardParts';

function pad(n) {
  return String(n).padStart(2, '0');
}

// car: originalni podaci (prevodi se ovde, za prikaz). availability: true/false
// kad je provera gotova, undefined kad nema datuma ili provera još traje (checking = true).
// compact: Hero sekcija — veća fotografija, bez rednog broja i merača snage.
export default function FleetCard({ car: rawCar, index, total, dates, availability, checking, onReserve, compact = false }) {
  const { lang, t, paths, localize } = useI18n();
  const car = localize(rawCar);
  const cardRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pozicija "reflektora" koji prati kursor preko kartice (CSS --mx/--my),
  // bez re-rendera.
  const onPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const days = dates?.days ?? 0;
  const unavailable = availability === false;
  const detailsHref = `${paths.vehicle(car.id)}${datesQuery(dates?.pickup, dates?.ret)}`;

  return (
    <li
      ref={cardRef}
      className={`fleet-card${visible ? ' fleet-card--visible' : ''}${unavailable ? ' fleet-card--unavailable' : ''}`}
      style={{ '--delay': `${(index % 4) * 90}ms` }}
      onPointerMove={onPointerMove}
    >
      <Link className="fleet-card__media car-stage" to={detailsHref} aria-label={t.card.mediaLabel(car.name)}>
        <CarProfile
          car={car}
          className="fleet-card__img"
          sizes={compact ? '(max-width: 640px) 100vw, (max-width: 1000px) 50vw, 400px' : '(max-width: 600px) 100vw, 400px'}
          eager={compact && index < 3}
        />
        <span className="fleet-card__category">{car.category}</span>
        {car.recommended && <span className="fleet-card__ribbon">{t.common.recommended}</span>}
        <CardStatus days={days} availability={availability} checking={checking} />
        <span className="fleet-card__photos">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z" strokeLinejoin="round" />
          </svg>
          {car.images.length}
        </span>
      </Link>

      <div className="fleet-card__body">
        {!compact && (
          <span className="fleet-card__index">
            {pad(index + 1)} / {pad(total)}
          </span>
        )}
        <h3 className="fleet-card__name">
          <Link to={detailsHref}>{car.name}</Link>
        </h3>
        <p className="fleet-card__engine">
          {car.engine} · {car.power} {t.powerUnit} · {t.year(car.year)}
        </p>

        <ul className="fleet-card__specs">
          {cardSpecs(car, t, lang).map((spec) => (
            <li className="fleet-card__spec" key={spec.key}>
              <SpecIcon name={spec.key} />
              <span className="fleet-card__spec-text">
                <span className="fleet-card__spec-label">{spec.label}</span>
                <span className="fleet-card__spec-value">{spec.value}</span>
              </span>
            </li>
          ))}
        </ul>

        {!compact && (
          <div className="fleet-card__meter">
            <span>{t.card.power}</span>
            <span className="fleet-card__meter-track" aria-hidden="true">
              <span
                className="fleet-card__meter-fill"
                style={{ '--fill': `${Math.round((car.power / MAX_POWER) * 100)}%` }}
              />
            </span>
            <span className="fleet-card__meter-value">
              {car.power} {t.powerUnit}
            </span>
          </div>
        )}

        <div className="fleet-card__footer">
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
      </div>
    </li>
  );
}
