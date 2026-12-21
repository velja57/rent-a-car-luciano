import { useEffect, useRef, useState } from 'react';

// Koliko čekamo da se Viber otvori pre nego što ponudimo drugi način.
const WAIT_MS = 1600;

// "viber://" link radi samo ako je Viber instaliran, a browser ne javlja kad nije.
// Zato posle klika čekamo: ako se Viber otvori (ili browser pita da li da ga
// otvori), stranica gubi fokus i sve je u redu. Ako se ništa ne desi, notOpened
// postaje true i prikazuje se poruka sa brojem i linkom za preuzimanje.
export function useViberLink() {
  const [notOpened, setNotOpened] = useState(false);
  const stopWaiting = useRef(null);

  useEffect(() => () => stopWaiting.current?.(), []);

  const handleViberClick = () => {
    stopWaiting.current?.();
    setNotOpened(false);

    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
    };
    const timer = setTimeout(() => {
      stop();
      setNotOpened(true);
    }, WAIT_MS);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    stopWaiting.current = stop;
  };

  return { notOpened, handleViberClick, closeNotice: () => setNotOpened(false) };
}
