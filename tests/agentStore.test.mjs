import { test } from "node:test";
import assert from "node:assert/strict";

import { JAKARTA_AGENTS, JOGJA_AGENTS } from "../src/data/siteAgents.js";
import { agentMaster as LEGACY_AGENT_MASTER, supportMaster as LEGACY_SUPPORT_MASTER } from "../src/data/agents.js";
import {
  AGENT_LISTS,
  IMPORT_MODES,
  addAgent,
  agentKey,
  findDuplicateInSite,
  getEffectiveAgentMaster,
  getEffectiveSupportMaster,
  getMasterAgentCount,
  getRemovedAgents,
  getSiteAgentCounts,
  getSupportAgentCount,
  importAgents,
  isAddedAgent,
  loadOverrides,
  removeAgent,
  resetOverrides,
  resetSiteOverrides,
  restoreAgent,
  setOverrides,
  updateAgent,
} from "../src/utils/agentStore.js";
import { findRegularAgent, findSupportAgent } from "../src/utils/agents.js";
import { SITES } from "../src/utils/sites.js";
import { normalizeKey } from "../src/utils/text.js";

/**
 * Daftar dasar per site tidak boleh berubah; admin hanya menambah/menghapus/
 * mengedit lewat lapisan override. Test ini memastikan:
 *  - daftar efektif identik dengan daftar dasar masing-masing site,
 *  - master Jakarta dan Jogja tidak tercampur,
 *  - seluruh agent legacy (234 Utama + 27 Support) tetap ada setelah migrasi,
 *  - perubahan admin bisa dibalik dan tersimpan per site.
 */

const STORAGE_KEY = "od.agentOverrides.v2";
const LEGACY_STORAGE_KEY = "od.agentOverrides.v1";

const JKT_UTAMA = JAKARTA_AGENTS.filter((agent) => agent.status !== "support").length;
const JKT_SUPPORT = JAKARTA_AGENTS.filter((agent) => agent.status === "support").length;
const JOG_UTAMA = JOGJA_AGENTS.filter((agent) => agent.status !== "support").length;
const JOG_SUPPORT = JOGJA_AGENTS.filter((agent) => agent.status === "support").length;

test("daftar efektif per site identik dengan daftar dasar saat belum ada perubahan", () => {
  resetOverrides();

  const jakarta = getEffectiveAgentMaster(SITES.JAKARTA);
  const jakartaSupport = getEffectiveSupportMaster(SITES.JAKARTA);
  const jogja = getEffectiveAgentMaster(SITES.JOGJA);

  assert.equal(jakarta.length, JKT_UTAMA);
  assert.equal(jakartaSupport.length, JKT_SUPPORT);
  assert.equal(jogja.length, JOG_UTAMA);
  assert.equal(getEffectiveSupportMaster(SITES.JOGJA).length, JOG_SUPPORT);

  assert.deepEqual(
    jakarta.map((agent) => agent.name),
    JAKARTA_AGENTS.filter((agent) => agent.status !== "support").map((agent) => agent.name)
  );

  // Site default tetap Jakarta supaya pemanggil lama tidak berubah perilakunya.
  assert.equal(getMasterAgentCount(), JKT_UTAMA);
  assert.equal(getSupportAgentCount(), JKT_SUPPORT);
  assert.deepEqual(getSiteAgentCounts(SITES.JAKARTA), {
    utama: JKT_UTAMA,
    support: JKT_SUPPORT,
    total: JKT_UTAMA + JKT_SUPPORT,
  });
  assert.equal(getRemovedAgents(AGENT_LISTS.REGULAR, SITES.JAKARTA).length, 0);
  assert.equal(getRemovedAgents(AGENT_LISTS.SUPPORT, SITES.JOGJA).length, 0);
});

