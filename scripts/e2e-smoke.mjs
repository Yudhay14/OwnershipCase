/**
 * Browser smoke test: drives the real UI in installed Chrome.
 *
 * Memverifikasi konsep "Operational Workspace" + pemisahan site:
 *  - LEFT  : control panel (GAP / SCH / WCT + filter + tombol)
 *  - RIGHT : workspace hasil (tab site, metric bar, table scroll sendiri)
 * dan alur operator per site: pilih tab -> upload 3 file -> tanggal ->
 * Munculkan Data -> Bagi Checker -> Export Excel. Hasil Jakarta dan Jogja
 * harus tetap terpisah saat tab berganti.
 *
 * Usage: node scripts/e2e-smoke.mjs [baseUrl]
 */
import { chromium } from "playwright-core";
import { existsSync, readFileSync, mkdtempSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import XLSX from "xlsx-js-style";
import { unzipSync, strFromU8 } from "fflate";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const baseUrl = process.argv[2] || "http://localhost:4173/";
const fixtures = resolve(root, "tests/fixtures");

const failures = [];
function check(label, condition, detail = "") {
  const ok = !!condition;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -> ${detail}` : ""}`);
  if (!ok) failures.push(label);
}

function fixture(name) {
  const p = resolve(fixtures, name);
  if (!existsSync(p)) throw new Error(`Missing fixture ${p}. Run: node scripts/make-fixtures.mjs`);
  return p;
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ acceptDownloads: true });
const page = await context.newPage();

const pageErrors = [];
page.on("pageerror", (err) => pageErrors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() !== "error") return;
  const text = msg.text();
  if (/Failed to load resource/i.test(text)) return; // favicon, bukan error app
  pageErrors.push(`console: ${text}`);
});

await page.goto(baseUrl, { waitUntil: "networkidle" });

/**
 * Baca nilai metric bar lewat atribut data-metric.
 * Menunggu sampai nilainya benar-benar settle (count-up selesai) sebelum dibandingkan.
 */
async function readMetric(label, expected) {
  await page.waitForFunction(
    ({ label, expected }) => {
      const el = document.querySelector(`[data-metric="${label}"]`);
      if (!el) return false;
      const value = el.textContent.trim();
      if (!value) return false;
      return expected === undefined ? true : value === expected;
    },
    { label, expected },
    { timeout: 8000 }
  );
  return page.$eval(`[data-metric="${label}"]`, (el) => el.textContent.trim());
}

async function upload(inputIndex, file) {
  await page.locator('input[type="file"]').nth(inputIndex).setInputFiles(file);
}

async function headerStatus(label) {
  return page.locator("header").getByText(label).locator("..").innerText();
}

/* ------------------------------------------------------------- struktur */
check(
  "workspace header shows Penarikan CO",
  await page.getByRole("heading", { name: "Penarikan CO" }).isVisible()
);
check("empty state is shown before processing", await page.getByText("Belum ada hasil Jakarta").isVisible());
check(
  "old date filter helper text is removed",
  (await page
    .getByText("Checker hanya dibagikan ke agent dengan schedule mulai jam 05 sampai 14.")
    .count()) === 0
);

check("site tab Jakarta exists", await page.locator("#site-tab-jakarta").isVisible());
check("site tab Jogja exists", await page.locator("#site-tab-jogja").isVisible());

const masterBlock = await headerStatus("Master Agent");
check("header shows Master Agent Jakarta 97", /97/.test(masterBlock), masterBlock.replace(/\s+/g, " "));

// Label menu harus muat di dalam rail - pernah kejadian "Ownership" meluber keluar.
const railLabels = await page.evaluate(() =>
  [...document.querySelectorAll("[data-menu-label]")].map((el) => {
    const nav = el.closest("#app-menu");
    return {
      text: el.textContent.trim(),
      clipped: el.getBoundingClientRect().right > nav.getBoundingClientRect().right + 0.5,
      slack: Math.round(
        el.closest("button").getBoundingClientRect().width -
          el.getBoundingClientRect().width
      ),
    };
  })
);
check(
  "menu labels fit inside the rail",
  railLabels.length === 2 && railLabels.every((label) => !label.clipped),
  railLabels.map((label) => `${label.text}=${label.clipped ? "CLIPPED" : `ok(+${label.slack}px)`}`).join(", ")
);

