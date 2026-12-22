import { useEffect, useRef, useState } from 'react';
import { testimonials } from '../data/testimonials';
import { useI18n } from '../i18n';
import { perkFacts } from '../lib/perks';
import { formatEur } from '../lib/pricing';
import PerkIcon from './PerkIcon';

// Boje avatara sa inicijalom, redom po recenziji (plave trake iz logoa, src/index.css).
const avatarColors = ['var(--brand-sky)', 'var(--brand-cyan)', 'var(--brand-white)'];

export default function WhyUs() {
  const { t, lang } = useI18n();
  // Pogodnosti (tekstovi u rečnicima, whyUs.items); cene i brojevi iz cenovnika i flote.
  const items = t.whyUs.items(perkFacts(), (amount) => formatEur(amount, lang));
  const gridRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="zasto-mi" className="why-us">
      <div className="container why-us__inner">
        <div className="why-us__panel">
          <span className="why-us__eyebrow">{t.nav.whyUs}</span>
          <h2 className="why-us__title">{t.whyUs.title}</h2>
          <p className="why-us__subtitle">{t.whyUs.subtitle}</p>
          <div className={`why-us__grid${visible ? ' why-us__grid--visible' : ''}`} ref={gridRef}>
            {items.map((item, i) => (
              <div className="why-us__card" key={item.id} style={{ transitionDelay: `${i * 60}ms` }}>
                <PerkIcon name={item.id} className="why-us__icon" />
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="why-us__testimonials">
          <div className="why-us__testimonials-head">
            <svg className="why-us__google-icon" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.9-2.26 5.36-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <h3 className="why-us__testimonials-title">{t.whyUs.testimonialsTitle}</h3>
          </div>
          <p className="why-us__testimonials-note">{t.whyUs.testimonialsNote}</p>
          <div className="why-us__testimonials-grid">
            {testimonials.map((item, i) => (
              <div className="why-us__testimonial" key={item.name}>
                <div className="why-us__testimonial-head">
                  <span className="why-us__testimonial-avatar" style={{ background: avatarColors[i % avatarColors.length] }}>
                    {item.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="why-us__testimonial-author-block">
                    <span className="why-us__testimonial-author">{item.name}</span>
                    <span className="why-us__testimonial-stars" aria-hidden="true">
                      {'★'.repeat(item.stars)}
                    </span>
                  </div>
                </div>
                <p className="why-us__testimonial-text">{item.text[lang]}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