test("migrasi mempertahankan seluruh 234 Agent Utama dan 27 Support legacy", () => {
  const names = new Set();
  [...getEffectiveAgentMaster(SITES.JAKARTA), ...getEffectiveSupportMaster(SITES.JAKARTA)].forEach(
    (agent) => names.add(normalizeKey(agent.name))
  );
  [...getEffectiveAgentMaster(SITES.JOGJA), ...getEffectiveSupportMaster(SITES.JOGJA)].forEach(
    (agent) => names.add(normalizeKey(agent.name))
  );

  LEGACY_AGENT_MASTER.forEach((agent) => {
    assert.equal(names.has(normalizeKey(agent.name)), true, `Agent Utama hilang: ${agent.name}`);
  });
  LEGACY_SUPPORT_MASTER.forEach((agent) => {
    assert.equal(names.has(normalizeKey(agent.name)), true, `Support hilang: ${agent.name}`);
  });
});

test("master Jakarta dan Jogja terpisah total", () => {
  resetOverrides();

  // Agent Jogja tidak dikenali di Jakarta, dan sebaliknya.
  assert.equal(findRegularAgent("Sidiq Arief Rivai", SITES.JAKARTA), null);
  assert.equal(findRegularAgent("Sidiq Arief Rivai", SITES.JOGJA).name, "Sidiq Arief Rivai");
  assert.equal(findRegularAgent("Yulia Prihatini", SITES.JOGJA), null);
  assert.equal(findRegularAgent("Yulia Prihatini", SITES.JAKARTA).name, "Yulia Prihatini");

  // Support Jakarta tidak terlihat di Jogja.
  assert.ok(findSupportAgent("Eka Arsyad Handayani", SITES.JAKARTA));
  assert.equal(findSupportAgent("Eka Arsyad Handayani", SITES.JOGJA), null);

  const jakartaNames = new Set(
    [...getEffectiveAgentMaster(SITES.JAKARTA), ...getEffectiveSupportMaster(SITES.JAKARTA)].map(
      (agent) => normalizeKey(agent.name)
    )
  );
  const jogjaNames = new Set(
    [...getEffectiveAgentMaster(SITES.JOGJA), ...getEffectiveSupportMaster(SITES.JOGJA)].map(
      (agent) => normalizeKey(agent.name)
    )
  );
  for (const name of jogjaNames) {
    assert.equal(jakartaNames.has(name), false, `Agent ${name} ada di dua site`);
  }
});

test("agentKey memakai LDAP bila ada, kalau tidak nama", () => {
  assert.equal(agentKey({ name: "Yulia Prihatini", ldap: "VADS.YULI1524" }), "ldap:vadsyuli1524");
  assert.equal(agentKey({ name: "Tanpa Ldap", ldap: "" }), "name:tanpaldap");
});

test("menambah Agent Utama Jakarta langsung dikenali lookup dan bisa dihapus", () => {
  resetOverrides();
  const entry = { name: "Budi Santoso", ldap: "VADS.BUDIS", channel: "XL Home Prio WABA" };

  assert.equal(findRegularAgent("VADS.BUDIS"), null);

  assert.equal(addAgent(AGENT_LISTS.REGULAR, entry).ok, true);
  assert.equal(getMasterAgentCount(), JKT_UTAMA + 1);
  assert.equal(getEffectiveAgentMaster().at(-1).name, "Budi Santoso");
  assert.equal(getEffectiveAgentMaster().at(-1).channel, "XL Home Prio WABA");
  assert.equal(isAddedAgent(AGENT_LISTS.REGULAR, entry), true);

  // Dikenali lewat LDAP maupun nama.
  assert.equal(findRegularAgent("VADS.BUDIS").name, "Budi Santoso");
  assert.equal(findRegularAgent("budi santoso").ldap, "VADS.BUDIS");

  // Tidak bocor ke Jogja.
  assert.equal(findRegularAgent("VADS.BUDIS", SITES.JOGJA), null);
  assert.equal(getMasterAgentCount(SITES.JOGJA), JOG_UTAMA);

  removeAgent(AGENT_LISTS.REGULAR, agentKey(entry));
  assert.equal(getMasterAgentCount(), JKT_UTAMA);
  assert.equal(findRegularAgent("VADS.BUDIS"), null);
  assert.equal(getRemovedAgents(AGENT_LISTS.REGULAR).length, 0);
});

