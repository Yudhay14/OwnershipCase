import { cleanText } from "./text.js";
import { SITE_ORDER, normalizeSite } from "./sites.js";

/**
 * Riwayat penarikan CO per site.
 *
 * Yang disimpan hanya ringkasan (bukan seluruh baris hasil): waktu, jumlah case,
 * nama file sumber, dan rekap per agent. Riwayat dipisah per site sehingga data
 * Jakarta dan Jogja tidak pernah tercampur.
 *
 * Catatan: aplikasi ini front-end murni, jadi riwayat tersimpan di localStorage
 * browser yang dipakai (bukan database server).
 */

const STORAGE_KEY = "od.coHistory.v1";
const MAX_RUNS_PER_SITE = 20;

let history = { JAKARTA: [], JOGJA: [] };
let version = 0;
const listeners = new Set();

function storage() {
  try {
    if (typeof localStorage === "undefined" || !localStorage) return null;
    return localStorage;
  } catch {
    return null;
  }
}

function emptyHistory() {
  return { JAKARTA: [], JOGJA: [] };
}

function sanitizeRun(run) {
  if (!run || typeof run !== "object") return null;
  const site = run.site === "JOGJA" ? "JOGJA" : "JAKARTA";
  return {
    id: String(run.id || `${Date.now()}`),
    site,
    at: String(run.at || ""),
    counts: {
      gap: Number(run.counts?.gap) || 0,
      wct: Number(run.counts?.wct) || 0,
      redis: Number(run.counts?.redis) || 0,
      total: Number(run.counts?.total) || 0,
    },
    files: {
      gap: String(run.files?.gap || ""),
      sch: String(run.files?.sch || ""),
      wct: String(run.files?.wct || ""),
    },
    eligible: Number(run.eligible) || 0,
    recap: Array.isArray(run.recap)
      ? run.recap.map((entry) => ({
          agent: String(entry.agent || ""),
          total: Number(entry.total) || 0,
          ownership: Number(entry.ownership) || 0,
          redistribution: Number(entry.redistribution) || 0,
        }))
      : [],
  };
}

function sanitize(raw) {
  const next = emptyHistory();
  if (!raw || typeof raw !== "object") return next;
  SITE_ORDER.forEach((site) => {
    next[site] = Array.isArray(raw[site])
      ? raw[site].map(sanitizeRun).filter(Boolean).slice(0, MAX_RUNS_PER_SITE)
      : [];
  });
  return next;
}

function persist() {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    /* storage penuh - riwayat tetap ada untuk sesi ini */
  }
}

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

export function loadHistory() {
  const store = storage();
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    history = raw ? sanitize(JSON.parse(raw)) : emptyHistory();
  } catch {
    history = emptyHistory();
  }
}

loadHistory();

export function getVersion() {
  return version;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSiteHistory(site) {
  return history[normalizeSite(site)];
}

export function getAllHistory() {
  return history;
}

/** Rekap jumlah case per checker (agent penerima distribusi). */
export function summarizeAgentRecap(rows) {
  const map = new Map();

  (rows || []).forEach((row) => {
    const agent = cleanText(row.checker);
    if (!agent || agent === "-") return;
    const entry =
      map.get(agent) || { agent, total: 0, ownership: 0, redistribution: 0 };
    entry.total += 1;
    if (row.checkerType === "ownership") entry.ownership += 1;
    if (row.checkerType === "redistribution") entry.redistribution += 1;
    map.set(agent, entry);
  });

  return [...map.values()].sort(
    (a, b) => b.total - a.total || a.agent.localeCompare(b.agent)
  );
}

/** Simpan satu hasil penarikan CO ke riwayat site terkait. */
export function recordRun({ site, counts = {}, files = {}, rows = [], eligible = 0 }) {
  const normalized = normalizeSite(site);
  const run = sanitizeRun({
    id: `${normalized}-${Date.now()}`,
    site: normalized,
    at: new Date().toISOString(),
    counts: {
      gap: counts.gap || 0,
      wct: counts.wct || 0,
      redis: counts.redis || 0,
      total: rows.length,
    },
    files,
    recap: summarizeAgentRecap(rows),
    eligible,
  });

  history[normalized] = [run, ...history[normalized]].slice(0, MAX_RUNS_PER_SITE);
  persist();
  emit();
  return run;
}

export function clearSiteHistory(site) {
  history[normalizeSite(site)] = [];
  persist();
  emit();
  return { ok: true };
}

/** Untuk test: pasang riwayat dari luar. */
export function setHistory(next) {
  history = sanitize(next);
  emit();
}