check(
  "footer shows the copyright and app version",
  await page.getByText(/© 2026 Wira Yudha · Versi 3\.1/).first().isVisible()
);

/* --------------------------------------------------------- layout kiri/kanan */
const panelBox = await page.locator("#control-panel").boundingBox();
const workspaceBox = await page.locator("#workspace").boundingBox();

check(
  "control panel sits left of the workspace",
  panelBox.x + panelBox.width <= workspaceBox.x + 1,
  `panel ends ${Math.round(panelBox.x + panelBox.width)}, workspace starts ${Math.round(workspaceBox.x)}`
);
check(
  "control panel width is 280-320px",
  panelBox.width >= 280 && panelBox.width <= 320,
  `${Math.round(panelBox.width)}px`
);
check(
  "thinner right border separates the panels",
  await page
    .locator("#control-panel")
    .evaluate((el) => getComputedStyle(el).borderRightWidth)
    .then((w) => parseFloat(w) > 0)
);
check(
  "desktop page itself does not scroll",
  await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight + 2
  ),
  await page.evaluate(
    () => `${document.documentElement.scrollHeight} vs ${window.innerHeight}`
  )
);

/* ------------------------------------------------------- field control panel */
for (const label of [
  "1. File GAP (Log Biasa)",
  "2. File SCH (Schedule)",
  "3. File WCT",
  "4. Filter Tanggal Log",
]) {
  check(`left panel shows "${label}"`, await page.getByText(label, { exact: true }).isVisible());
}
check(
  "only one SCH input exists (no separate Jakarta/Jogja SCH)",
  (await page.getByText("File Schedule Jakarta").count()) === 0 &&
    (await page.getByText("File Schedule Jogja").count()) === 0
);
check(
  "schedule sheet/column info rows are removed",
  (await page.getByText("Sheet: Absenteeism").count()) === 0 &&
    (await page.getByText("Sheet: Absenteism").count()) === 0
);

/* ------------------------------------------------------------- Jakarta flow */
await upload(0, fixture("LogBiasa.xlsx"));
await upload(1, fixture("ScheduleJakarta.xlsx"));
await upload(2, fixture("CO_WCT.xlsx"));
await page.waitForTimeout(700);

check(
  "Jakarta SCH toast is shown",
  await page.getByText(/SCH Jakarta berhasil diproses: 2 agent terpetakan\./).isVisible()
);
check(
  "header eligible checker shows 1 for Jakarta",
  /1/.test(await headerStatus("Eligible Checker")),
  (await headerStatus("Eligible Checker")).replace(/\s+/g, " ")
);

await page.getByRole("button", { name: /1\. Munculkan Data/ }).click();
check(
  "warns when no main date is chosen",
  await page.getByText("Pilih Tanggal Utama Filter.").isVisible()
);

await page.locator('input[type="date"]').nth(0).fill("2026-10-07");
await page.getByRole("button", { name: /1\. Munculkan Data/ }).click();
await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length > 0, null, {
  timeout: 15000,
});

check("Total Case GAP = 2", (await readMetric("Total Case GAP", "2")) === "2");
check("Total Case WCT = 3", (await readMetric("Total Case WCT", "3")) === "3");
check("Case Redistribusi = 0 before distribution", (await readMetric("Case Redistribusi", "0")) === "0");
check("Agent WCT Eligible = 1", (await readMetric("Agent WCT Eligible", "1")) === "1");

const rowTexts = await page.locator("table tbody tr").allInnerTexts();
const allText = rowTexts.join(" \n ");
check("Jakarta table has 5 rows", rowTexts.length === 5, `rows=${rowTexts.length}`);
check("unknown creator row is dropped", !allText.includes("Not A Real Agent"));
check("WCT creator is preserved", allText.includes("Eka Arsyad Handayani"));
check("Support schedule badge is shown", allText.includes("Support"));

