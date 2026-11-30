import { test } from "node:test";
import assert from "node:assert/strict";

import { JOGJA_AGENTS } from "../src/data/siteAgents.js";
import { normalizeKey } from "../src/utils/text.js";
import { formatDateToString } from "../src/utils/dates.js";
import { computeMergedData, distributeCheckersForSite } from "../src/utils/processing.js";
import {
  buildAgentImportPreview,
  getImportReadiness,
  normalizeAgentStatus,
  parseAgentImportRows,
} from "../src/utils/agentImport.js";
import {
  getMasterAgentCount,
  getSupportAgentCount,
  importAgents,
  resetOverrides,
} from "../src/utils/agentStore.js";
import {
  clearSiteHistory,
  getSiteHistory,
  recordRun,
  setHistory,
  summarizeAgentRecap,
} from "../src/utils/historyStore.js";
import { SITES } from "../src/utils/sites.js";

const DAY = formatDateToString("2026-10-07");

const jakartaSchedule = {
  [normalizeKey("Yulia Prihatini")]: {
    agentName: "Yulia Prihatini",
    schedule: "5",
    location: "JAKARTA",
  },
};

const jogjaSchedule = {
  [normalizeKey("Sidiq Arief Rivai")]: {
    agentName: "Sidiq Arief Rivai",
    schedule: "5",
    location: "JOGJA",
  },
};

const JOGJA_NAMES = new Set(JOGJA_AGENTS.map((agent) => agent.name));

/* ------------------------------------------------------- processing per site */

test("case Jogja tidak pernah masuk proses Jakarta dan sebaliknya", () => {
  const rawBiasa = [
    {
      AGENT: "Yulia Prihatini",
      "CREATE DATE": DAY,
      "CASE ID": "C-JKT",
      "LOG IN ID": "VADS.YULI1524",
      MSISDN: "62811",
      "ID 1": "ID-1",
    },
    {
      AGENT: "Sidiq Arief Rivai",
      "CREATE DATE": DAY,
      "CASE ID": "C-JOG",
      "LOG IN ID": "VADS.SIDIQA",
      MSISDN: "62812",
      "ID 1": "ID-2",
    },
  ];

  const jakarta = computeMergedData({
    rawDataBiasa: rawBiasa,
    rawDataWCT: [],
    schedule: jakartaSchedule,
    site: SITES.JAKARTA,
    date1: DAY,
  });
  assert.deepEqual(jakarta.finalMergedData.map((row) => row.caseId), ["C-JKT"]);
  assert.equal(jakarta.finalMergedData[0].site, "JAKARTA");

  const jogja = computeMergedData({
    rawDataBiasa: rawBiasa,
    rawDataWCT: [],
    schedule: jogjaSchedule,
    site: SITES.JOGJA,
    date1: DAY,
  });
  assert.deepEqual(jogja.finalMergedData.map((row) => row.caseId), ["C-JOG"]);
  assert.equal(jogja.finalMergedData[0].site, "JOGJA");
});

test("distribusi hanya memberi case ke Agent Utama site yang sama", () => {
  resetOverrides();

  const jakartaRows = [
    {
      caseId: "W-1",
      creator: "Yulia Prihatini",
      creatorCanonical: "Yulia Prihatini",
      checker: "-",
      checkerType: "pending",
    },
    {
      caseId: "W-2",
      creator: "Eka Arsyad Handayani",
      creatorCanonical: "Eka Arsyad Handayani",
      checker: "-",
      checkerType: "support",
    },
  ];

  const jakarta = distributeCheckersForSite(jakartaRows, jakartaSchedule, SITES.JAKARTA);
  assert.equal(jakarta.ok, true);
  assert.equal(jakarta.eligibleAgentsCount, 1);
  jakarta.finalMergedData.forEach((row) => {
    assert.equal(row.checker, "Yulia Prihatini");
    // Case Support tidak menjadi jatah Support; tetap didistribusikan ke Utama.
    assert.equal(JOGJA_NAMES.has(row.checker), false);
  });

  const jogjaRows = [
    {
      caseId: "J-1",
      creator: "Tiyara Alifianti",
      creatorCanonical: "Tiyara Alifianti",
      checker: "-",
      checkerType: "pending",
    },
    {
      caseId: "J-2",
      creator: "Imeilia yulinda salma",
      creatorCanonical: "Imeilia yulinda salma",
      checker: "-",
      checkerType: "support",
    },
  ];

  const jogja = distributeCheckersForSite(jogjaRows, jogjaSchedule, SITES.JOGJA);
  assert.equal(jogja.ok, true);
  jogja.finalMergedData.forEach((row) => {
    assert.equal(row.checker, "Sidiq Arief Rivai");
    assert.equal(row.checker === "Yulia Prihatini", false);
  });
});

