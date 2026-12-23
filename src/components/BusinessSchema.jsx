import { COMPANY } from '../data/company';
import { INSTAGRAM_URL, WHATSAPP_NUMBER, WORKING_HOURS } from '../data/rental';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hour = (h) => `${String(h).padStart(2, '0')}:00`;

// Podaci o firmi za Google (schema.org, AutoRental): naziv, adresa, telefon i radno
// vreme. Ne vide se na stranici; čitaju se iz istih podataka kao ostatak sajta.
export default function BusinessSchema() {
  const [street, district, city] = COMPANY.address.split(', ');
  const data = {
    '@context': 'https://schema.org',
    '@type': 'AutoRental',
    name: COMPANY.name,
    url: window.location.origin,
    image: `${window.location.origin}/og.jpg`,
    telephone: `+${WHATSAPP_NUMBER}`,
    address: { '@type': 'PostalAddress', streetAddress: street, addressLocality: `${district}, ${city}`, addressCountry: 'RS' },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: WORKING_HOURS.weekdays.map((day) => DAYS[day - 1]),
      opens: hour(WORKING_HOURS.from),
      closes: hour(WORKING_HOURS.to),
    },
    sameAs: [INSTAGRAM_URL],
  };
  return <script type="application/ld+json">{JSON.stringify(data)}</script>;
}
