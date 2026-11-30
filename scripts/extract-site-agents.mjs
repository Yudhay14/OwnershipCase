/**
 * Generate src/data/siteAgents.js dari dua workbook master agent (Jakarta & Jogja).
 *
 * Aturan migrasi (tidak menghilangkan data legacy):
 *  - Jakarta = seluruh baris file Jakarta + agent legacy yang TIDAK ada di file
 *    Jakarta maupun file Jogja (dipertahankan di site asalnya).
 *  - Jogja   = seluruh baris file Jogja. Agent legacy yang muncul di file Jogja
 *    dipindahkan ke site Jogja, sehingga tidak lagi ikut distribusi Jakarta.
 *  - LDAP diambil dari daftar legacy bila namanya cocok.
 *
 * Pemakaian:
 *   node scripts/extract-site-agents.mjs [file-jakarta.xlsx] [file-jogja.xlsx]
 * Default: dua file di folder Downloads (lihat DEFAULT_FILES).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx-js-style";

import { agentMaster, supportMaster } from "../src/data/agents.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

const DEFAULT_FILES = [
  "C:/Users/wira4/Downloads/Data Agent XL Home Digital Jakarta (1).xlsx",
  "C:/Users/wira4/Downloads/Data Agent XL Home Digital Jogja.xlsx",
];

const [, , argJakarta, argJogja] = process.argv;
const FILES = [argJakarta || DEFAULT_FILES[0], argJogja || DEFAULT_FILES[1]];

const norm = (value) =>
  String(value ?? "")
    .replace(/[^a-zA-Z0-9]+/g, "")
    .toLowerCase();

function readSheet(file) {
  const workbook = XLSX.readFile(file);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { defval: "" });
}

function pick(row, candidates) {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    const key = keys.find((k) => norm(k) === norm(candidate));
    if (key !== undefined && String(row[key]).trim() !== "") return String(row[key]).trim();
  }
  return "";
}

function normalizeStatus(value) {
  const key = norm(value);
  if (key === "agentutama" || key === "utama" || key === "regular") return "regular";
  if (key === "agentsupport" || key === "support" || key === "agentsupport") return "support";
  return "";
}

function readWorkbook(file) {
  const rows = readSheet(file);
  return rows
    .map((row) => ({
      name: pick(row, ["Agent", "Nama Agent", "Agent Name"]),
      channel: pick(row, ["Chanel", "Channel"]),
      status: normalizeStatus(pick(row, ["Status", "Kategori"])),
    }))
    .filter((row) => row.name && row.status);
}

const legacy = [
  ...agentMaster.map((a) => ({ ...a, status: "regular" })),
  ...supportMaster.map((a) => ({ ...a, status: "support" })),
];

const legacyByName = new Map(legacy.map((a) => [norm(a.name), a]));

const rawJakarta = readWorkbook(FILES[0]);
const rawJogja = readWorkbook(FILES[1]);

const jakartaFile = new Map(rawJakarta.map((row) => [norm(row.name), row]));
const jogjaFile = new Map(rawJogja.map((row) => [norm(row.name), row]));

const toEntry = (row) => {
  const base = legacyByName.get(norm(row.name));
  return {
    name: row.name,
    ldap: base ? base.ldap : "",
    channel: row.channel,
    status: row.status,
  };
};

const jakartaAgents = rawJakarta.map(toEntry);
const jogjaAgents = rawJogja.map(toEntry);

// Agent legacy yang tidak muncul di kedua file tetap dipertahankan (site Jakarta).
const leftovers = legacy.filter(
  (agent) => !jakartaFile.has(norm(agent.name)) && !jogjaFile.has(norm(agent.name))
);
leftovers.forEach((agent) => {
  jakartaAgents.push({
    name: agent.name,
    ldap: agent.ldap,
    channel: "",
    status: agent.status,
  });
});

const count = (list, status) => list.filter((a) => a.status === status).length;

function serialize(name, list, source) {
  const body = list
    .map(
      (agent) =>
        `  { name: ${JSON.stringify(agent.name)}, ldap: ${JSON.stringify(
          agent.ldap || ""
        )}, channel: ${JSON.stringify(agent.channel || "")}, status: ${JSON.stringify(
          agent.status
        )} },`
    )
    .join("\n");
  return `/** ${source} */\nexport const ${name} = [\n${body}\n];\n`;
}

const header = `/*
 * Master agent per site - DI-GENERATE oleh scripts/extract-site-agents.mjs.
 * Jangan diedit manual; jalankan ulang script itu bila file master berubah.
 *
 * Sumber:
 *  - Jakarta: ${FILES[0]}
 *  - Jogja  : ${FILES[1]}
 *
 * Migrasi tidak menghilangkan agent lama: agent legacy yang tidak ada di file
 * Jakarta/Jogja tetap disimpan di site Jakarta.
 */\n\n`;

const content =
  header +
  serialize("JAKARTA_AGENTS", jakartaAgents, "Site Jakarta") +
  "\n" +
  serialize("JOGJA_AGENTS", jogjaAgents, "Site Jogja");

writeFileSync(resolve(ROOT, "src/data/siteAgents.js"), content, "utf8");

console.log("Jakarta:", jakartaAgents.length, "agent", {
  utama: count(jakartaAgents, "regular"),
  support: count(jakartaAgents, "support"),
});
console.log("Jogja  :", jogjaAgents.length, "agent", {
  utama: count(jogjaAgents, "regular"),
  support: count(jogjaAgents, "support"),
});
console.log("Legacy dipertahankan sebagai fallback Jakarta:", leftovers.length);
console.log(
  "Total legacy tercakup:",
  legacy.filter(
    (agent) => jakartaFile.has(norm(agent.name)) || jogjaFile.has(norm(agent.name))
  ).length,
  "dari",
  legacy.length
);