/* ---------------------------------------------------- workspace mengunci tinggi */
check(
  "result table has its own scroll container",
  (await page.locator("#result-scroll").evaluate((el) => getComputedStyle(el).overflowY)) === "auto"
);
check("table header is sticky", (await page.locator("thead th").first().evaluate((el) => getComputedStyle(el).position)) === "sticky");
check(
  "desktop page still does not scroll after data loads",
  await page.evaluate(
    () => document.documentElement.scrollHeight <= window.innerHeight + 2
  ),
  await page.evaluate(
    () => `${document.documentElement.scrollHeight} vs ${window.innerHeight}`
  )
);
check(
  "workspace bottom stays inside the viewport",
  workspaceBox.y + workspaceBox.height <= (await page.evaluate(() => window.innerHeight)) + 1
);

/* ----------------------------------------------------------- distribute JKT */
await page.getByRole("button", { name: /2\. Bagi Checker/ }).click();
check(
  "Jakarta distribution toast is shown",
  await page
    .getByText(/Jakarta: checker berhasil dibagi\. 4 case masuk redistribusi ke 1 agent duty 05-14\./)
    .isVisible()
);
check("Case Redistribusi = 4 after distribution", (await readMetric("Case Redistribusi", "4")) === "4");

const afterRows = await page.locator("table tbody tr").allInnerTexts();
check(
  "Selfin (schedule 15) is redistributed to Yulia",
  afterRows.some((r) => r.includes("CASE-2") && r.includes("Yulia Prihatini"))
);
check(
  "Support case is redistributed to Yulia",
  afterRows.some((r) => r.includes("W-2") && r.includes("Yulia Prihatini"))
);
check(
  "checker badge preserves agent name casing",
  afterRows.some((r) => r.includes("Yulia Prihatini"))
);
check(
  "support agent schedule row is ignored",
  !rowTexts.some((r) => r.includes("6a"))
);
check("category badge is uppercased", rowTexts.every((r) => !r.includes("Biasa") && !r.includes("Wct")));

/* --------------------------------------------------------------- export */
const downloadDir = mkdtempSync(resolve(tmpdir(), "od-download-"));
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.getByRole("button", { name: /3\. Export Excel/ }).click(),
]);

check(
  "export file name is Final_Checker_Distribution_Report.xlsx",
  download.suggestedFilename() === "Final_Checker_Distribution_Report.xlsx",
  download.suggestedFilename()
);

const savedTo = resolve(downloadDir, download.suggestedFilename());
await download.saveAs(savedTo);
const book = XLSX.read(readFileSync(savedTo), { type: "buffer" });
const sheet = book.Sheets[book.SheetNames[0]];
const header = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true })[0].map(String);

check(
  "export column order is locked",
  JSON.stringify(header) ===
    JSON.stringify([
      "No",
      "KATEGORI DATA",
      "CASE_ID",
      "CREATE_DATE",
      "CREATOR",
      "SCHEDULE",
      "LOG IN ID",
      "MSISDN",
      "ID 1",
      "CHECKER",
    ]),
  header.join("|")
);
check("export has no CHECKER TYPE column", !header.includes("CHECKER TYPE"));
check("CASE_ID stays a text cell", sheet.C2?.t === "s", `type=${sheet.C2?.t} value=${sheet.C2?.v}`);

/* ------------------------------------------------ formatting excel hasil export */
const archive = unzipSync(new Uint8Array(readFileSync(savedTo)));
const sheetXml = strFromU8(archive["xl/worksheets/sheet1.xml"]);
const stylesXml = strFromU8(archive["xl/styles.xml"]);

check("export header has a coloured fill", stylesXml.includes("1F4E79"));
check("export header font is white and bold", stylesXml.includes("FFFFFFFF"));
check("export cells are centred", stylesXml.includes('horizontal="center"'));
check("export cells have thin borders", /<left style="thin"/.test(stylesXml));
check("export header row is frozen", /<pane[^>]*state="frozen"/.test(sheetXml));
check("export has an autofilter", sheetXml.includes("<autoFilter"));