test("validasi tambah agent menolak input kosong dan duplikat", () => {
  resetOverrides();

  assert.equal(addAgent(AGENT_LISTS.REGULAR, { name: "   ", ldap: "VADS.X" }).ok, false);

  // Duplikat nama (tanpa peduli huruf besar/kecil).
  const dupName = addAgent(AGENT_LISTS.REGULAR, { name: "yulia prihatini", ldap: "" });
  assert.equal(dupName.ok, false);
  assert.match(dupName.message, /sudah ada/);

  // Duplikat LDAP di daftar yang sama.
  const dupLdap = addAgent(AGENT_LISTS.SUPPORT, { name: "Nama Baru", ldap: "VADS.EKAA" });
  assert.equal(dupLdap.ok, false);

  // Duplikat di dalam daftar Support.
  const dupSupport = addAgent(AGENT_LISTS.SUPPORT, { name: "Eka Arsyad Handayani", ldap: "" });
  assert.equal(dupSupport.ok, false);

  assert.equal(getMasterAgentCount(), JKT_UTAMA);
  assert.equal(getSupportAgentCount(), JKT_SUPPORT);
});

test("menghapus Agent Utama menyembunyikannya dan bisa dipulihkan", () => {
  resetOverrides();
  const key = agentKey({ name: "Yulia Prihatini", ldap: "VADS.YULI1524" });

  assert.equal(findRegularAgent("VADS.YULI1524").name, "Yulia Prihatini");

  removeAgent(AGENT_LISTS.REGULAR, key);
  assert.equal(getMasterAgentCount(), JKT_UTAMA - 1);
  assert.equal(findRegularAgent("VADS.YULI1524"), null);
  assert.equal(findRegularAgent("Yulia Prihatini"), null);
  assert.deepEqual(
    getRemovedAgents(AGENT_LISTS.REGULAR).map((agent) => agent.name),
    ["Yulia Prihatini"]
  );

  restoreAgent(AGENT_LISTS.REGULAR, key);
  assert.equal(getMasterAgentCount(), JKT_UTAMA);
  assert.equal(findRegularAgent("VADS.YULI1524").name, "Yulia Prihatini");
  assert.equal(getRemovedAgents(AGENT_LISTS.REGULAR).length, 0);
});

test("hapus di Agent Utama tidak ikut menghapus entri di Support", () => {
  resetOverrides();

  // "Ninung Kumalasari" memang ada di kedua daftar Jakarta.
  const key = agentKey({ name: "Ninung Kumalasari", ldap: "VADS.NINUNGK" });
  removeAgent(AGENT_LISTS.REGULAR, key);

  assert.equal(
    getEffectiveAgentMaster().some((agent) => agent.name === "Ninung Kumalasari"),
    false
  );
  assert.equal(
    getEffectiveSupportMaster().some((agent) => agent.name === "Ninung Kumalasari"),
    true
  );
  assert.equal(getRemovedAgents(AGENT_LISTS.REGULAR).length, 1);
  assert.equal(getRemovedAgents(AGENT_LISTS.SUPPORT).length, 0);
  assert.equal(findSupportAgent("VADS.NINUNGK").name, "Ninung Kumalasari");
});

