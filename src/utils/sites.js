/**
 * Identitas site. Jakarta dan Jogja kini terpisah total: master agent, proses
 * penarikan CO, hasil distribusi, dan riwayat masing-masing punya site sendiri.
 */

export const SITES = { JAKARTA: "JAKARTA", JOGJA: "JOGJA" };

export const SITE_ORDER = [SITES.JAKARTA, SITES.JOGJA];

export const SITE_LABELS = { JAKARTA: "Jakarta", JOGJA: "Jogja" };

export const SITE_SHORT = { JAKARTA: "JKT", JOGJA: "JOG" };

/** Site default untuk data lama (sebelum pemisahan site). */
export const DEFAULT_SITE = SITES.JAKARTA;

export function isSite(value) {
  return value === SITES.JAKARTA || value === SITES.JOGJA;
}

/** Normalisasi nilai site; nilai tak dikenal jatuh ke Jakarta (data lama). */
export function normalizeSite(value) {
  return isSite(value) ? value : DEFAULT_SITE;
}

export function siteLabel(value) {
  return SITE_LABELS[normalizeSite(value)];
}