/* ------------------------------------------------------------- Jogja flow */
await page.locator("#site-tab-jogja").click();
await page.waitForTimeout(400);

check(
  "switching to Jogja shows the Jogja empty state",
  await page.getByText("Belum ada hasil Jogja").isVisible()
);
check(
  "Jogja tab has its own master agent count",
  /201/.test(await headerStatus("Master Agent")),
  (await headerStatus("Master Agent")).replace(/\s+/g, " ")
);
check("Jogja upload fields are empty", (await page.getByText("Choose File").count()) === 3);

await upload(0, fixture("LogBiasaJogja.xlsx"));
await upload(1, fixture("ScheduleJogja.xlsx"));
await upload(2, fixture("CO_WCTJogja.xlsx"));
await page.waitForTimeout(700);

check(
  "Jogja SCH toast is shown",
  await page.getByText(/SCH Jogja berhasil diproses: 2 agent terpetakan\./).isVisible()
);

await page.getByRole("button", { name: /1\. Munculkan Data/ }).click();
await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length > 0, null, {
  timeout: 15000,
});

check("Jogja Total Case GAP = 1", (await readMetric("Total Case GAP", "1")) === "1");
check("Jogja Total Case WCT = 1", (await readMetric("Total Case WCT", "1")) === "1");
check("Jogja Agent WCT Eligible = 1", (await readMetric("Agent WCT Eligible", "1")) === "1");

const jogjaRowTexts = await page.locator("table tbody tr").allInnerTexts();
const jogjaText = jogjaRowTexts.join(" \n ");
check("Jogja table has 2 rows", jogjaRowTexts.length === 2, `rows=${jogjaRowTexts.length}`);
check("Jogja table has no Jakarta case", !jogjaText.includes("CASE-2") && !jogjaText.includes("W-2"));
check("Jogja table keeps Jogja cases", jogjaText.includes("JOG-1") && jogjaText.includes("JW-1"));

await page.getByRole("button", { name: /2\. Bagi Checker/ }).click();
check(
  "Jogja distribution toast is shown",
  await page
    .getByText(/Jogja: checker berhasil dibagi\. 1 case masuk redistribusi ke 1 agent duty 05-14\./)
    .isVisible()
);
const jogjaAfter = await page.locator("table tbody tr").allInnerTexts();
check(
  "Jogja cases go to the Jogja agent",
  jogjaAfter.every((row) => row.includes("Sidiq Arief Rivai"))
);
check(
  "Jakarta agent never appears as Jogja checker",
  !jogjaAfter.some((row) => row.includes("Yulia Prihatini"))
);

/* ---------------------------------------------------- hasil per site tetap */
await page.locator("#site-tab-jakarta").click();
await page.waitForTimeout(400);
check("Jakarta result is restored", (await page.locator("table tbody tr").count()) === 5);
check(
  "Jakarta redistribution count is restored",
  (await readMetric("Case Redistribusi", "4")) === "4"
);
check(
  "Jogja rows do not leak into Jakarta",
  !(await page.locator("table tbody tr").allInnerTexts()).join(" ").includes("JOG-1")
);

/* --------------------------------------------------------------- riwayat */
await page.getByRole("button", { name: "Riwayat" }).click();
await page.waitForTimeout(350);
const historyDialog = page.getByRole("dialog");
check(
  "history dialog opens",
  await page.getByRole("heading", { name: "Riwayat Penarikan CO" }).isVisible()
);
check(
  "history shows the Jakarta run",
  (await historyDialog.getByText(/5 case · 4 redistribusi/).count()) > 0
);
await page.locator("#history-site-tab-jogja").click();
await page.waitForTimeout(300);
check(
  "history switches to the Jogja run independently",
  (await historyDialog.getByText(/2 case · 1 redistribusi/).count()) > 0
);
check(
  "Jogja history recap only lists the Jogja agent",
  (await historyDialog.getByText("Sidiq Arief Rivai").count()) > 0 &&
    (await historyDialog.getByText("Yulia Prihatini").count()) === 0
);
await page.keyboard.press("Escape");
await page.waitForTimeout(350);

