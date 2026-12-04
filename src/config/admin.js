/**
 * Kredensial gerbang admin.
 *
 * PENTING: aplikasi ini front-end + Supabase tanpa login Supabase, jadi ini
 * HANYA gerbang UI - bukan keamanan sungguhan. Kode JavaScript bisa dibaca siapa
 * pun yang membuka DevTools, dan anon key yang dipakai aplikasi mengizinkan
 * perubahan data master di tabel app_state. Kalau butuh proteksi nyata, gunakan
 * Supabase Auth + policy RLS berbasis user.
 */
export const ADMIN_USERNAME = "Administrator";
export const ADMIN_PASSWORD = "Password*14";
