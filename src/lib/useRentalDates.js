import { useSearchParams } from 'react-router';
import { billableDays, defaultPickupTime, defaultReturnTime, pickupSlots, returnSlots, TIME_SLOTS } from './rentalTimes';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function readDate(params, key) {
  const value = params.get(key) ?? '';
  return ISO_DATE.test(value) ? value : '';
}

// Izabrani datumi i vreme najma žive u URL-u (?od=…&do=…&vreme-od=…&vreme-do=…),
// pa ostaju sačuvani pri prelasku sa liste vozila na stranicu vozila i nazad, i
// mogu da se podele. Vreme utiče na broj dana, a time i na cenu, pa ga sve
// stranice čitaju odavde.
// withTimes: stranica ima polja za vreme (početna), pa uvek važi i podrazumevano.
// Bez toga vreme postoji samo ako je već izabrano; inače je prazno.
export function useRentalDates({ withTimes = false } = {}) {
  const [params, setParams] = useSearchParams();
  const pickup = readDate(params, 'od');
  const ret = readDate(params, 'do');

  const pickupParam = params.get('vreme-od') ?? '';
  const returnParam = params.get('vreme-do') ?? '';
  const hasTimes = withTimes || Boolean(pickupParam || returnParam);
  const pickupOptions = pickup ? pickupSlots(pickup, []) : TIME_SLOTS;
  const chosenPickup = pickupOptions.includes(pickupParam) ? pickupParam : defaultPickupTime(pickupOptions);
  const returnOptions = pickup && ret ? returnSlots(pickup, chosenPickup, ret, []) : TIME_SLOTS;
  const chosenReturn = returnOptions.includes(returnParam) ? returnParam : defaultReturnTime(returnOptions, chosenPickup);
  const pickupTime = hasTimes ? chosenPickup : '';
  const returnTime = hasTimes ? chosenReturn : '';

  const setDates = (next) => {
    setParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        if (next.pickup) updated.set('od', next.pickup);
        else updated.delete('od');
        if (next.ret) updated.set('do', next.ret);
        else updated.delete('do');
        // Obrisani datumi: ni staro vreme ne sme neprimetno da utiče na sledeću cenu.
        if (!next.pickup && !next.ret) ['vreme-od', 'vreme-do'].forEach((key) => updated.delete(key));
        return updated;
      },
      { replace: true },
    );
  };

  return {
    pickup,
    ret,
    pickupTime,
    returnTime,
    pickupOptions,
    returnOptions,
    days: billableDays(pickup, pickupTime, ret, returnTime),
    setDates,
  };
}

export function datesQuery({ pickup, ret, pickupTime, returnTime } = {}) {
  if (!pickup || !ret) return '';
  const query = new URLSearchParams({ od: pickup, do: ret });
  if (pickupTime && returnTime) {
    query.set('vreme-od', pickupTime);
    query.set('vreme-do', returnTime);
  }
  return `?${query}`;
}
