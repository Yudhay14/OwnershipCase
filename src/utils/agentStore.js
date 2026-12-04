import { JAKARTA_AGENTS, JOGJA_AGENTS } from "../data/siteAgents.js";
import { cleanText, normalizeKey } from "./text.js";
import { DEFAULT_SITE, SITE_ORDER, normalizeSite } from "./sites.js";
import { cloudEnabled, readCloudState, writeCloudState } from "./cloud.js";

/**
 * Master agent per site (Jakarta & Jogja) yang bisa diubah admin.
 *
 * Struktur data:
 *  - Daftar dasar per site ada di src/data/siteAgents.js (hasil migrasi, tidak
 *    pernah ditulis ulang dari UI).
 *  - Perubahan admin (tambah, hapus, edit, pindah kategori, import) disimpan
 *    sebagai LAPISAN OVERRIDE per site: sumber utama Supabase (tabel app_state,
 *    key `agentOverrides:<SITE>`), dengan localStorage sebagai cache/offline.
 *  - Tanpa override, daftar efektif IDENTIK dengan daftar dasar site tersebut.
 *  - Data lama (override versi 1, sebelum pemisahan site) dibaca sebagai site
 *    Jakarta, lalu disimpan ke kunci baru tanpa menghapus kunci lama.
 *
 * CATATAN KEAMANAN: aplikasi ini front-end + Supabase tanpa login Supabase, jadi
 * kredensial admin hanya berfungsi sebagai gerbang UI, bukan proteksi data.
 */

const STORAGE_KEY = "od.agentOverrides.v2";
const LEGACY_STORAGE_KEY = "od.agentOverrides.v1";
const CLOUD_KEY_PREFIX = "agentOverrides:";

export const AGENT_LISTS = { REGULAR: "regular", SUPPORT: "support" };

export const AGENT_STATUS_LABELS = {
  regular: "Agent Utama",
  support: "Agent Support",
};

export const IMPORT_MODES = { MERGE: "merge", REPLACE: "replace" };

const BASE_AGENTS = { JAKARTA: JAKARTA_AGENTS, JOGJA: JOGJA_AGENTS };

/** Daftar dasar (tanpa override) sebuah site, per kategori. */
export function getBaseAgents(site, list) {
  const normalized = normalizeSite(site);
  const rows = BASE_AGENTS[normalized] || [];
  const target = list === AGENT_LISTS.SUPPORT ? "support" : "regular";
  return rows
    .filter((agent) => (agent.status === "support" ? "support" : "regular") === target)
    .map((agent) => cleanEntry(agent));
}

export function getBaseAgentMaster(site = DEFAULT_SITE) {
  return getBaseAgents(site, AGENT_LISTS.REGULAR);
}

export function getBaseSupportMaster(site = DEFAULT_SITE) {
  return getBaseAgents(site, AGENT_LISTS.SUPPORT);
}

/* ------------------------------------------------------------------- state */

function emptyListState() {
  return { added: [], removed: [], edits: {} };
}

function emptySiteState() {
  return {
    regular: emptyListState(),
    support: emptyListState(),
  };
}

function emptyOverrides() {
  return { JAKARTA: emptySiteState(), JOGJA: emptySiteState() };
}

let overrides = emptyOverrides();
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

function cleanEntry(entry) {
  return {
    name: cleanText(entry?.name),
    ldap: cleanText(entry?.ldap),
    channel: cleanText(entry?.channel),
  };
}

/** Kunci identitas agent: LDAP bila ada, kalau tidak nama. */
export function agentKey(agent) {
  if (typeof agent?.key === "string" && agent.key) return agent.key;
  const ldap = normalizeKey(agent?.ldap);
  if (ldap) return `ldap:${ldap}`;
  return `name:${normalizeKey(agent?.name)}`;
}

function sanitizeListState(source) {
  const next = emptyListState();
  if (!source || typeof source !== "object") return next;

  if (Array.isArray(source.added)) {
    next.added = source.added.map(cleanEntry).filter((agent) => agent.name);
  }
  if (Array.isArray(source.removed)) {
    next.removed = source.removed.filter((key) => typeof key === "string");
  }
  if (source.edits && typeof source.edits === "object") {
    for (const [key, value] of Object.entries(source.edits)) {
      const entry = cleanEntry(value);
      if (entry.name) next.edits[key] = entry;
    }
  }
  return next;
}