/* ------------------------------------------------------------- import Excel */

test("status import menerima Agent Utama / Agent Support", () => {
  assert.equal(normalizeAgentStatus("Agent Utama"), "regular");
  assert.equal(normalizeAgentStatus("agent utama"), "regular");
  assert.equal(normalizeAgentStatus("Agent Support"), "support");
  assert.equal(normalizeAgentStatus("Support"), "support");
  assert.equal(normalizeAgentStatus("Utama"), "regular");
  assert.equal(normalizeAgentStatus("lainnya"), "");
});

test("parseAgentImportRows memvalidasi header dan isi baris", () => {
  const rows = [
    { "No ": 1, "Agent ": "Budi Santoso", "Chanel ": "XL Home Prio WABA", Status: "Agent Utama" },
    { "No ": 2, "Agent ": "Siti Aminah", "Chanel ": "Email XL Home", Status: "Agent Support" },
    { "No ": 3, "Agent ": "", "Chanel ": "", Status: "Agent Utama" },
    { "No ": 4, "Agent ": "Budi Santoso", "Chanel ": "", Status: "Agent Support" },
  ];

  const parsed = parseAgentImportRows(rows);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.rows[0].status, "regular");
  assert.equal(parsed.rows[0].channel, "XL Home Prio WABA");
  assert.equal(parsed.rows[1].status, "support");
  assert.match(parsed.rows[2].error, /Nama agent kosong/);
  assert.equal(parsed.rows[3].name, "Budi Santoso");

  const missingHeader = parseAgentImportRows([
    { "No ": 1, "Agent ": "Tanpa Status", "Chanel ": "X" },
  ]);
  assert.equal(missingHeader.ok, false);
  assert.match(missingHeader.message, /Status/);
});

test("preview import menandai duplikat file dan duplikat master site", () => {
  resetOverrides();

  const parsed = parseAgentImportRows([
    { "No ": 1, "Agent ": "Yulia Prihatini", "Chanel ": "X", Status: "Agent Utama" },
    { "No ": 2, "Agent ": "Agent Baru", "Chanel ": "Y", Status: "Agent Support" },
    { "No ": 3, "Agent ": "Agent Baru", "Chanel ": "Y", Status: "Agent Utama" },
  ]);

  const preview = buildAgentImportPreview(SITES.JAKARTA, parsed.rows);
  assert.equal(preview.rows[0].duplicate, true);
  assert.match(preview.rows[0].reason, /Sudah ada/);
  assert.equal(preview.rows[1].duplicate, false);
  assert.equal(preview.rows[2].duplicate, true);
  assert.match(preview.rows[2].reason, /Duplikat di dalam file/);
  assert.equal(preview.validCount, 1);
  assert.equal(preview.duplicateCount, 2);

  // Agent Jogja tidak dianggap duplikat di Jakarta (site terpisah).
  const jogjaPreview = buildAgentImportPreview(SITES.JOGJA, [
    { rowNumber: 2, name: "Yulia Prihatini", channel: "", status: "regular", error: "" },
  ]);
  assert.equal(jogjaPreview.rows[0].duplicate, false);
});

