import { cleanText, normalizeKey } from "./text.js";
import {
  DEFAULT_SITE,
  normalizeSite,
} from "./sites.js";
import {
  getEffectiveAgentMaster,
  getEffectiveSupportMaster,
  getVersion,
  getMasterAgentCount,
  getSupportAgentCount,
} from "./agentStore.js";

/**
 * Agent master lookup per site - port dari ownership_digital_checker_v6.html.
 *
 * LOCKED RULES (tidak berubah):
 *  - Agent Utama = daftar utama; Support = daftar terpisah.
 *  - "Imeilia Salma" adalah alias yang tetap mengarah ke Agent Utama VADS.IMEILIA
 *    (site Jakarta, tempat agent tersebut terdaftar).
 *  - Nama dicocokkan lewat nama ternormalisasi ATAU LDAP ternormalisasi.
 *
 * Perubahan: lookup dibatasi pada master agent site yang diminta. Jakarta tidak
 * pernah memakai daftar Jogja dan sebaliknya, sehingga distribusi tidak tercampur.
 */

function buildIndex(list) {
  const byName = {};
  const byLdap = {};

  list.forEach((agent) => {
    const name = cleanText(agent.name);
    const ldap = cleanText(agent.ldap);
    byName[normalizeKey(name)] = { ...agent, name, ldap };
    byLdap[normalizeKey(ldap)] = { ...agent, name, ldap };
  });

  return { byName, byLdap };
}

const cache = new Map();

function index(site = DEFAULT_SITE) {
  const normalized = normalizeSite(site);
  const currentVersion = getVersion();
  const cached = cache.get(normalized);
  if (cached && cached.version === currentVersion) return cached;

  const master = buildIndex(getEffectiveAgentMaster(normalized));
  const support = buildIndex(getEffectiveSupportMaster(normalized));

  // Alias creator untuk agent utama: Imeilia dapat muncul di WCT sebagai nama
  // lengkap maupun nama singkat. Keduanya tetap Agent Utama (bukan Support).
  const imeiliaMaster = master.byLdap[normalizeKey("VADS.IMEILIA")];
  if (imeiliaMaster) {
    master.byName[normalizeKey("Imeilia Salma")] = imeiliaMaster;
  }

  const next = { version: currentVersion, master, support };
  cache.set(normalized, next);
  return next;
}

export function findRegularAgent(value, site = DEFAULT_SITE) {
  const key = normalizeKey(value);
  if (!key) return null;
  const { byName, byLdap } = index(site).master;
  return byName[key] || byLdap[key] || null;
}

export function findSupportAgent(value, site = DEFAULT_SITE) {
  const key = normalizeKey(value);
  if (!key) return null;
  const { byName, byLdap } = index(site).support;
  return byName[key] || byLdap[key] || null;
}

export function findMasterAgent(value, site = DEFAULT_SITE) {
  return findRegularAgent(value, site);
}

export {
  getMasterAgentCount,
  getSupportAgentCount,
};
