import { useI18n } from '../i18n';
import CheckIcon from './CheckIcon';
import {
  discountPercent,
  formatEur,
  formatNumber,
  formatRsd,
  lowestRate,
  MAX_DISCOUNT_PERCENT,
  quote,
  tierLabel,
} from '../lib/pricing';

// Delovi koje dele kartica vozila (FleetCard: početna, slična vozila) i red
// vozila (FleetRow: stranica /vozila): slika, osobine, dostupnost i cena.

const SPEC_ICONS = {
  transmission: <path d="M6 5v14M12 5v14M18 5v7H6" strokeLinecap="round" strokeLinejoin="round" />,
  fuel: (
    <path
      d="M4 20V5a1 1 0 011-1h8a1 1 0 011 1v15M3 20h12M14 9h2.5a1.5 1.5 0 011.5 1.5V16a1.5 1.5 0 003 0V8l-3-3M7 8h4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  seats: (
    <path
      d="M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3 3 0 100-6 3 3 0 000 6zM21 19v-1a4 4 0 00-3-3.87M16 4.13a3 3 0 010 5.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  trunk: <path d="M5 8h14v11H5zM9 8V5h6v3M9 12v3M15 12v3" strokeLinecap="round" strokeLinejoin="round" />,
};

export function SpecIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {SPEC_ICONS[name]}
    </svg>
  );
}

export function cardSpecs(car, t, lang) {
  return [
    { key: 'transmission', label: t.specs.transmission, value: car.transmission },
    { key: 'fuel', label: t.specs.fuel, value: car.fuel.split(' (')[0] },
    { key: 'seats', label: t.specs.seatsShort, value: car.seats },
    { key: 'trunk', label: t.specs.trunk, value: `${formatNumber(car.trunk, lang)} L` },
  ];
}

// Vozilo iz profila, isečeno, na tamnoj podlozi (roditelj ima klasu car-stage).
export function CarProfile({ car, className, sizes, eager }) {
  const { t } = useI18n();
  const { src, thumb, view } = car.profile;
  return (
    <img
      className={className}
      src={thumb}
      srcSet={`${thumb} 640w, ${src} 1200w`}
      sizes={sizes}
      width="1200"
      height="520"
      alt={`${car.name} — ${t.views[view]}`}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
    />
  );
}

// Slobodno / zauzeto za izabrane datume. Bez datuma se ne prikazuje.
export function CardStatus({ days, availability, checking }) {
  const { t } = useI18n();
  if (days <= 0 || (!checking && availability === undefined)) return null;
  const busy = availability === false;
  return (
    <span className={`fleet-card__status fleet-card__status--${checking ? 'checking' : busy ? 'busy' : 'free'}`}>
      {checking ? t.card.checking : busy ? t.card.busy : t.card.free}
    </span>
  );
}

// Cena za izabrani period, a bez datuma najniža cena po danu.
export function CardPrice({ car, days }) {
  const { lang, t } = useI18n();
  const period = days > 0 ? quote(car, days) : null;
  return period ? (
    <div className="fleet-card__price">
      <span className="fleet-card__price-label">
        {t.card.total(days, t.days(days))}
        {period.tier.discount > 0 && <span className="fleet-card__discount">−{discountPercent(period.tier)}%</span>}
      </span>
      <span className="fleet-card__price-main">
        <span className="fleet-card__price-value">{formatEur(period.total, lang)}</span>
        {period.savings > 0 && <s className="fleet-card__price-old">{formatEur(car.pricePerDay * days, lang)}</s>}
      </span>
      <span className="fleet-card__price-sub">
        {formatEur(period.rate, lang)} {t.common.perDay} · ≈ {formatRsd(period.total, lang)}
      </span>
    </div>
  ) : (
    <div className="fleet-card__price">
      <span className="fleet-card__price-label">
        {t.card.from}
        <span className="fleet-card__discount">{t.card.upTo(MAX_DISCOUNT_PERCENT)}</span>
      </span>
      <span className="fleet-card__price-main">
        <span className="fleet-card__price-value">{formatEur(lowestRate(car), lang)}</span>
        <span className="fleet-card__price-unit">{t.common.perDay}</span>
      </span>
      <span className="fleet-card__price-sub">
        {t.card.baseFor(formatEur(car.pricePerDay, lang), tierLabel(0, t.days))} · ≈ {formatRsd(car.pricePerDay, lang)}
      </span>
    </div>
  );
}

export function CardDeposit({ car }) {
  const { lang, t } = useI18n();
  return (
    <p className={`fleet-card__deposit${car.deposit ? '' : ' fleet-card__deposit--none'}`}>
      {car.deposit ? (
        t.common.deposit(formatEur(car.deposit, lang))
      ) : (
        <>
          <CheckIcon /> {t.common.noDeposit}
        </>
      )}
    </p>
  );
}