test("edit agent: ubah nama/channel dan pindah kategori", () => {
  resetOverrides();

  const key = agentKey({ name: "Selfin rahmansyah", ldap: "VADS.SELFINR" });
  const edited = updateAgent(SITES.JAKARTA, AGENT_LISTS.REGULAR, key, {
    name: "Selfin Rahmansyah",
    channel: "XL HOME WABA",
  });
  assert.equal(edited.ok, true);
  assert.equal(findRegularAgent("VADS.SELFINR").name, "Selfin Rahmansyah");
  assert.equal(findRegularAgent("VADS.SELFINR").channel, "XL HOME WABA");
  // Key (identitas override) tetap, sehingga edit berikutnya tetap bekerja.
  assert.equal(findRegularAgent("VADS.SELFINR").key, key);

  const moved = updateAgent(SITES.JAKARTA, AGENT_LISTS.REGULAR, key, {
    name: "Selfin Rahmansyah",
    channel: "XL HOME WABA",
    status: AGENT_LISTS.SUPPORT,
  });
  assert.equal(moved.ok, true);
  assert.equal(findRegularAgent("VADS.SELFINR"), null);
  assert.equal(findSupportAgent("VADS.SELFINR").name, "Selfin Rahmansyah");
  assert.equal(getMasterAgentCount(), JKT_UTAMA - 1);
  assert.equal(getSupportAgentCount(), JKT_SUPPORT + 1);

  // Edit duplikat di kategori yang sama ditolak.
  const duplicate = updateAgent(SITES.JAKARTA, AGENT_LISTS.SUPPORT, key, {
    name: "Eka Arsyad Handayani",
  });
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.message, /sudah ada/);
});

test("import merge menambah data tanpa menghapus lama dan melaporkan duplikat", () => {
  resetOverrides();

  const result = importAgents(
    SITES.JAKARTA,
    [
      { name: "Agent Baru Satu", channel: "XL Home Prio WABA", status: "regular" },
      { name: "Agent Baru Dua", channel: "Email XL Home", status: "support" },
      { name: "yulia prihatini", status: "regular" },
    ],
    IMPORT_MODES.MERGE
  );

  assert.equal(result.ok, true);
  assert.equal(result.imported, 2);
  assert.equal(result.skipped.length, 1);
  assert.match(result.skipped[0].reason, /sudah ada/i);
  assert.equal(getMasterAgentCount(), JKT_UTAMA + 1);
  assert.equal(getSupportAgentCount(), JKT_SUPPORT + 1);
  assert.equal(findRegularAgent("Agent Baru Satu").channel, "XL Home Prio WABA");
  assert.ok(findSupportAgent("Agent Baru Dua"));
  assert.equal(findRegularAgent("Agent Baru Satu", SITES.JOGJA), null);
});

test("import replace mengganti seluruh master site itu saja", () => {
  resetOverrides();

  const result = importAgents(
    SITES.JOGJA,
    [
      { name: "Jogja Satu", status: "regular" },
      { name: "Jogja Support Satu", status: "support" },
    ],
    IMPORT_MODES.REPLACE
  );

  assert.equal(result.ok, true);
  assert.equal(getMasterAgentCount(SITES.JOGJA), 1);
  assert.equal(getSupportAgentCount(SITES.JOGJA), 1);
  assert.equal(findRegularAgent("Jogja Satu", SITES.JOGJA).name, "Jogja Satu");
  // Jakarta tidak tersentuh.
  assert.equal(getMasterAgentCount(SITES.JAKARTA), JKT_UTAMA);

  resetSiteOverrides(SITES.JOGJA);
  assert.equal(getMasterAgentCount(SITES.JOGJA), JOG_UTAMA);
});

test("import replace tidak menghilangkan agent yang namanya sama dengan daftar dasar", () => {
  resetOverrides();

  // "Yulia Prihatini" ada di daftar dasar dengan LDAP; "Jupra Fredi Marbun" ada
  // tanpa LDAP (key `name:...`). Keduanya dulu hilang setelah mode replace
  // karena key-nya ikut masuk daftar `removed`.
  const result = importAgents(
    SITES.JAKARTA,
    [
      { name: "Yulia Prihatini", channel: "XL Home Prio WABA", status: "regular" },
      { name: "Jupra Fredi Marbun", channel: "XL HOME WABA", status: "regular" },
      { name: "Support Baru Replace", status: "support" },
    ],
    IMPORT_MODES.REPLACE
  );

  assert.equal(result.ok, true);
  assert.equal(result.imported, 3);
  assert.equal(getMasterAgentCount(SITES.JAKARTA), 2);
  assert.equal(getSupportAgentCount(SITES.JAKARTA), 1);
  // LDAP daftar dasar dipertahankan walau file tidak punya kolom LDAP.
  assert.equal(findRegularAgent("VADS.YULI1524").name, "Yulia Prihatini");
  assert.equal(findRegularAgent("Jupra Fredi Marbun").name, "Jupra Fredi Marbun");

  resetOverrides();
});

