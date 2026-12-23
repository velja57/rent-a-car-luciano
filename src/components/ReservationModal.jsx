import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EXTRAS, MAX_ADVANCE_MONTHS, MAX_ONLINE_DAYS, PHONE_DISPLAY, PHONE_HREF } from '../data/rental';
import { dictionaries, useI18n } from '../i18n';
import { bookingMessage, isWorkingNow, priceLine, questionMessage, whatsappUrl } from '../lib/contact';
import { extraPrice, formatDate, formatEur, formatRsd, quote, rentalDays, todayISO } from '../lib/pricing';
import { billableDays, defaultPickupTime, defaultReturnTime, graceUntil, isWorkday, pickupSlots, returnSlots } from '../lib/rentalTimes';
import { isSupabaseConfigured, rpc } from '../lib/supabaseRpc';
import { useBookedDates } from '../lib/useBookedDates';
import { useCallNotice } from '../lib/useCallNotice';
import CallNotice from './CallNotice';
import DateRangeFields from './DateRangeFields';
import ResponseTime from './ResponseTime';

// Gde kupac preuzima vozilo. Aerodrom automatski dodaje i uslugu dostave ("airport"
// u EXTRAS), pa cena uvek odgovara izboru.
const PLACES = ['office', 'airport', 'other'];

// Redosled polja u formi — posle neuspešnog slanja fokus ide na prvo pogrešno.
const FIELD_ORDER = ['dates', 'time', 'location', 'name', 'phone', 'email'];

// Koliko čekamo nakon poslednjeg unosa datuma pre nego što proverimo
// dostupnost u bazi (da ne pucamo zahtev na svaki pritisak tastera).
const AVAILABILITY_DEBOUNCE_MS = 450;