/* ---------------------------------------------------------------- bantuan */
await page.getByRole("button", { name: "Bantuan" }).click();
await page.waitForTimeout(350);
const dialog = page.getByRole("dialog");
check("help dialog opens from the control panel", await dialog.isVisible());
check(
  "help dialog shows the guide title",
  await page.getByRole("heading", { name: "Cara Penggunaan" }).isVisible()
);
check("help dialog lists the 6 steps", (await dialog.locator("ol > li").count()) === 6);
check(
  "help dialog explains the site tabs",
  (await page.getByText(/Pilih Jakarta atau Jogja di header/).count()) > 0
);

await page.keyboard.press("Escape");
await page.waitForTimeout(350);
check("help dialog closes with Escape", (await page.getByRole("dialog").count()) === 0);

await page.getByRole("button", { name: "Bantuan" }).click();
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Mengerti" }).click();
await page.waitForTimeout(350);
check("help dialog closes with the confirm button", (await page.getByRole("dialog").count()) === 0);

/* --------------------------------------------------------------- mobile */
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);

const mobilePanel = await page.locator("#control-panel").boundingBox();
const mobileWorkspace = await page.locator("#workspace").boundingBox();
check(
  "mobile stacks the control panel above the workspace",
  mobilePanel.y + mobilePanel.height <= mobileWorkspace.y + 1,
  `panel bottom ${Math.round(mobilePanel.y + mobilePanel.height)}, workspace top ${Math.round(mobileWorkspace.y)}`
);
check(
  "mobile page can scroll",
  await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 2)
);
check(
  "data table scrolls horizontally on mobile",
  await page
    .locator("#result-scroll")
    .evaluate((el) => el.scrollWidth > el.clientWidth + 20)
);

/* --------------------------------------------------------------- GAP CO */
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);

await page.getByRole("button", { name: "GAP CO" }).click();
await page.waitForTimeout(350);

check(
  "menu switches to the GAP CO workspace",
  await page.getByRole("heading", { name: "GAP CO" }).isVisible()
);
check(
  "CO control panel is unmounted while GAP CO is active",
  (await page.locator("#control-panel").count()) === 0
);
check(
  "GAP CO panel shows the copyright and app version",
  await page.getByText(/© 2026 Wira Yudha · Versi 3\.1/).first().isVisible()
);

await upload(0, fixture("GapExport.xlsx")); // File GAP Export
await upload(1, fixture("SC.xlsx"));
await upload(2, fixture("WCTRef.xlsx"));
await page.waitForTimeout(500);

await page.getByRole("button", { name: /1\. Proses Data/ }).click();
await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length > 0, null, {
  timeout: 15000,
});

check("GAP Total = 3", (await readMetric("Total GAP", "3")) === "3");
check("GAP Done CO = 2", (await readMetric("Done CO", "2")) === "2");
// C101 BIASA hanya Direction Inbound: acuan ketemu tapi tanpa Outbound/Attempt.
check("GAP Belum CO = 1", (await readMetric("Belum CO", "1")) === "1");
check("GAP CO Tidak Sesuai = 0", (await readMetric("CO Tidak Sesuai", "0")) === "0");

const gapRowsText = (await page.locator("table tbody tr").allInnerTexts()).join(" \n ");
check("GAP table shows a Done CO row", gapRowsText.includes("Done CO"));
check("GAP table shows a Belum CO row", gapRowsText.includes("Belum CO"));
check("GAP table keeps the CASE_ID text", gapRowsText.includes("6281234567890123"));
check("GAP table shows the Done CO badge", gapRowsText.includes("Done CO"));
check(
  "GAP table shows the WCT Title",
  gapRowsText.includes("6281234567890123 - Outbound - WCT")
);

const [gapDownload] = await Promise.all([
  page.waitForEvent("download", { timeout: 15000 }),
  page.getByRole("button", { name: /2\. Download Excel/ }).click(),
]);
check(
  "GAP export file name is Hasil_Proses_GAP_CO.xlsx",
  gapDownload.suggestedFilename() === "Hasil_Proses_GAP_CO.xlsx",
  gapDownload.suggestedFilename()
);

