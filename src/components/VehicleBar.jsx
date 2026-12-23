import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';

// Telefon i tablet: cena i "Rezerviši" ostaju pri ruci dok kupac čita stranicu vozila.
// Traka se vidi kad glavno dugme (ctaRef) ode iznad ekrana, a sklanja se kod footera.
// Na širim ekranima panel sa cenom ionako prati skrol (VehiclePage.css).
export default function VehicleBar({ ctaRef, price, label, disabled, onReserve }) {
  const { t } = useI18n();
  const [ctaPassed, setCtaPassed] = useState(false);
  const [atFooter, setAtFooter] = useState(false);

  useEffect(() => {
    const cta = ctaRef.current;
    const footer = document.getElementById('kontakt');
    if (!cta || !footer) return undefined;
    // Donja granica je veoma nisko, pa se dugme računa kao "van ekrana" samo kad je
    // iznad njega (radi i kad kupac naglo preskoči deo stranice).
    const ctaObserver = new IntersectionObserver(([entry]) => setCtaPassed(!entry.isIntersecting), {
      rootMargin: '0px 0px 100000px 0px',
    });
    const footerObserver = new IntersectionObserver(([entry]) => setAtFooter(entry.isIntersecting));
    ctaObserver.observe(cta);
    footerObserver.observe(footer);
    return () => {
      ctaObserver.disconnect();
      footerObserver.disconnect();
    };
  }, [ctaRef]);

  if (!ctaPassed || atFooter) return null;

  return (
    <div className="vehicle-bar">
      <p className="vehicle-bar__price">
        <span>{label}</span>
        <strong>{price}</strong>
      </p>
      <button
        type="button"
        className="car-form__cta vehicle-bar__cta"
        disabled={disabled}
        onClick={(e) => onReserve(e.currentTarget)}
      >
        {disabled ? t.card.busyButton : t.card.reserve}
      </button>
    </div>
  );
}
