import { useSyncExternalStore } from "react";
import {
  clearSiteHistory,
  getSiteHistory,
  getVersion,
  subscribe,
} from "../utils/historyStore.js";
import { normalizeSite } from "../utils/sites.js";

/** Binding React untuk riwayat penarikan CO per site. */
export function useHistoryStore(site) {
  const version = useSyncExternalStore(subscribe, getVersion, getVersion);
  const activeSite = normalizeSite(site);
  void version; // re-render saat riwayat berubah

  const runs = getSiteHistory(activeSite);
  return {
    site: activeSite,
    runs,
    clear: () => clearSiteHistory(activeSite),
  };
}