function sanitizeSiteState(source) {
  if (!source || typeof source !== "object") return emptySiteState();
  return {
    regular: sanitizeListState(source.regular),
    support: sanitizeListState(source.support),
  };
}

/**
 * Menerima dua bentuk: struktur v2 ({ JAKARTA, JOGJA }) atau struktur lama v1
 * ({ regular, support }) yang dianggap milik Jakarta.
 */
function sanitize(raw) {
  const next = emptyOverrides();
  if (!raw || typeof raw !== "object") return next;

  if (raw.regular || raw.support) {
    next[DEFAULT_SITE] = {
      regular: sanitizeListState(raw.regular),
      support: sanitizeListState(raw.support),
    };
    return next;
  }

  SITE_ORDER.forEach((site) => {
    if (raw[site]) next[site] = sanitizeSiteState(raw[site]);
  });
  return next;
}

function persistLocal() {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    /* storage penuh atau diblokir - perubahan tetap berlaku untuk sesi ini */
  }
}

/* -------------------------------------------------------------------- cloud */

const CLOUD_PUSH_DELAY = 300;
const pendingCloudSites = new Set();
const dirtyCloudSites = new Set();
let cloudTimer = null;

/** Kirim override satu site ke Supabase (digabung ~300 ms agar tidak spam). */
function queueCloudPush(site) {
  if (!cloudEnabled) return;
  const target = normalizeSite(site);
  dirtyCloudSites.add(target);
  pendingCloudSites.add(target);
  if (cloudTimer) return;

  cloudTimer = setTimeout(() => {
    cloudTimer = null;
    const targets = [...pendingCloudSites];
    pendingCloudSites.clear();
    targets.forEach((targetSite) => {
      void writeCloudState(`${CLOUD_KEY_PREFIX}${targetSite}`, overrides[targetSite]);
    });
  }, CLOUD_PUSH_DELAY);
}

/**
 * Simpan override ke localStorage (cache) lalu ke Supabase.
 * Tanpa argumen = kedua site (dipakai reset total).
 */
function persist(...sites) {
  persistLocal();
  const targets = sites.length > 0 ? sites : SITE_ORDER;
  targets.forEach(queueCloudPush);
}

function siteStateIsEmpty(state) {
  return [state.regular, state.support].every(
    (list) =>
      list.added.length === 0 && list.removed.length === 0 && Object.keys(list.edits).length === 0
  );
}

/**
 * Ambil override dari Supabase sekali saat aplikasi dibuka.
 *  - Baris cloud ada    -> data cloud dipakai (menimpa cache localStorage).
 *  - Baris cloud kosong -> override lokal diunggah (migrasi data lama).
 * Site yang sudah diubah pengguna sebelum proses ini selesai tidak ditimpa.
 */
export async function hydrateAgentOverrides() {
  if (!cloudEnabled) return { ok: false, reason: "disabled" };

  for (const site of SITE_ORDER) {
    const result = await readCloudState(`${CLOUD_KEY_PREFIX}${site}`);
    if (!result.ok) continue;

    if (result.value && typeof result.value === "object") {
      if (dirtyCloudSites.has(site)) continue;
      overrides[site] = sanitizeSiteState(result.value);
      emit();
      continue;
    }

    if (!siteStateIsEmpty(overrides[site])) {
      await writeCloudState(`${CLOUD_KEY_PREFIX}${site}`, overrides[site]);
    }
  }

  persistLocal();
  return { ok: true };
}

function emit() {
  version += 1;
  listeners.forEach((listener) => listener());
}

/** Muat override dari localStorage (dipanggil sekali saat modul dimuat). */
export function loadOverrides() {
  const store = storage();
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (raw) {
      overrides = sanitize(JSON.parse(raw));
      return;
    }

    const legacy = store.getItem(LEGACY_STORAGE_KEY);
    overrides = legacy ? sanitize(JSON.parse(legacy)) : emptyOverrides();
    if (legacy) persistLocal();
  } catch {
    overrides = emptyOverrides();
  }
}

loadOverrides();

