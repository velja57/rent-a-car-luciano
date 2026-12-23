import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured } from './supabaseRpc';

// Ceo Supabase klijent (prijava i podaci) — koristi ga samo admin panel. Javni sajt
// poziva bazu preko supabaseRpc.js. null dok Supabase nije podešen.
export { isSupabaseConfigured };

export const supabase = isSupabaseConfigured
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
  : null;
