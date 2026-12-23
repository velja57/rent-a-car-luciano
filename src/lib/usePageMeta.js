import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { langFromPath, translatePath } from '../i18n/routes';

function setTag(selector, tagName, attributes) {
  let tag = document.head.querySelector(selector);
  if (!tag) {
    tag = document.createElement(tagName);
    document.head.append(tag);
  }
  Object.entries(attributes).forEach(([name, value]) => tag.setAttribute(name, value));
}

// Naslov taba, opis i adrese za Google na svakoj stranici (sajt je jedna HTML
// stranica, pa se ovo menja pri promeni rute). canonical: ista stranica sa izabranim
// datumima ili filterima (?od=…) nije nova stranica. hreflang: srpska i engleska verzija.
export function usePageMeta(title, description) {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = title;
    setTag('meta[property="og:title"]', 'meta', { property: 'og:title', content: title });
    if (description) {
      setTag('meta[name="description"]', 'meta', { name: 'description', content: description });
      setTag('meta[property="og:description"]', 'meta', { property: 'og:description', content: description });
    }
  }, [title, description]);

  useEffect(() => {
    const path = pathname.replace(/(.)\/$/, '$1');
    const { origin } = window.location;
    setTag('link[rel="canonical"]', 'link', { rel: 'canonical', href: origin + path });
    ['sr', 'en'].forEach((lang) => {
      const href = origin + (langFromPath(path) === lang ? path : translatePath(path, lang));
      setTag(`link[hreflang="${lang}"]`, 'link', { rel: 'alternate', hreflang: lang, href });
    });
  }, [pathname]);
}
