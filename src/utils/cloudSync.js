import { cloudEnabled } from "./cloud.js";
import { hydrateAgentOverrides } from "./agentStore.js";
import { hydrateHistory } from "./historyStore.js";

export { cloudEnabled };

let started = null;

/**
 * Sinkronkan data lokal dengan Supabase saat aplikasi dibuka.
 *
 * Dipanggil sekali dari main.jsx. Aman dipanggil berkali-kali (hasilnya sama)
 * dan tidak melakukan apa pun bila env Supabase belum diisi.
 */
export function initCloudSync() {
  if (!cloudEnabled) return null;
  if (started) return started;

  started = Promise.all([hydrateAgentOverrides(), hydrateHistory()])
    .then((results) => results.every((result) => result?.ok))
    .catch((error) => {
      console.warn("[cloud] sinkronisasi awal gagal:", error);
      return false;
    });

  return started;
}