test("agent yang ditambahkan tetap tampil walau key-nya ada di daftar removed", () => {
  // Kompatibilitas data lama: hasil import replace versi sebelumnya menyimpan
  // baris file sebagai `added` sementara key agent dasar tanpa LDAP ditandai
  // `removed`. Entri `added` harus tetap dihitung.
  setOverrides({
    JAKARTA: {
      regular: {
        added: [{ name: "Jupra Fredi Marbun", ldap: "", channel: "XL HOME WABA" }],
        removed: ["name:juprafredimarbun"],
        edits: {},
      },
      support: { added: [], removed: [], edits: {} },
    },
  });

  assert.equal(getMasterAgentCount(SITES.JAKARTA), JKT_UTAMA);
  assert.equal(findRegularAgent("Jupra Fredi Marbun").name, "Jupra Fredi Marbun");

  resetOverrides();
});

test("findDuplicateInSite mencari di kedua kategori pada site yang sama", () => {
  resetOverrides();
  assert.equal(findDuplicateInSite(SITES.JAKARTA, { name: "Eka Arsyad Handayani" }).status, "support");
  assert.equal(findDuplicateInSite(SITES.JAKARTA, { name: "Yulia Prihatini" }).status, "regular");
  assert.equal(findDuplicateInSite(SITES.JOGJA, { name: "Yulia Prihatini" }), null);
});

test("override disimpan per site ke storage dan dimuat kembali", () => {
  resetOverrides();

  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };

  try {
    addAgent(AGENT_LISTS.SUPPORT, { name: "Support Tersimpan", ldap: "VADS.STSIMPAN" });
    addAgent(AGENT_LISTS.REGULAR, { name: "Jogja Tersimpan" }, SITES.JOGJA);

    const saved = data.get(STORAGE_KEY);
    assert.ok(saved, "override harus ditulis ke localStorage");
    assert.match(saved, /Support Tersimpan/);
    assert.match(saved, /JOGJA/);

    // Simulasi buka aplikasi lagi: baca ulang dari storage.
    resetOverrides();
    data.set(STORAGE_KEY, saved);
    loadOverrides();

    assert.equal(findSupportAgent("VADS.STSIMPAN").name, "Support Tersimpan");
    assert.equal(getSupportAgentCount(SITES.JAKARTA), JKT_SUPPORT + 1);
    assert.equal(findRegularAgent("Jogja Tersimpan", SITES.JOGJA).name, "Jogja Tersimpan");
    assert.equal(findRegularAgent("Jogja Tersimpan", SITES.JAKARTA), null);
  } finally {
    resetOverrides();
    delete globalThis.localStorage;
  }
});

test("override lama (v1) dibaca sebagai site Jakarta tanpa menghapus kunci lama", () => {
  resetOverrides();

  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };

  try {
    data.set(
      LEGACY_STORAGE_KEY,
      JSON.stringify({
        regular: { added: [{ name: "Legacy Tambahan", ldap: "" }], removed: [] },
        support: { added: [], removed: [] },
      })
    );

    loadOverrides();

    assert.equal(findRegularAgent("Legacy Tambahan", SITES.JAKARTA).name, "Legacy Tambahan");
    assert.equal(findRegularAgent("Legacy Tambahan", SITES.JOGJA), null);
    assert.ok(data.get(LEGACY_STORAGE_KEY), "kunci lama tidak boleh dihapus");
    assert.ok(data.get(STORAGE_KEY), "override v1 harus dimigrasikan ke kunci v2");
  } finally {
    resetOverrides();
    delete globalThis.localStorage;
  }
});