test("tombol import mengikuti mode: file yang seluruhnya duplikat tetap sah untuk replace", () => {
  resetOverrides();

  const parsed = parseAgentImportRows([
    { "No ": 1, "Agent ": "Yulia Prihatini", "Chanel ": "X", Status: "Agent Utama" },
    { "No ": 2, "Agent ": "", "Chanel ": "", Status: "Agent Utama" },
  ]);
  const preview = buildAgentImportPreview(SITES.JAKARTA, parsed.rows);
  assert.equal(preview.validCount, 0);

  const merge = getImportReadiness(preview, "merge");
  assert.equal(merge.canImport, false);
  assert.equal(merge.importableCount, 0);
  assert.equal(merge.duplicateCount, 1);

  // Mode replace: baris duplikat menimpa data lama, jadi tombol harus aktif.
  const replace = getImportReadiness(preview, "replace");
  assert.equal(replace.canImport, true);
  assert.equal(replace.importableCount, 1);
  assert.equal(replace.utama, 1);
  assert.equal(replace.duplicateCount, 1);

  // Mode merge dengan sebagian baris baru: hanya baris baru yang dihitung.
  const mixed = buildAgentImportPreview(SITES.JAKARTA, [
    { rowNumber: 2, name: "Yulia Prihatini", status: "regular" },
    { rowNumber: 3, name: "Agent Baru Readiness", status: "support" },
  ]);
  const mixedMerge = getImportReadiness(mixed, "merge");
  assert.equal(mixedMerge.canImport, true);
  assert.equal(mixedMerge.importableCount, 1);
  assert.equal(mixedMerge.support, 1);
});

test("import ke satu site tidak mengubah site lain", () => {
  resetOverrides();
  const jakartaUtama = getMasterAgentCount(SITES.JAKARTA);
  const jakartaSupport = getSupportAgentCount(SITES.JAKARTA);
  const jogjaUtama = getMasterAgentCount(SITES.JOGJA);

  const res = importAgents(
    SITES.JOGJA,
    [
      { name: "Jogja Baru Satu", status: "regular" },
      { name: "Jogja Baru Support", status: "support" },
    ],
    "merge"
  );

  assert.equal(res.ok, true);
  assert.equal(getMasterAgentCount(SITES.JOGJA), jogjaUtama + 1);
  assert.equal(getMasterAgentCount(SITES.JAKARTA), jakartaUtama);
  assert.equal(getSupportAgentCount(SITES.JAKARTA), jakartaSupport);
});

/* ---------------------------------------------------------------- riwayat */

test("riwayat penarikan CO dipisah per site", () => {
  setHistory({ JAKARTA: [], JOGJA: [] });

  recordRun({
    site: SITES.JAKARTA,
    counts: { gap: 2, wct: 1, redis: 1 },
    files: { gap: "gap-jkt.xlsx", sch: "sch-jkt.xlsx", wct: "wct-jkt.xlsx" },
    rows: [
      { checker: "Yulia Prihatini", checkerType: "ownership" },
      { checker: "Ennita Batubara", checkerType: "redistribution" },
      { checker: "-", checkerType: "pending" },
    ],
    eligible: 2,
  });

  const jakarta = getSiteHistory(SITES.JAKARTA);
  assert.equal(jakarta.length, 1);
  assert.equal(jakarta[0].counts.total, 3);
  assert.equal(jakarta[0].files.sch, "sch-jkt.xlsx");
  assert.equal(jakarta[0].eligible, 2);
  assert.deepEqual(
    jakarta[0].recap.map((entry) => entry.agent),
    ["Ennita Batubara", "Yulia Prihatini"]
  );
  assert.equal(jakarta[0].recap.find((entry) => entry.agent === "Yulia Prihatini").ownership, 1);

  recordRun({
    site: SITES.JOGJA,
    counts: { gap: 1, wct: 0, redis: 0 },
    rows: [{ checker: "Sidiq Arief Rivai", checkerType: "ownership" }],
  });

  assert.equal(getSiteHistory(SITES.JOGJA).length, 1);
  assert.equal(getSiteHistory(SITES.JAKARTA).length, 1);

  clearSiteHistory(SITES.JAKARTA);
  assert.equal(getSiteHistory(SITES.JAKARTA).length, 0);
  assert.equal(getSiteHistory(SITES.JOGJA).length, 1);
});

test("summarizeAgentRecap mengabaikan baris tanpa checker", () => {
  const recap = summarizeAgentRecap([
    { checker: "-", checkerType: "pending" },
    { checker: "Yulia Prihatini", checkerType: "ownership" },
    { checker: "Yulia Prihatini", checkerType: "redistribution" },
    { checker: "Ennita Batubara", checkerType: "ownership" },
  ]);

  assert.equal(recap.length, 2);
  assert.equal(recap[0].agent, "Yulia Prihatini");
  assert.equal(recap[0].total, 2);
  assert.equal(recap[0].ownership, 1);
  assert.equal(recap[0].redistribution, 1);
});