const gapSaved = resolve(downloadDir, gapDownload.suggestedFilename());
await gapDownload.saveAs(gapSaved);
const gapBook = XLSX.read(readFileSync(gapSaved), { type: "buffer" });
const gapHeader = XLSX.utils
  .sheet_to_json(gapBook.Sheets[gapBook.SheetNames[0]], { header: 1, raw: true })[0]
  .map(String);
check(
  "GAP export ends with Status, Keterangan and Result GAP CO",
  gapHeader.slice(-3).join("|") === "Status|Keterangan|Result GAP CO",
  gapHeader.join("|")
);
check(
  "GAP export puts the WCT Title right after CASE_ID",
  gapHeader[gapHeader.indexOf("CASE_ID") + 1] === "Title WCT",
  gapHeader.join("|")
);
check(
  "GAP export has no __EMPTY columns",
  gapHeader.every((header) => !/^__EMPTY/i.test(header)),
  gapHeader.join("|")
);

const gapData = XLSX.utils.sheet_to_json(gapBook.Sheets[gapBook.SheetNames[0]], { defval: "" });
const gapWctRow = gapData.find((row) => String(row.CASE_ID) === "6281234567890123");
const gapBiasaRow = gapData.find((row) => String(row.CASE_ID) === "C100");
check(
  "GAP export shows the WCT Title next to the CASE_ID",
  Boolean(gapWctRow) &&
    gapWctRow["Title WCT"] === "6281234567890123 - Outbound - WCT" &&
    gapBiasaRow["Title WCT"] === "",
  `${String(gapWctRow && gapWctRow["Title WCT"])} / ${String(gapBiasaRow && gapBiasaRow["Title WCT"])}`
);
check(
  "Result GAP CO shows Done CO for the WCT row",
  Boolean(gapWctRow) &&
    gapWctRow["Result GAP CO"] === "Done CO" &&
    gapWctRow.Status === "Done CO",
  `${gapWctRow && gapWctRow["Result GAP CO"]} / ${gapWctRow && gapWctRow.Status}`
);
check(
  "Result GAP CO shows Done CO for the BIASA Done CO row",
  Boolean(gapBiasaRow) && gapBiasaRow["Result GAP CO"] === "Done CO",
  String(gapBiasaRow && gapBiasaRow["Result GAP CO"])
);
const gapBiasaInbound = gapData.find((row) => String(row.CASE_ID) === "C101");
check(
  "Result GAP CO shows Inbound for the BIASA Belum CO row",
  Boolean(gapBiasaInbound) &&
    gapBiasaInbound["Result GAP CO"] === "Inbound" &&
    gapBiasaInbound.Status === "Belum CO",
  `${gapBiasaInbound && gapBiasaInbound["Result GAP CO"]} / ${gapBiasaInbound && gapBiasaInbound.Status}`
);
const gapArchive = unzipSync(new Uint8Array(readFileSync(gapSaved)));
check(
  "GAP export header row is frozen",
  /<pane[^>]*state="frozen"/.test(strFromU8(gapArchive["xl/worksheets/sheet1.xml"]))
);

await page.getByRole("button", { name: "Ownership" }).click();
await page.waitForTimeout(350);
check(
  "switching back restores the CO control panel",
  await page.locator("#control-panel").isVisible()
);

/* ------------------------------------------------------------------ admin */
await page.locator("#admin-open").click();
await page.waitForTimeout(350);
check("admin logo opens the login dialog", await page.getByRole("dialog").isVisible());

await page.locator("#admin-user").fill("Administrator");
await page.locator("#admin-pass").fill("salah");
await page.getByRole("button", { name: "Masuk" }).click();
await page.waitForTimeout(250);
check(
  "wrong admin password is rejected",
  await page.locator("#admin-login-error").isVisible()
);

await page.locator("#admin-pass").fill("Password*14");
await page.getByRole("button", { name: "Masuk" }).click();
await page.waitForTimeout(300);
check(
  "correct credentials open the site master panel",
  (await page.locator("#admin-regular-count").innerText()).trim() === "97"
);
check(
  "admin shows the site's Support count",
  (await page.locator("#admin-support-count").innerText()).trim() === "31"
);

