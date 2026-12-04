import { createClient } from "@supabase/supabase-js";

/**
 * Koneksi Supabase untuk penyimpanan bersama (master agent + riwayat CO).
 *
 * Kredensial dibaca dari environment Vite:
 *  - VITE_SUPABASE_URL
 *  - VITE_SUPABASE_ANON_KEY
 *
 * Bila salah satu tidak diisi (misalnya saat `npm test` atau `npm run dev`
 * tanpa file .env), `cloudEnabled` bernilai false dan aplikasi tetap berjalan
 * seperti sebelumnya memakai localStorage saja.
 */

const env = import.meta.env || {};
const url = env.VITE_SUPABASE_URL;
const anonKey = env.VITE_SUPABASE_ANON_KEY;

export const cloudEnabled = Boolean(url && anonKey);

/** Satu tabel key-value; nilainya JSON (override master / riwayat per site). */
export const CLOUD_TABLE = "app_state";

export const supabase = cloudEnabled
  ? createClient(url, anonKey, { auth: { persistSession: false } })
  : null;

/** Baca satu baris. `value` null berarti baris belum ada. */
export async function readCloudState(key) {
  if (!supabase) return { ok: false, reason: "disabled", value: null };
  try {
    const { data, error } = await supabase
      .from(CLOUD_TABLE)
      .select("value")
      .eq("key", key)
      .maybeSingle();

    if (error) return { ok: false, reason: error.message, value: null };
    return { ok: true, value: data ? data.value : null };
  } catch (error) {
    return { ok: false, reason: String(error?.message || error), value: null };
  }
}

/** Tulis (upsert) satu baris. Tidak pernah melempar error. */
export async function writeCloudState(key, value) {
  if (!supabase) return { ok: false, reason: "disabled" };
  try {
    const { error } = await supabase
      .from(CLOUD_TABLE)
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });

    if (error) {
      console.warn(`[cloud] gagal menyimpan "${key}":`, error.message);
      return { ok: false, reason: error.message };
    }
    return { ok: true };
  } catch (error) {
    console.warn(`[cloud] gagal menyimpan "${key}":`, error);
    return { ok: false, reason: String(error?.message || error) };
  }
}
