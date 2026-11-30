/**
 * Klien Web Worker: mengubah pesan postMessage menjadi Promise ber-id.
 * Worker-nya dijalankan sebagai modul supaya bisa meng-import src/utils/*.
 */

export const WORKER_SUPPORTED = typeof Worker !== "undefined";

let worker = null;
let sequence = 0;
const pending = new Map();

function failAll(message) {
  pending.forEach((entry) => entry.reject(new Error(message)));
  pending.clear();
}

function getWorker() {
  if (worker) return worker;

  worker = new Worker(new URL("../workers/checker.worker.js", import.meta.url), {
    type: "module",
  });

  worker.onmessage = (event) => {
    const { id } = event.data || {};
    const entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    entry.resolve(event.data);
  };

  worker.onerror = (event) => {
    failAll((event && event.message) || "Web Worker gagal dijalankan.");
    worker = null;
  };

  return worker;
}

function call(message, transfer) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    try {
      getWorker().postMessage({ ...message, id }, transfer || []);
    } catch (err) {
      pending.delete(id);
      reject(err);
    }
  });
}

/**
 * Parse satu file log (buffer) milik satu site di worker; baris mentah tetap
 * tinggal di worker, dipisah per site.
 * Buffer ditransfer (bukan disalin) supaya file besar tidak menyalin 40-50 MB
 * lewat main thread.
 */
export function parseLogInWorker(site, kind, buffer) {
  return call({ type: "parse", site, kind, buffer }, [buffer]);
}

/**
 * Parse satu file Schedule di worker. `site` menentukan sheet & kolom schedule
 * (Jakarta E / Jogja F) sekaligus daftar master yang dipakai untuk memetakan.
 * Buffer ditransfer agar parsing workbook tidak membekukan UI utama.
 */
export function parseScheduleInWorker(site, buffer) {
  return call({ type: "parseSchedule", site, buffer }, [buffer]);
}

/** Jalankan penggabungan (computeMergedData) di worker untuk satu site. */
export function mergeInWorker({ site, schedule, date1, date2, overrides }) {
  return call({ type: "merge", site, schedule, date1, date2, overrides });
}

/** Buang baris yang tersimpan di worker saat file di-reset (per site). */
export function clearLogInWorker(site, kind) {
  return call({ type: "clear", site, kind });
}
