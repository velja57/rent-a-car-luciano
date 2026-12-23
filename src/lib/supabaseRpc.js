// Pozivi funkcija u bazi (Supabase RPC) za javni sajt: rezervacija, dostupnost,
// zauzeti termini i cenovnik. Kupcu ne treba ceo paket supabase-js (prijava,
// realtime…), pa se ovde šalje običan zahtev i stranica se brže učitava. Admin panel
// i dalje koristi supabaseClient.js.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Dok Supabase projekat nije podešen (vidi README_RESERVATIONS.md), ove env
// promenljive ne postoje — tada forma šalje rezervaciju preko WhatsApp-a.
export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured && import.meta.env.DEV) {
  console.warn(
    '[Supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY nisu podešeni — online rezervacije (baza + provera dostupnosti + email) su isključene, forma koristi samo WhatsApp. Vidi README_RESERVATIONS.md.',
  );
}

// Vraća { data, error } kao supabase.rpc() i nikad ne baca izuzetak. error.code je
// kod iz baze (npr. PGRST202 = funkcija sa tim parametrima ne postoji).
export async function rpc(name, params = {}) {
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    if (response.ok) return { data: body, error: null };
    return { data: null, error: { code: '', message: response.statusText, ...body } };
  } catch (e) {
    return { data: null, error: { code: '', message: String(e) } };
  }
}
