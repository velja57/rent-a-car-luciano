import { WHATSAPP_NUMBER, WORKING_HOURS } from '../data/rental';

const WEEKDAY_INDEX = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

// Da li je trenutno radno vreme (po beogradskom vremenu, bez obzira gde je kupac).
export function isWorkingNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: WORKING_HOURS.timeZone,
      weekday: 'short',
      hour: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour);
  return (
    WORKING_HOURS.weekdays.includes(WEEKDAY_INDEX[parts.weekday]) &&
    hour >= WORKING_HOURS.from &&
    hour < WORKING_HOURS.to
  );
}
import { discountPercent, formatDate, formatEur, formatRsd, quote } from './pricing';
import { billableDays } from './rentalTimes';

export function whatsappUrl(text) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

// Kratak opis cene ("7 dana × 45€ (−15%) = 315€ · Dečije sedište 21€ · Ukupno …")
// na traženom jeziku — za mejl kupcu, napomenu vlasniku i WhatsApp poruke.
export function priceLine(t, lang, q) {
  return t.reservation.priceLine({
    days: q.days,
    daysWord: t.days(q.days),
    rate: formatEur(q.rate, lang),
    discount: discountPercent(q.tier),
    rental: formatEur(q.rental, lang),
    extras: q.extras.map((e) => `${t.extras[e.id]} ${e.cost ? formatEur(e.cost, lang) : t.reservation.free}`),
    total: formatEur(q.total, lang),
    rsd: formatRsd(q.total, lang),
  });
}

// Gotova WhatsApp poruka za brzu rezervaciju — vozilo, datumi (i vreme) i cena ako
// su izabrani. Dani se računaju kao u formi, pa je i cena ista.
export function bookingMessage({ t, lang, car, pickup, ret, pickupTime = '', returnTime = '', extraIds = [] }) {
  const days = billableDays(pickup, pickupTime, ret, returnTime);
  const at = (date, time) => (pickupTime && returnTime ? t.reservation.dateAt(formatDate(date, lang), time) : formatDate(date, lang));
  const dates = days > 0 ? { from: at(pickup, pickupTime), to: at(ret, returnTime) } : null;
  const price = days > 0 ? priceLine(t, lang, quote(car, days, extraIds)) : null;
  return t.reservation.whatsappBooking(car.name, dates, price);
}

export function questionMessage(t, car) {
  return t.reservation.whatsappQuestion(car.name);
}