// Import file yang seluruh barisnya sudah ada di master: mode tambah memang
// tidak bisa jalan (tidak ada data baru), tapi mode ganti harus mengaktifkan
// tombol import.
const duplicateBook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(
  duplicateBook,
  XLSX.utils.aoa_to_sheet([
    ["No ", "Agent ", "Chanel ", "Status"],
    [1, "Yulia Prihatini", "XL Home Prio WABA", "Agent Utama"],
  ]),
  "Agent"
);
const duplicatePath = resolve(
  mkdtempSync(resolve(tmpdir(), "od-import-")),
  "duplikat.xlsx"
);
XLSX.writeFile(duplicateBook, duplicatePath);

await page.getByRole("dialog").locator("input[type=file]").setInputFiles(duplicatePath);
await page.waitForTimeout(400);
check(
  "import button stays disabled when every row already exists (merge mode)",
  await page.locator("#admin-import-submit").isDisabled()
);
check(
  "disabled import explains why and points to replace mode",
  await page.locator("#admin-import-empty").isVisible()
);
await page.getByLabel("Ganti seluruh master site ini").check();
await page.waitForTimeout(200);
check(
  "switching to replace enables the import button",
  await page.locator("#admin-import-submit").isEnabled()
);
await page.getByRole("button", { name: "Batal" }).click();
await page.waitForTimeout(200);

await page.locator("#admin-add-name").fill("Test Admin Agent");
await page.locator("#admin-add-channel").fill("XL Home Prio WABA");
await page.locator("#admin-add-submit").click();
await page.waitForTimeout(250);
check(
  "adding an agent increases the Jakarta Agent Utama count",
  (await page.locator("#admin-regular-count").innerText()).trim() === "98"
);

// Agent Jakarta tidak boleh muncul di master Jogja.
await page.locator("#admin-site-tab-jogja").click();
await page.waitForTimeout(250);
check(
  "admin site switch shows the Jogja master",
  (await page.locator("#admin-regular-count").innerText()).trim() === "201"
);
await page.getByLabel("Cari agent Jogja").fill("Test Admin Agent");
await page.waitForTimeout(200);
check(
  "Jakarta agent is not present in the Jogja master",
  (await page.locator("#admin-list li").count()) === 0 &&
    (await page.getByText("Tidak ada agent yang cocok.").isVisible())
);
await page.locator("#admin-site-tab-jakarta").click();
await page.waitForTimeout(250);

await page.getByRole("button", { name: "Selesai" }).click();
await page.waitForTimeout(350);
check("admin dialog closes", (await page.getByRole("dialog").count()) === 0);

const adminMasterBlock = await headerStatus("Master Agent");
check(
  "header Master Agent follows the edited Jakarta list",
  /98/.test(adminMasterBlock),
  adminMasterBlock.replace(/\s+/g, " ")
);

// Perubahan harus tersimpan di browser (localStorage), bukan hanya di memori.
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(500);
const masterAfterReload = await headerStatus("Master Agent");
check(
  "agent change survives a reload",
  /98/.test(masterAfterReload),
  masterAfterReload.replace(/\s+/g, " ")
);

await page.locator("#admin-open").click();
await page.waitForTimeout(300);
await page.locator("#admin-user").fill("Administrator");
await page.locator("#admin-pass").fill("Password*14");
await page.getByRole("button", { name: "Masuk" }).click();
await page.waitForTimeout(300);
await page.locator("#admin-reset").click();
await page.waitForTimeout(250);
check(
  "reset restores the Jakarta base list only",
  (await page.locator("#admin-regular-count").innerText()).trim() === "97"
);
await page.getByRole("button", { name: "Selesai" }).click();
await page.waitForTimeout(300);

/* --------------------------------------------------------------- health */
check("no page errors", pageErrors.length === 0, pageErrors.join(" | "));

await browser.close();

console.log(`\n${failures.length === 0 ? "ALL CHECKS PASSED" : `${failures.length} CHECK(S) FAILED`}`);
process.exit(failures.length === 0 ? 0 : 1);