// Najkasniji datum preuzimanja preko sajta: danas + MAX_ADVANCE_MONTHS (isto u bazi).
function latestPickupISO() {
  const [y, m, d] = todayISO().split('-').map(Number);
  const months = y * 12 + (m - 1) + MAX_ADVANCE_MONTHS;
  return `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function formatExtraPrice(extra, car, t, lang) {
  const price = extraPrice(extra, car);
  if (!price) return t.reservation.free;
  return extra.per === 'day' ? `${formatEur(price, lang)} ${t.common.perDay}` : formatEur(price, lang);
}

function openInNewTab(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

const ICONS = {
  whatsapp: (
    <path
      d="M20 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1120 12zM9 10.5h6M9 13.5h4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  phone: (
    <path
      d="M5 4h3.5l1.5 4-2 1.5a11 11 0 005.5 5.5l1.5-2 4 1.5V18a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z"
      strokeLinejoin="round"
    />
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />,
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// Tri načina rezervacije, po važnosti: (1) online forma -> baza + mejl vlasniku
// i potvrda kupcu, (2) gotova WhatsApp poruka, (3) poziv. initialPickup /
// initialReturn: datumi već izabrani na stranici vozila/flote; initialPickupTime /
// initialReturnTime: vremena izabrana u Hero sekciji. onBooked: poziva se kad je
// rezervacija upisana (stranica tada ponovo učitava zauzetost vozila).
export default function ReservationModal({
  car,
  onClose,
  onBooked,
  triggerRef,
  initialPickup = '',
  initialReturn = '',
  initialPickupTime = '',
  initialReturnTime = '',
}) {
  const { lang, t, paths } = useI18n();
  const r = t.reservation;
  const modalRef = useRef(null);
  const closeButtonRef = useRef(null);
  const alternativesRef = useRef(null);
  const bookedRanges = useBookedDates(car.id);
  const startDatesValid =
    initialPickup >= todayISO() &&
    rentalDays(initialPickup, initialReturn) > 0 &&
    isWorkday(initialPickup) &&
    isWorkday(initialReturn);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    pickupDate: startDatesValid ? initialPickup : '',
    returnDate: startDatesValid ? initialReturn : '',
    pickupTime: startDatesValid ? initialPickupTime : '',
    returnTime: startDatesValid ? initialReturnTime : '',
    place: 'office',
    otherLocation: '',
    flight: '',
    note: '',
  });
  const [extraIds, setExtraIds] = useState([]);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);
  const [whatsappOpened, setWhatsappOpened] = useState(false);
  const { showCallNotice, handleCallClick, handleMouseLeave } = useCallNotice();
  const [availability, setAvailability] = useState('idle'); // idle | checking | available | unavailable | error
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const workingNow = isWorkingNow();

  useEffect(() => {
    // Fokus na prozor, a ne na polje: na telefonu bi se odmah otvorila tastatura
    // preko datuma koji se biraju prvi.
    modalRef.current?.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
      // Tab ostaje unutar forme (ne odlazi na stranicu iza nje).
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusable = [
        ...modalRef.current.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, summary'),
      ].filter((el) => el.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const inside = modalRef.current.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
      triggerRef?.current?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, triggerRef]);

  useEffect(() => {
    if (sent) closeButtonRef.current?.focus();
  }, [sent]);

  // Vreme: nude se samo slobodni termini (svakog dana 08–20, ne u prošlosti,
  // ne u tuđem terminu + 2 h pripreme). Ako izabrano vreme prestane da važi
  // (promena datuma), forma uzima podrazumevano.
  const pickupOptions = pickupSlots(form.pickupDate, bookedRanges);
  const pickupTime = pickupOptions.includes(form.pickupTime) ? form.pickupTime : defaultPickupTime(pickupOptions);
  const returnOptions = returnSlots(form.pickupDate, pickupTime, form.returnDate, bookedRanges);
  const returnTime = returnOptions.includes(form.returnTime)
    ? form.returnTime
    : defaultReturnTime(returnOptions, pickupTime);
  const datesChosen = Boolean(form.pickupDate && form.returnDate);

  // Provera dostupnosti vozila za izabrani period — radi samo kad je
  // Supabase podešen i kad su oba datuma popunjena i u ispravnom redosledu.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const { pickupDate, returnDate } = form;
    if (!pickupDate || !returnDate || returnDate <= pickupDate) {
      setAvailability('idle');
      return;
    }

    let cancelled = false;
    setAvailability('checking');
    const timer = setTimeout(async () => {
      const dates = { p_car_id: car.id, p_pickup: pickupDate, p_return: returnDate };
      let { data, error } =
        pickupTime && returnTime
          ? await rpc('is_car_available', { ...dates, p_pickup_time: pickupTime, p_return_time: returnTime })
          : await rpc('is_car_available', dates);
      // Baza još bez provere po vremenu (schema.sql nije pokrenut) — samo datumi.
      if (error?.code === 'PGRST202') ({ data, error } = await rpc('is_car_available', dates));
      if (cancelled) return;
      if (error) {
        setAvailability('error');
        return;
      }
      setAvailability(data ? 'available' : 'unavailable');
    }, AVAILABILITY_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form.pickupDate, form.returnDate, pickupTime, returnTime, car.id]);

  // Greška ispod polja nestaje čim kupac počne da ga ispravlja.
  const setField = (field) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const setDates = ({ pickup, ret }) => {
    setForm((f) => ({ ...f, pickupDate: pickup, returnDate: ret }));
    setErrors((prev) => ({ ...prev, pickupDate: undefined, returnDate: undefined, time: undefined }));
  };

  const setTime = (field) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((prev) => ({ ...prev, time: undefined }));
  };

  const toggleExtra = (id) =>
    setExtraIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const setPlace = (place) => {
    setForm((f) => ({ ...f, place }));
    setExtraIds((ids) => {
      const rest = ids.filter((id) => id !== 'airport');
      return place === 'airport' ? [...rest, 'airport'] : rest;
    });
    setErrors((prev) => ({ ...prev, location: undefined }));
  };
  // Dostava izabrana uz mesto preuzimanja se ne broji kao dodatak koji je kupac sam čekirao.
  const optionalExtras = extraIds.length - (form.place === 'airport' ? 1 : 0);
  const location = { office: r.defaultLocation, airport: r.places.airport, other: form.otherLocation.trim() }[form.place];

  // Dan najma = 24 h od preuzimanja; vraćanje do 59 min kasnije se ne računa.
  const days = billableDays(form.pickupDate, pickupTime, form.returnDate, returnTime);
  const extraDay = days > rentalDays(form.pickupDate, form.returnDate);
  const priceQuote = days > 0 ? quote(car, days, extraIds) : null;

  const validate = () => {
    const e = r.errors;
    const next = {};
    if (!form.name.trim()) next.name = e.name;
    // Najmanje 6 cifara (razmaci i znaci + / ( ) - su dozvoljeni, ali se ne broje).
    if (!/^[0-9+\s/()-]{6,}$/.test(form.phone) || form.phone.replace(/\D/g, '').length < 6) next.phone = e.phone;
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = e.email;

    if (!form.pickupDate) next.pickupDate = e.pickup;
    else if (form.pickupDate < todayISO()) next.pickupDate = e.pickupPast;
    else if (form.pickupDate > latestPickupISO()) next.pickupDate = e.tooFar(MAX_ADVANCE_MONTHS);

    if (!form.returnDate) next.returnDate = e.return;
    else if (form.pickupDate && form.returnDate <= form.pickupDate) {
      next.returnDate = e.returnOrder;
    } else if (days > MAX_ONLINE_DAYS) {
      next.returnDate = e.tooLong(MAX_ONLINE_DAYS);
    }

    if (datesChosen && !next.pickupDate && !next.returnDate && (!pickupTime || !returnTime)) {
      next.time = e.time;
    }

    if (!location) next.location = e.location;

    setErrors(next);
    if (Object.keys(next).length === 0) return true;
    focusFirstError(next);
    return false;
  };

  // Dugme za slanje je na dnu duge forme, pa se vraćamo na prvo polje sa greškom.
  const focusFirstError = (found) => {
    const wrong = { ...found, dates: found.pickupDate ?? found.returnDate };
    const field = FIELD_ORDER.find((key) => wrong[key]);
    requestAnimationFrame(() => {
      const box = modalRef.current?.querySelector(`[data-field="${field}"]`);
      box?.scrollIntoView({ block: 'center' });
      box?.querySelector('input, select, button')?.focus({ preventScroll: true });
    });
  };

  // Postavlja grešku koju je vratila baza i vodi kupca na to polje.
  const showFieldError = (field, message) => {
    setErrors((prev) => ({ ...prev, [field]: message }));
    focusFirstError({ [field]: message });
  };

  // (2) WhatsApp: kratka gotova poruka sa vozilom, datumima i cenom.
  const openBookingWhatsApp = () => {
    openInNewTab(
      whatsappUrl(bookingMessage({ t, lang, car, pickup: form.pickupDate, ret: form.returnDate, pickupTime, returnTime, extraIds })),
    );
    setWhatsappOpened(true);
  };

  // Pun opis rezervacije iz forme — posle slanja, ako slanje ne uspe, ili kad
  // sajt nije povezan sa bazom (tada forma ide preko WhatsApp-a).
  const openFullWhatsApp = () => {
    const w = r.whatsapp;
    const lines = [
      w.greeting,
      '',
      `${w.car}: ${car.name}`,
      `${w.name}: ${form.name.trim()}`,
      `${w.email}: ${form.email.trim()}`,
      `${w.phone}: ${form.phone.trim()}`,
      `${w.pickup}: ${[form.pickupDate, pickupTime].filter(Boolean).join(' ')}`,
      `${w.return}: ${[form.returnDate, returnTime].filter(Boolean).join(' ')}`,
      `${w.location}: ${location}`,
    ];
    if (form.place === 'airport' && form.flight.trim()) lines.push(`${r.flight}: ${form.flight.trim()}`);
    if (priceQuote) lines.push(`${w.price}: ${priceLine(t, lang, priceQuote)}`);
    if (form.note.trim()) lines.push(`${w.note}: ${form.note.trim()}`);
    openInNewTab(whatsappUrl(lines.join('\n')));
    setWhatsappOpened(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    // Sajt nije povezan sa bazom (npr. preview bez Supabase podešavanja) —
    // rezervacija iz forme ide preko WhatsApp-a, da kupac ne ostane bez odgovora.
    if (!isSupabaseConfigured) {
      openFullWhatsApp();
      return;
    }

    if (availability === 'unavailable') {
      showFieldError('returnDate', r.errors.unavailable);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    // Napomena za vlasnika (admin panel, mejl vlasniku) je uvek na srpskom.
    const sr = dictionaries.sr;
    const ownerNote = [
      form.note.trim(),
      form.place === 'airport' && form.flight.trim() && `${sr.reservation.flight}: ${form.flight.trim()}`,
      priceQuote && `Iznos: ${priceLine(sr, 'sr', priceQuote)}`,
      lang !== 'sr' && 'Jezik kupca: engleski',
    ]
      .filter(Boolean)
      .join(' | ');

    const params = {
      p_car_id: car.id,
      p_car_name: car.name,
      p_customer_name: form.name.trim(),
      p_email: form.email.trim(),
      p_phone: form.phone.trim(),
      // Datum rođenja se više ne traži (uzrast se proverava pri preuzimanju).
      p_dob: null,
      p_pickup: form.pickupDate,
      p_return: form.returnDate,
      p_location: location,
      p_note: ownerNote,
    };
    // Jezik i opis cene idu u mejl potvrde kupcu (na njegovom jeziku). Iznos koji
    // je kupac video u formi i izabrani dodaci se upisuju i kao podaci — admin
    // panel ih prikazuje i sabira u finansijama (admin ih može izmeniti).
    const withPrice = {
      ...params,
      p_language: lang,
      p_price_summary: priceQuote ? priceLine(t, lang, priceQuote) : null,
      p_total_price: priceQuote ? priceQuote.total : null,
      p_extras: extraIds.length > 0 ? extraIds : null,
    };
    let { data, error } = await rpc('create_reservation', {
      ...withPrice,
      p_pickup_time: pickupTime,
      p_return_time: returnTime,
    });
    // Ako SQL izmena iz supabase/schema.sql još nije pokrenuta, funkcija ne zna
    // za nova polja (PGRST202) — rezervacija ide po starom, bez njih.
    if (error?.code === 'PGRST202') {
      ({ data, error } = await rpc('create_reservation', withPrice));
    }
    if (error?.code === 'PGRST202') {
      ({ data, error } = await rpc('create_reservation', params));
    }

    setSubmitting(false);

    if (error) {
      setSubmitError(r.errors.submit);
      return;
    }

    if (!data?.success) {
      if (data?.reason === 'unavailable') {
        setAvailability('unavailable');
        showFieldError('returnDate', r.errors.unavailable);
      } else if (data?.reason === 'too_long') {
        showFieldError('returnDate', r.errors.tooLong(MAX_ONLINE_DAYS));
      } else if (data?.reason === 'too_far') {
        showFieldError('pickupDate', r.errors.tooFar(MAX_ADVANCE_MONTHS));
      } else if (data?.reason === 'invalid_time') {
        showFieldError('time', r.errors.invalidTime);
      } else if (data?.reason === 'too_many') {
        setSubmitError(r.errors.tooMany);
      } else if (data?.reason === 'rate_limited') {
        setSubmitError(r.errors.busy);
      } else {
        setSubmitError(r.errors.submit);
      }
      return;
    }

    setSent(true);
    onBooked?.();
  };

  const submitLabel = !isSupabaseConfigured
    ? r.fallbackWhatsapp
    : submitting
      ? r.sending
      : priceQuote
        ? r.submitWithTotal(formatEur(priceQuote.total, lang))
        : r.submit;

  // Portal u <body>: roditelj .car-form ima backdrop-filter/transform, što bi
  // fixed overlay zarobilo unutar kartice forme umesto preko celog ekrana.
  return createPortal(
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reservation-title" tabIndex={-1} ref={modalRef}>
        <button type="button" className="modal__close" aria-label={t.common.close} onClick={onClose} ref={closeButtonRef}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>

        {sent ? (
          <div className="reservation-success">
            <h2 className="modal__title" id="reservation-title">
              {r.successTitle}
            </h2>
            <p className="modal__description">
              {r.successText[0]}
              <strong>{car.name}</strong>
              {r.successText[1]}
            </p>
            <dl className="booking-recap">
              {[
                [t.common.pickup, r.dateAt(formatDate(form.pickupDate, lang), pickupTime)],
                [t.common.return, r.dateAt(formatDate(form.returnDate, lang), returnTime)],
                [r.location, location],
                priceQuote && [r.recapTotal, formatEur(priceQuote.total, lang)],
              ]
                .filter(Boolean)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
            <div className="reservation-success__actions">
              <button type="button" className="car-form__more" onClick={openFullWhatsApp}>
                {r.alsoWhatsapp}
              </button>
              <button type="button" className="car-form__cta" onClick={onClose}>
                {t.common.close}
              </button>
            </div>
          </div>
        ) : (
          <>
            <span className="modal__eyebrow">{r.eyebrow}</span>
            <h2 className="modal__title" id="reservation-title">
              {car.name}
            </h2>

            {/* (1) Glavna opcija: online rezervacija */}
            <div className="booking-main-head">
              <span className="booking-main-head__title">{r.onlineTitle}</span>
              <span className="booking-main-head__badge">{r.onlineBadge}</span>
            </div>
            <p className="modal__description booking-intro">{r.onlineIntro}</p>
            <button
              type="button"
              className="booking-link booking-jump"
              onClick={() => alternativesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              {r.altJump} ↓
            </button>

            <form className="reservation-form booking-form" onSubmit={handleSubmit} noValidate>
              <div className="reservation-form__field" data-field="dates">
                <DateRangeFields
                  pickup={form.pickupDate}
                  ret={form.returnDate}
                  onChange={setDates}
                  booked={bookedRanges}
                />
                {(errors.pickupDate || errors.returnDate) && (
                  <em className="reservation-form__error" role="alert">
                    {errors.pickupDate ?? errors.returnDate}
                  </em>
                )}
              </div>

              {datesChosen && (
                <div className="reservation-form__field" data-field="time">
                  <div className="reservation-form__row reservation-form__row--times">
                    <label className="reservation-form__field">
                      <span>{r.pickupTime}</span>
                      {pickupOptions.length > 0 ? (
                        <select value={pickupTime} onChange={setTime('pickupTime')}>
                          {pickupOptions.map((time) => (
                            <option key={time} value={time}>
                              {time}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <em className="reservation-form__error">{r.noPickupTimes}</em>
                      )}
                    </label>
                    <label className="reservation-form__field">
                      <span>{r.returnTime}</span>
                      {returnOptions.length > 0 ? (
                        <select value={returnTime} onChange={setTime('returnTime')}>
                          {returnOptions.map((time) => (
                            <option key={time} value={time}>
                              {time}
                            </option>
                          ))}
                        </select>
                      ) : (
                        pickupTime && <em className="reservation-form__error">{r.noReturnTimes}</em>
                      )}
                    </label>
                  </div>
                  {extraDay && <p className="reservation-form__note">{r.extraDay(graceUntil(pickupTime))}</p>}
                  <p className="reservation-form__note">{r.hoursNote(PHONE_DISPLAY)}</p>
                  {errors.time && (
                    <em className="reservation-form__error" role="alert">
                      {errors.time}
                    </em>
                  )}
                </div>
              )}

              {isSupabaseConfigured && availability !== 'idle' && (
                <p
                  className={`reservation-form__availability reservation-form__availability--${availability}`}
                  aria-live="polite"
                >
                  {r.availability[availability]}
                </p>
              )}

              <fieldset className="booking-place" data-field="location">
                <legend>{r.location}</legend>
                <div className="booking-place__options">
                  {PLACES.map((place) => (
                    <label key={place} className="booking-place__option">
                      <input
                        type="radio"
                        name="place"
                        value={place}
                        checked={form.place === place}
                        onChange={() => setPlace(place)}
                      />
                      <span>
                        <strong>{r.places[place]}</strong>
                        <small>
                          {place === 'airport'
                            ? formatExtraPrice(EXTRAS.find((e) => e.id === 'airport'), car, t, lang)
                            : r.placeHints[place]}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
                {form.place === 'airport' && (
                  <label className="reservation-form__field">
                    <span>{r.flightLabel}</span>
                    <input type="text" maxLength={20} autoComplete="off" value={form.flight} onChange={setField('flight')} />
                  </label>
                )}
                {form.place === 'other' && (
                  <label className="reservation-form__field">
                    <span>{r.otherLocation}</span>
                    <input
                      type="text"
                      maxLength={200}
                      autoComplete="street-address"
                      aria-invalid={Boolean(errors.location)}
                      value={form.otherLocation}
                      onChange={(e) => {
                        setField('otherLocation')(e);
                        setErrors((prev) => ({ ...prev, location: undefined }));
                      }}
                    />
                  </label>
                )}
                {errors.location && (
                  <em className="reservation-form__error" role="alert">
                    {errors.location}
                  </em>
                )}
              </fieldset>

              <label className="reservation-form__field" data-field="name">
                <span>{r.name}</span>
                <input
                  type="text"
                  autoComplete="name"
                  aria-invalid={Boolean(errors.name)}
                  maxLength={120}
                  value={form.name}
                  onChange={setField('name')}
                />
                {errors.name && (
                  <em className="reservation-form__error" role="alert">
                    {errors.name}
                  </em>
                )}
              </label>

              <div className="reservation-form__row">
                <label className="reservation-form__field" data-field="phone">
                  <span>{r.phone}</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-invalid={Boolean(errors.phone)}
                    maxLength={40}
                    value={form.phone}
                    onChange={setField('phone')}
                  />
                  {errors.phone && (
                    <em className="reservation-form__error" role="alert">
                      {errors.phone}
                    </em>
                  )}
                </label>
                <label className="reservation-form__field" data-field="email">
                  <span>{r.email}</span>
                  <input
                    type="email"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    maxLength={254}
                    value={form.email}
                    onChange={setField('email')}
                  />
                  {errors.email && (
                    <em className="reservation-form__error" role="alert">
                      {errors.email}
                    </em>
                  )}
                </label>
              </div>

              <details className="booking-more">
                <summary>
                  {r.more}
                  {optionalExtras > 0 && <span className="booking-more__count">{optionalExtras}</span>}
                </summary>
                <fieldset className="reservation-extras">
                  <legend>{r.extras}</legend>
                  {EXTRAS.map((extra) => (
                    <label className="reservation-extras__item" key={extra.id}>
                      <input
                        type="checkbox"
                        checked={extraIds.includes(extra.id)}
                        // Dostava je već izabrana gore, uz mesto preuzimanja.
                        disabled={extra.id === 'airport' && form.place === 'airport'}
                        onChange={() => toggleExtra(extra.id)}
                      />
                      <span className="reservation-extras__label">{t.extras[extra.id]}</span>
                      <span className="reservation-extras__price">{formatExtraPrice(extra, car, t, lang)}</span>
                    </label>
                  ))}
                </fieldset>
                <label className="reservation-form__field">
                  <span>{r.note}</span>
                  <textarea rows={3} maxLength={1000} value={form.note} onChange={setField('note')} />
                </label>
              </details>

              {priceQuote && (
                <div className="reservation-summary" aria-live="polite">
                  <div className="reservation-summary__row">
                    <span>
                      {r.summaryRental(days, t.days(days), formatEur(priceQuote.rate, lang))}
                      {priceQuote.discount > 0 && (
                        <em className="reservation-summary__discount">−{priceQuote.discount}%</em>
                      )}
                    </span>
                    <span>{formatEur(priceQuote.rental, lang)}</span>
                  </div>
                  {priceQuote.extras.map((extra) => (
                    <div className="reservation-summary__row" key={extra.id}>
                      <span>
                        {t.extras[extra.id]}
                        {extra.per === 'day' && extra.price > 0 && ` (${days} × ${formatEur(extra.price, lang)})`}
                      </span>
                      <span>{extra.cost ? formatEur(extra.cost, lang) : r.free}</span>
                    </div>
                  ))}
                  <div className="reservation-summary__total">
                    <span>{r.summaryTotal}</span>
                    <span>
                      <strong>{formatEur(priceQuote.total, lang)}</strong>
                      <small>≈ {formatRsd(priceQuote.total, lang)}</small>
                    </span>
                  </div>
                  {priceQuote.pricedAs && (
                    <p className="reservation-summary__note">{t.common.pricedAs(priceQuote.pricedAs)}</p>
                  )}
                  {priceQuote.savings > 0 && (
                    <p className="reservation-summary__note reservation-summary__note--save">
                      {r.summarySavings(formatEur(priceQuote.savings, lang))}
                    </p>
                  )}
                  <p className="reservation-summary__note">
                    {r.summaryDeposit(car.deposit ? formatEur(car.deposit, lang) : t.common.noDeposit)}
                  </p>
                </div>
              )}

              {/* Uzrast i dokumenta se proveravaju pri preuzimanju (forma ih ne traži). */}
              <p className="reservation-form__note">{r.documentsNote(car.minAge)}</p>

              {submitError && (
                <div className="booking-error">
                  <p className="reservation-form__error reservation-form__error--block">{submitError}</p>
                  <button type="button" className="car-form__more" onClick={openFullWhatsApp}>
                    {r.fallbackWhatsapp}
                  </button>
                </div>
              )}

              <button
                type="submit"
                className="car-form__cta reservation-form__submit"
                disabled={submitting || availability === 'checking'}
              >
                {submitLabel}
              </button>

              {/* Uslovi i privatnost se otvaraju u novom tabu, da forma ostane popunjena. */}
              <p className="reservation-form__legal">
                {r.legalNotice[0]}
                <a href={paths.terms} target="_blank" rel="noopener noreferrer">
                  {r.legalTerms}
                </a>
                {r.legalNotice[1]}
                <a href={paths.privacy} target="_blank" rel="noopener noreferrer">
                  {r.legalPrivacy}
                </a>
                {r.legalNotice[2]}
              </p>

              <ul className="booking-trust">
                {r.trust.map((item) => (
                  <li key={item}>
                    <Icon name="check" />
                    {item}
                  </li>
                ))}
              </ul>
            </form>

            {/* (2) WhatsApp i (3) poziv */}
            <div className="booking-alt" ref={alternativesRef}>
              <div className="booking-alt__divider">
                <span>{r.altDivider}</span>
              </div>
              <ResponseTime className="response-time--center" />

              <button
                type="button"
                className="booking-direct__btn booking-direct__btn--whatsapp"
                onClick={openBookingWhatsApp}
              >
                <Icon name="whatsapp" />
                <span>
                  <strong>{r.whatsappBook}</strong>
                  <small>{r.whatsappBookHint}</small>
                </span>
              </button>

              {whatsappOpened && (
                <p className="booking-direct__notice" aria-live="polite">
                  {r.whatsappOpened}
                </p>
              )}

              <div className="booking-call-wrap" onMouseLeave={handleMouseLeave}>
                <a className="booking-call" href={PHONE_HREF} onClick={handleCallClick}>
                  <span className={`booking-call__status${workingNow ? ' booking-call__status--open' : ''}`}>
                    <i aria-hidden="true" />
                    {workingNow ? r.callOpen : r.callClosed}
                  </span>
                  <span className="booking-call__main">
                    <span className="booking-call__icon">
                      <Icon name="phone" />
                    </span>
                    <span className="booking-call__text">
                      <strong>{r.callTitle}</strong>
                      <span className="booking-call__number">{PHONE_DISPLAY}</span>
                    </span>
                  </span>
                  <small className="booking-call__hint">
                    {r.callText} {r.callHint}
                  </small>
                </a>

                {showCallNotice && <CallNotice />}
              </div>

              <button
                type="button"
                className="booking-link booking-direct__question"
                onClick={() => openInNewTab(whatsappUrl(questionMessage(t, car)))}
              >
                {r.askQuestion}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
