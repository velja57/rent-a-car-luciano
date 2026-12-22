import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { useToast } from '../components/Toast';
import { adminApi } from './adminApi';
import { vehicleById } from './labels';

const CHECK_EVERY_MS = 60_000;

// Nove rezervacije sa sajta koje admin još nije video. Proverava se pri otvaranju
// panela, svakog minuta i kad se vratiš na tab. Koristi ga samo AdminLayout, a
// stranice čitaju isti rezultat preko useNews() ispod.
export function useNewReservations() {
  const [state, setState] = useState({ rows: [], total: 0, error: null });
  const toast = useToast();
  const known = useRef(null); // ID-jevi iz prethodne provere (null = prva provera)

  const check = useCallback(async () => {
    try {
      const { rows, total } = await adminApi.newReservations();
      const fresh = known.current ? rows.filter((r) => !known.current.has(r.id)) : [];
      known.current = new Set(rows.map((r) => r.id));
      setState({ rows, total, error: null });
      if (fresh.length === 1) {
        toast.success(`Nova rezervacija: ${fresh[0].customer_name}, ${vehicleById(fresh[0].car_id)?.name ?? fresh[0].car_name}`);
      } else if (fresh.length > 1) {
        toast.success(`Stiglo je novih rezervacija: ${fresh.length}`);
      }
    } catch (error) {
      // Stari spisak ostaje prikazan (npr. kratak prekid interneta).
      setState((s) => ({ ...s, error }));
    }
  }, [toast]);

  useEffect(() => {
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  const markSeen = useCallback(
    async (ids) => {
      if (ids.length === 0) return;
      try {
        await adminApi.markSeen(ids);
        await check();
      } catch (error) {
        toast.error(error.message);
      }
    },
    [check, toast],
  );

  return { ...state, markSeen };
}

export const useNews = () => useOutletContext();