export function getVersion() {
  return version;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOverrides() {
  return overrides;
}

/**
 * Menyuntikkan override dari luar. Dipakai Web Worker: worker tidak punya akses
 * ke localStorage, jadi seluruh override per site dikirim dari main thread.
 */
export function setOverrides(next) {
  overrides = sanitize(next);
  emit();
}

/* --------------------------------------------------------------- effective */

function listState(site, list) {
  const normalized = normalizeSite(site);
  return overrides[normalized][list === AGENT_LISTS.SUPPORT ? "support" : "regular"];
}

function effective(list, site) {
  const normalized = normalizeSite(site);
  const state = listState(normalized, list);
  const removed = new Set(state.removed);
  const seen = new Set();
  const seenNames = new Set();
  const out = [];

  const push = (agent, key, explicit = false) => {
    const entry = cleanEntry(agent);
    if (!entry.name) return;
    const identity = key || agentKey(entry);
    const nameKey = normalizeKey(entry.name);
    // Entri `added` adalah keanggotaan eksplisit, jadi tidak boleh dibatalkan
    // oleh `removed` yang key-nya kebetulan sama (agent dasar tanpa LDAP punya
    // key `name:...` yang sama dengan baris import tanpa LDAP).
    if ((!explicit && removed.has(identity)) || seen.has(identity) || seenNames.has(nameKey)) {
      return;
    }
    seen.add(identity);
    seenNames.add(nameKey);
    out.push({ ...entry, key: identity, site: normalized, status: list });
  };

  getBaseAgents(normalized, list).forEach((agent) => {
    const key = agentKey(agent);
    push(state.edits[key] ? { ...agent, ...state.edits[key] } : agent, key);
  });

  state.added.forEach((agent) => {
    const key = agentKey(agent);
    push(state.edits[key] ? { ...agent, ...state.edits[key] } : agent, key, true);
  });

  return out;
}

export function getEffectiveAgents(site = DEFAULT_SITE, list = AGENT_LISTS.REGULAR) {
  return effective(list, site);
}

export function getEffectiveAgentMaster(site = DEFAULT_SITE) {
  return effective(AGENT_LISTS.REGULAR, site);
}

export function getEffectiveSupportMaster(site = DEFAULT_SITE) {
  return effective(AGENT_LISTS.SUPPORT, site);
}

export function getMasterAgentCount(site = DEFAULT_SITE) {
  return getEffectiveAgentMaster(site).length;
}

export function getSupportAgentCount(site = DEFAULT_SITE) {
  return getEffectiveSupportMaster(site).length;
}

export function getSiteAgentCounts(site = DEFAULT_SITE) {
  return {
    utama: getMasterAgentCount(site),
    support: getSupportAgentCount(site),
    total: getMasterAgentCount(site) + getSupportAgentCount(site),
  };
}

function baseFor(site, list) {
  return getBaseAgents(site, list);
}

/** Agent dasar yang saat ini disembunyikan admin (untuk tombol Pulihkan). */
export function getRemovedAgents(list = AGENT_LISTS.REGULAR, site = DEFAULT_SITE) {
  const normalized = normalizeSite(site);
  const state = listState(normalized, list);
  const removed = new Set(state.removed);
  return baseFor(normalized, list)
    .map(cleanEntry)
    .filter((agent) => removed.has(agentKey(agent)));
}

/** True bila agent ini ditambahkan admin (bukan bagian daftar dasar). */
export function isAddedAgent(list = AGENT_LISTS.REGULAR, agent, site = DEFAULT_SITE) {
  const key = agentKey(agent);
  return listState(site, list).added.some((added) => agentKey(added) === key);
}

/** True bila agent dasar ini sudah diedit admin. */
export function isEditedAgent(list = AGENT_LISTS.REGULAR, agent, site = DEFAULT_SITE) {
  const key = agentKey(agent);
  return Boolean(listState(site, list).edits[key]);
}

/* --------------------------------------------------------------- mutations */

function baseEntryFor(site, list, entry) {
  const nameKey = normalizeKey(entry.name);
  const ldapKey = normalizeKey(entry.ldap);
  return baseFor(site, list).find((agent) => {
    if (nameKey && normalizeKey(agent.name) === nameKey) return true;
    if (ldapKey && normalizeKey(agent.ldap) === ldapKey) return true;
    return false;
  });
}

function findDuplicateInList(site, list, entry, exceptKey = "") {
  return getEffectiveAgents(site, list).find((agent) => {
    if (exceptKey && agent.key === exceptKey) return false;
    if (normalizeKey(agent.name) === normalizeKey(entry.name)) return true;
    if (entry.ldap && normalizeKey(agent.ldap) === normalizeKey(entry.ldap)) return true;
    return false;
  });
}

/** Duplikat dicari di KEDUA kategori pada site yang sama. */
export function findDuplicateInSite(site, entry, exceptKey = "") {
  return (
    findDuplicateInList(site, AGENT_LISTS.REGULAR, entry, exceptKey) ||
    findDuplicateInList(site, AGENT_LISTS.SUPPORT, entry, exceptKey) ||
    null
  );
}

function addToState(site, list, entry) {
  const state = listState(site, list);
  const key = agentKey(entry);

  // Bila entri dasarnya pernah dihapus, pulihkan (bukan tambah duplikat).
  if (baseEntryFor(site, list, entry)) {
    state.removed = state.removed.filter((removedKey) => removedKey !== key);
    return;
  }

  const index = state.added.findIndex((agent) => agentKey(agent) === key);
  if (index !== -1) state.added[index] = entry;
  else state.added.push(entry);
}

function removeFromState(site, list, key) {
  const state = listState(site, list);
  const index = state.added.findIndex((agent) => agentKey(agent) === key);
  if (index !== -1) {
    state.added.splice(index, 1);
  } else if (!state.removed.includes(key)) {
    state.removed.push(key);
  }
  delete state.edits[key];
}

export function addAgent(list, input, site = DEFAULT_SITE) {
  const target = list === AGENT_LISTS.SUPPORT ? AGENT_LISTS.SUPPORT : AGENT_LISTS.REGULAR;
  const entry = cleanEntry(input);
  if (!entry.name) return { ok: false, message: "Nama agent wajib diisi." };

  const duplicate = findDuplicateInList(site, target, entry);
  if (duplicate) {
    return {
      ok: false,
      message: `"${duplicate.name}" sudah ada di ${AGENT_STATUS_LABELS[target]} site ini.`,
    };
  }

  addToState(site, target, entry);
  persist(site);
  emit();
  return { ok: true };
}

export function removeAgent(list, key, site = DEFAULT_SITE) {
  removeFromState(site, list, key);
  persist(site);
  emit();
  return { ok: true };
}

export function restoreAgent(list, key, site = DEFAULT_SITE) {
  const state = listState(site, list);
  state.removed = state.removed.filter((removedKey) => removedKey !== key);
  persist(site);
  emit();
  return { ok: true };
}

/**
 * Edit nama/channel/LDAP dan/atau pindahkan kategori agent.
 * Perubahan kategori = hapus dari daftar asal + tambahkan ke daftar tujuan
 * pada site yang sama. Riwayat distribusi yang sudah tersimpan tidak ikut
 * berubah (riwayat menyimpan nama agent apa adanya).
 */
export function updateAgent(site, list, key, patch = {}) {
  const sourceList = list === AGENT_LISTS.SUPPORT ? AGENT_LISTS.SUPPORT : AGENT_LISTS.REGULAR;
  const current = getEffectiveAgents(site, sourceList).find((agent) => agent.key === key);
  if (!current) return { ok: false, message: "Agent tidak ditemukan." };

  const entry = cleanEntry({
    name: patch.name ?? current.name,
    ldap: patch.ldap ?? current.ldap,
    channel: patch.channel ?? current.channel,
  });
  if (!entry.name) return { ok: false, message: "Nama agent wajib diisi." };

  const targetList =
    patch.status === AGENT_LISTS.SUPPORT
      ? AGENT_LISTS.SUPPORT
      : patch.status === AGENT_LISTS.REGULAR
        ? AGENT_LISTS.REGULAR
        : sourceList;

  const duplicate = findDuplicateInList(site, targetList, entry, key);
  if (duplicate) {
    return {
      ok: false,
      message: `"${duplicate.name}" sudah ada di ${AGENT_STATUS_LABELS[targetList]} site ini.`,
    };
  }

  if (targetList === sourceList) {
    listState(site, sourceList).edits[key] = entry;
  } else {
    removeFromState(site, sourceList, key);
    addToState(site, targetList, entry);
  }

  persist(site);
  emit();
  return { ok: true };
}

/** Pintasan ubah kategori: Agent Utama <-> Agent Support. */
export function setAgentCategory(site, key, status) {
  const source = getEffectiveAgentMaster(site).some((agent) => agent.key === key)
    ? AGENT_LISTS.REGULAR
    : AGENT_LISTS.SUPPORT;
  return updateAgent(site, source, key, { status });
}

/**
 * Bulk import dari Excel.
 *  - mode "merge"   : data lama dipertahankan, hanya baris baru ditambahkan.
 *  - mode "replace" : seluruh master site diganti baris file (data riwayat
 *                     distribusi lama TIDAK tersentuh).
 * Baris duplikat / tidak valid dilaporkan, tidak menghentikan proses.
 */
export function importAgents(site, rows, mode = IMPORT_MODES.MERGE) {
  const normalized = normalizeSite(site);

  const entries = (rows || [])
    .map((row) => ({
      ...cleanEntry(row),
      status: row?.status === AGENT_LISTS.SUPPORT ? AGENT_LISTS.SUPPORT : AGENT_LISTS.REGULAR,
    }))
    .filter((entry) => entry.name);

  if (entries.length === 0) {
    return { ok: false, message: "Tidak ada baris valid untuk diimpor." };
  }

  if (mode === IMPORT_MODES.REPLACE) {
    overrides[normalized] = emptySiteState();
    const next = overrides[normalized];
    const replacedBaseKeys = new Set();
    const seenInFile = new Set();

    entries.forEach((entry) => {
      const nameKey = normalizeKey(entry.name);
      if (seenInFile.has(nameKey)) return;
      seenInFile.add(nameKey);

      const state = next[entry.status];

      // Nama yang sudah ada di daftar dasar memakai entri dasar itu (LDAP-nya
      // dipertahankan, datanya ditimpa baris file). Agent dasar yang dilewati
      // baru ditandai `removed` di bawah, supaya tidak ada baris import yang
      // hilang karena key `name:...` bertabrakan dengan key `removed`.
      const base = baseFor(normalized, entry.status).find(
        (agent) => normalizeKey(agent.name) === nameKey
      );

      if (base) {
        const baseKey = agentKey(base);
        replacedBaseKeys.add(baseKey);
        state.edits[baseKey] = {
          name: entry.name,
          ldap: entry.ldap || base.ldap,
          channel: entry.channel,
        };
        return;
      }

      state.added.push({ name: entry.name, ldap: entry.ldap, channel: entry.channel });
    });

    [AGENT_LISTS.REGULAR, AGENT_LISTS.SUPPORT].forEach((list) => {
      next[list].removed = baseFor(normalized, list)
        .map(agentKey)
        .filter((key) => !replacedBaseKeys.has(key));
    });

    persist(normalized);
    emit();
    return {
      ok: true,
      mode,
      imported: entries.length,
      skipped: [],
      utama: entries.filter((entry) => entry.status === AGENT_LISTS.REGULAR).length,
      support: entries.filter((entry) => entry.status === AGENT_LISTS.SUPPORT).length,
    };
  }

  const skipped = [];
  const seenInFile = new Set();
  let imported = 0;

  entries.forEach((entry) => {
    const nameKey = normalizeKey(entry.name);
    if (seenInFile.has(nameKey)) {
      skipped.push({ name: entry.name, reason: "Duplikat di dalam file" });
      return;
    }
    seenInFile.add(nameKey);

    const duplicate = findDuplicateInSite(normalized, entry);
    if (duplicate) {
      skipped.push({
        name: entry.name,
        reason: `Sudah ada sebagai ${AGENT_STATUS_LABELS[duplicate.status]}`,
      });
      return;
    }

    addToState(normalized, entry.status, {
      name: entry.name,
      ldap: entry.ldap,
      channel: entry.channel,
    });
    imported += 1;
  });

  persist(normalized);
  emit();
  return { ok: true, mode, imported, skipped };
}

export function resetOverrides() {
  overrides = emptyOverrides();
  persist();
  emit();
  return { ok: true };
}

/** Kembalikan daftar dasar satu site saja (site lain tidak tersentuh). */
export function resetSiteOverrides(site) {
  const normalized = normalizeSite(site);
  overrides[normalized] = emptySiteState();
  persist(normalized);
  emit();
  return { ok: true };
}
