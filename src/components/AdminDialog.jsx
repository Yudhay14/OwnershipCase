import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  KeyRound,
  Pencil,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ADMIN_PASSWORD, ADMIN_USERNAME } from "../config/admin.js";
import {
  AGENT_LISTS,
  AGENT_STATUS_LABELS,
  IMPORT_MODES,
  agentKey,
  getRemovedAgents,
  isAddedAgent,
  isEditedAgent,
} from "../utils/agentStore.js";
import {
  buildAgentImportPreview,
  getImportReadiness,
  readAgentWorkbook,
} from "../utils/agentImport.js";
import { useAgentStore } from "../hooks/useAgentStore.js";
import SiteTabs from "./SiteTabs.jsx";
import { DEFAULT_SITE, SITE_LABELS } from "../utils/sites.js";

/**
 * Gerbang admin + pengelola master agent per site.
 *
 * Alur: klik logo di pojok -> login -> pilih site (Jakarta / Jogja) -> kelola
 * Agent Utama & Agent Support site tersebut. Fitur: import Excel (tambah atau
 * ganti seluruh master), tambah manual, edit, hapus, ubah kategori, cari, dan
 * lihat jumlah agent per kategori.
 *
 * Daftar dasar di src/data/siteAgents.js tidak pernah diubah; semua perubahan
 * disimpan sebagai override per site di Supabase (cache: localStorage) sehingga
 * bisa dibalik dan ikut tersinkron di browser lain.
 */

const INPUT =
  "focus-ring w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[12.5px] text-ink transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-400";

const LABEL = "mb-1 block text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-500";

const PRIMARY_BTN =
  "focus-ring inline-flex items-center justify-center gap-1.5 rounded-md bg-brand-600 px-3.5 py-2 text-[11.5px] font-bold uppercase tracking-[0.05em] text-white transition-all hover:-translate-y-px hover:bg-brand-700 active:translate-y-0 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:hover:translate-y-0";

const OUTLINE_BTN =
  "focus-ring inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold uppercase tracking-[0.05em] text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-300";

const STATUS_TONE = {
  success: "text-success-600",
  danger: "text-red-600",
  warning: "text-amber-600",
};

export default function AdminDialog({ open, onClose }) {
  const [authed, setAuthed] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [site, setSite] = useState(DEFAULT_SITE);
  const store = useAgentStore(site);

  const [tab, setTab] = useState(AGENT_LISTS.REGULAR);
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [newChannel, setNewChannel] = useState("");
  const [newStatus, setNewStatus] = useState(AGENT_LISTS.REGULAR);
  const [formMessage, setFormMessage] = useState(null);
  const [addedKey, setAddedKey] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [editing, setEditing] = useState(null);
  const [importState, setImportState] = useState(null);
  const [importMode, setImportMode] = useState(IMPORT_MODES.MERGE);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const resetFormState = () => {
    setTab(AGENT_LISTS.REGULAR);
    setQuery("");
    setNewName("");
    setNewChannel("");
    setNewStatus(AGENT_LISTS.REGULAR);
    setFormMessage(null);
    setAddedKey(null);
    setPendingDelete(null);
    setEditing(null);
    setImportState(null);
    setImportMode(IMPORT_MODES.MERGE);
  };

  // Reset seluruh state saat dialog ditutup supaya login diminta lagi.
  useEffect(() => {
    if (open) return;
    setAuthed(false);
    setUsername("");
    setPassword("");
    setLoginError("");
    setSite(DEFAULT_SITE);
    resetFormState();
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Setelah agent ditambahkan, gulir daftar ke barisnya supaya admin langsung
  // melihat hasilnya (agent baru selalu berada di urutan paling akhir).
  useEffect(() => {
    if (!addedKey) return undefined;
    const row = document.getElementById(`admin-row-${addedKey}`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const timer = window.setTimeout(() => setAddedKey(null), 2600);
    return () => window.clearTimeout(timer);
  }, [addedKey, tab, site]);

  const lists = {
    [AGENT_LISTS.REGULAR]: { label: "Agent Utama", list: store.agentMaster },
    [AGENT_LISTS.SUPPORT]: { label: "Agent Support", list: store.supportMaster },
  };
  const active = lists[tab];
  const removedAgents = getRemovedAgents(tab, site);
  const readiness = importState
    ? getImportReadiness(importState.preview, importMode)
    : null;

  const keyword = query.trim().toLowerCase();
  const filtered = keyword
    ? active.list.filter(
        (agent) =>
          agent.name.toLowerCase().includes(keyword) ||
          String(agent.channel || "").toLowerCase().includes(keyword) ||
          String(agent.ldap || "").toLowerCase().includes(keyword)
      )
    : active.list;

  function submitLogin(event) {
    event.preventDefault();
    if (username.trim() === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      setAuthed(true);
      setLoginError("");
      return;
    }
    setLoginError("Username atau password salah.");
  }

  function switchSite(next) {
    setSite(next);
    resetFormState();
  }

  function switchTab(next) {
    setTab(next);
    setQuery("");
    setNewStatus(next);
    setFormMessage(null);
    setAddedKey(null);
    setPendingDelete(null);
    setEditing(null);
  }

  function submitAdd(event) {
    event.preventDefault();
    const payload = { name: newName, channel: newChannel };
    const result =
      newStatus === AGENT_LISTS.REGULAR
        ? store.addRegular(payload)
        : store.addSupport(payload);

    if (result.ok) {
      // Pindah ke kategori tujuan dan kosongkan pencarian, kalau tidak agent
      // baru tidak kelihatan saat kategori di form beda dengan tab yang dibuka
      // atau saat kolom cari masih berisi kata kunci.
      setTab(newStatus);
      setQuery("");
      setAddedKey(agentKey(payload));
      setFormMessage({
        tone: "success",
        text: `${newName.trim()} ditambahkan ke ${AGENT_STATUS_LABELS[newStatus]} site ${SITE_LABELS[site]}.`,
      });
      setNewName("");
      setNewChannel("");
    } else {
      setFormMessage({ tone: "danger", text: result.message });
    }
  }

  function startEdit(agent) {
    setEditing({
      key: agent.key,
      name: agent.name,
      channel: agent.channel || "",
      status: tab,
    });
    setFormMessage(null);
    setPendingDelete(null);
  }

  function submitEdit(event) {
    event.preventDefault();
    if (!editing) return;

    const result = store.update(tab, editing.key, {
      name: editing.name,
      channel: editing.channel,
      status: editing.status,
    });

    if (!result.ok) {
      setFormMessage({ tone: "danger", text: result.message });
      return;
    }

    const moved = editing.status !== tab;
    setFormMessage({
      tone: "success",
      text: moved
        ? `Agent dipindahkan ke ${AGENT_STATUS_LABELS[editing.status]}.`
        : "Data agent diperbarui.",
    });
    setEditing(null);
  }

  function handleDelete(key) {
    if (pendingDelete !== key) {
      setPendingDelete(key);
      return;
    }
    if (tab === AGENT_LISTS.REGULAR) store.removeRegular(key);
    else store.removeSupport(key);
    setPendingDelete(null);
    setFormMessage(null);
  }

  function handleRestore(key) {
    if (tab === AGENT_LISTS.REGULAR) store.restoreRegular(key);
    else store.restoreSupport(key);
  }

  async function handleImportFile(file) {
    if (!file) return;
    setImporting(true);
    setFormMessage(null);

    try {
      const result = await readAgentWorkbook(file);
      if (!result.ok) {
        setImportState(null);
        setFormMessage({ tone: "danger", text: result.message });
        return;
      }

      setImportState({
        fileName: file.name,
        preview: buildAgentImportPreview(site, result.rows),
      });
      setImportMode(IMPORT_MODES.MERGE);
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function runImport() {
    if (!importState) return;

    const rows = importState.preview.rows
      .filter((row) => !row.error)
      .map((row) => ({ name: row.name, channel: row.channel, status: row.status }));

    const result = store.importAgents(rows, importMode);
    if (!result.ok) {
      setFormMessage({ tone: "danger", text: result.message });
      return;
    }

    const skipped = result.skipped || [];
    setFormMessage({
      tone: skipped.length > 0 ? "warning" : "success",
      text:
        `${result.imported} agent diimpor ke site ${SITE_LABELS[site]} ` +
        `(${importMode === IMPORT_MODES.REPLACE ? "mengganti master" : "menambah data"}).` +
        (skipped.length > 0
          ? ` ${skipped.length} baris dilewati: ${skipped
              .slice(0, 3)
              .map((item) => item.name)
              .join(", ")}${skipped.length > 3 ? ", ..." : ""}.`
          : ""),
    });
    setImportState(null);
  }

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/45"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-title"
            initial={{ opacity: 0, y: 10, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`relative my-auto flex max-h-[92vh] w-full flex-col overflow-hidden rounded-md border border-slate-200 bg-white shadow-[0_18px_50px_rgba(16,24,40,0.22)] ${
              authed ? "max-w-4xl" : "max-w-sm"
            }`}
          >
            {authed ? (
              <>
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-600 text-white">
                      <ShieldCheck size={15} />
                    </span>
                    <div>
                      <h2 id="admin-title" className="text-[13px] font-bold text-slate-800">
                        Master Data Agent
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Jakarta dan Jogja punya master agent sendiri. Perubahan disimpan ke
                        database bersama dan bisa dibalik.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="focus-ring -mr-1 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Tutup pengaturan agent"
                  >
                    <X size={16} />
                  </button>
                </header>

                {/* Pilih site */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/60 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-500">
                      Site
                    </span>
                    <SiteTabs site={site} onChange={switchSite} idPrefix="admin-site" />
                  </div>
                  <p className="tnum text-[10.5px] font-semibold text-slate-500">
                    {SITE_LABELS[site]}: {store.masterCount} Agent Utama &middot;{" "}
                    {store.supportCount} Agent Support
                  </p>
                </div>

                {/* Kategori */}
                <div className="flex items-center gap-1 border-b border-slate-200 px-4 pt-2.5">
                  {[AGENT_LISTS.REGULAR, AGENT_LISTS.SUPPORT].map((id) => {
                    const isActive = tab === id;
                    const count =
                      id === AGENT_LISTS.REGULAR ? store.masterCount : store.supportCount;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => switchTab(id)}
                        className={`focus-ring -mb-px flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-[11.5px] font-bold uppercase tracking-[0.05em] transition-colors ${
                          isActive
                            ? "border-brand-600 text-brand-700"
                            : "border-transparent text-slate-400 hover:text-slate-600"
                        }`}
                      >
                        <Users size={12.5} />
                        {lists[id].label}
                        <span
                          id={`admin-${id}-count`}
                          className="tnum rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-500"
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="sd-scroll flex-1 overflow-y-auto px-4 py-3.5">
                  {/* Aksi utama */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[160px] flex-1">
                      <Search
                        size={13}
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={`Cari nama / channel / LDAP di ${SITE_LABELS[site]}...`}
                        aria-label={`Cari agent ${SITE_LABELS[site]}`}
                        className={`${INPUT} pl-7`}
                      />
                    </div>

                    <input
                      ref={fileRef}
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden"
                      onChange={(e) => {
                        const picked = e.target.files?.[0];
                        if (picked) handleImportFile(picked);
                      }}
                    />
                    <button
                      id="admin-import"
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={importing}
                      className={OUTLINE_BTN}
                      title="Import master agent dari Excel"
                    >
                      <Upload size={13} />
                      {importing ? "Membaca..." : "Import Excel"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setTab(AGENT_LISTS.REGULAR);
                        setNewStatus(AGENT_LISTS.REGULAR);
                        setFormMessage(null);
                        document.getElementById("admin-add-name")?.focus();
                      }}
                      className={PRIMARY_BTN}
                    >
                      <UserPlus size={13} />
                      Tambah Agent
                    </button>
                  </div>

                  {formMessage ? (
                    <p
                      role="status"
                      className={`mt-2 text-[11px] font-medium ${
                        STATUS_TONE[formMessage.tone] || "text-slate-600"
                      }`}
                    >
                      {formMessage.text}
                    </p>
                  ) : null}

                  {/* Preview import */}
                  {importState ? (
                    <div className="mt-3 rounded-md border border-steel-200 bg-steel-50/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="truncate text-[11.5px] font-bold text-slate-700">
                          Preview import: {importState.fileName}
                        </p>
                        <p className="tnum text-[10.5px] font-semibold text-slate-500">
                          {readiness.importableCount} siap diimpor &middot;{" "}
                          {readiness.utama} utama &middot; {readiness.support} support
                          {readiness.duplicateCount > 0
                            ? importMode === IMPORT_MODES.REPLACE
                              ? ` · ${readiness.duplicateCount} duplikat ditimpa`
                              : ` · ${readiness.duplicateCount} duplikat dilewati`
                            : ""}
                          {importState.preview.invalidCount > 0
                            ? ` · ${importState.preview.invalidCount} invalid`
                            : ""}
                        </p>
                      </div>

                      {importState.preview.invalidCount > 0 ||
                      readiness.duplicateCount > 0 ? (
                        <p className="mt-1.5 text-[10.5px] font-medium text-amber-700">
                          {importState.preview.invalidCount > 0
                            ? `${importState.preview.invalidCount} baris tanpa nama/status valid ditandai merah dan tidak ikut diimpor. `
                            : ""}
                          {readiness.duplicateCount > 0
                            ? importMode === IMPORT_MODES.REPLACE
                              ? `${readiness.duplicateCount} baris sudah ada di master dan akan ditimpa data file ini.`
                              : `${readiness.duplicateCount} baris sudah ada di master dan dilewati.`
                            : ""}
                        </p>
                      ) : null}

                      {importMode === IMPORT_MODES.MERGE &&
                      readiness.importableCount === 0 ? (
                        <p
                          id="admin-import-empty"
                          className="mt-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800"
                        >
                          Tidak ada agent baru di file ini — semuanya sudah ada di master site.
                          Pilih “Ganti seluruh master site ini” bila ingin memakai data file
                          (master lama diganti).
                        </p>
                      ) : null}

                      <div className="sd-scroll mt-2 max-h-[160px] overflow-y-auto rounded border border-line bg-white">
                        <table className="w-full border-collapse text-left text-[11px]">
                          <thead className="sticky top-0 bg-[#E7EDF4] text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1F4E79]">
                            <tr>
                              <th className="px-2 py-1.5">Baris</th>
                              <th className="px-2 py-1.5">Agent</th>
                              <th className="px-2 py-1.5">Chanel</th>
                              <th className="px-2 py-1.5">Status</th>
                              <th className="px-2 py-1.5">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody>
                            {importState.preview.rows.map((row) => (
                              <tr
                                key={row.rowNumber}
                                className={`border-t border-line/70 ${
                                  row.error
                                    ? "bg-red-50/60"
                                    : row.duplicate
                                      ? importMode === IMPORT_MODES.REPLACE
                                        ? "bg-amber-50/60"
                                        : "bg-red-50/60"
                                      : ""
                                }`}
                              >
                                <td className="tnum px-2 py-1.5 text-slate-400">{row.rowNumber}</td>
                                <td className="px-2 py-1.5 text-slate-700">{row.name || "-"}</td>
                                <td className="px-2 py-1.5 text-slate-500">{row.channel || "-"}</td>
                                <td className="px-2 py-1.5 text-slate-500">
                                  {row.status
                                    ? AGENT_STATUS_LABELS[row.status]
                                    : row.rawStatus || "-"}
                                </td>
                                <td className="px-2 py-1.5">
                                  {row.error ? (
                                    <span className="font-medium text-red-600">{row.reason}</span>
                                  ) : row.duplicate ? (
                                    <span className="font-medium text-amber-700">
                                      {importMode === IMPORT_MODES.REPLACE
                                        ? "Sudah ada — akan ditimpa data file ini"
                                        : row.reason}
                                    </span>
                                  ) : (
                                    <span className="text-success-600">Siap diimpor</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3">
                        {[
                          [IMPORT_MODES.MERGE, "Tambahkan ke master (data lama tetap ada)"],
                          [IMPORT_MODES.REPLACE, "Ganti seluruh master site ini"],
                        ].map(([value, label]) => (
                          <label
                            key={value}
                            className="flex items-center gap-1.5 text-[11px] text-slate-600"
                          >
                            <input
                              type="radio"
                              name="admin-import-mode"
                              value={value}
                              checked={importMode === value}
                              onChange={() => setImportMode(value)}
                              className="accent-brand-600"
                            />
                            {label}
                          </label>
                        ))}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          id="admin-import-submit"
                          type="button"
                          onClick={runImport}
                          disabled={!readiness.canImport}
                          title={
                            readiness.canImport
                              ? undefined
                              : "Tidak ada baris yang bisa diimpor pada mode ini"
                          }
                          className={PRIMARY_BTN}
                        >
                          <Check size={13} />
                          Import {SITE_LABELS[site]}
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportState(null)}
                          className={OUTLINE_BTN}
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Tambah manual */}
                  <form onSubmit={submitAdd} className="mt-3 rounded-md border border-line bg-surface p-3">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-500">
                      <UserPlus size={12} />
                      Tambah agent manual
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_128px_auto]">
                      <div>
                        <label htmlFor="admin-add-name" className={LABEL}>
                          Nama agent
                        </label>
                        <input
                          id="admin-add-name"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Contoh: Budi Santoso"
                          className={INPUT}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-add-channel" className={LABEL}>
                          Chanel (opsional)
                        </label>
                        <input
                          id="admin-add-channel"
                          value={newChannel}
                          onChange={(e) => setNewChannel(e.target.value)}
                          placeholder="Contoh: XL Home Prio WABA"
                          className={INPUT}
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-add-status" className={LABEL}>
                          Kategori
                        </label>
                        <select
                          id="admin-add-status"
                          value={newStatus}
                          onChange={(e) => setNewStatus(e.target.value)}
                          className={INPUT}
                        >
                          <option value={AGENT_LISTS.REGULAR}>Agent Utama</option>
                          <option value={AGENT_LISTS.SUPPORT}>Agent Support</option>
                        </select>
                      </div>
                      <div className="flex items-end">
                        <button
                          id="admin-add-submit"
                          type="submit"
                          disabled={!newName.trim()}
                          className={`${PRIMARY_BTN} w-full sm:w-auto`}
                        >
                          <UserPlus size={13} />
                          Tambah
                        </button>
                      </div>
                    </div>
                  </form>

                  {/* Daftar */}
                  <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.06em] text-slate-400">
                    {filtered.length} dari {active.list.length} {active.label} &middot; site{" "}
                    {SITE_LABELS[site]}
                  </p>

                  <div className="mt-1.5 overflow-hidden rounded-md border border-line">
                    <div className="grid grid-cols-[1fr_110px_96px] gap-2 border-b border-line bg-[#E7EDF4] px-2.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#1F4E79]">
                      <span>Agent / Chanel</span>
                      <span>Kategori</span>
                      <span className="text-right">Aksi</span>
                    </div>

                    {filtered.length === 0 ? (
                      <p className="bg-white px-2.5 py-4 text-center text-[11.5px] text-slate-400">
                        Tidak ada agent yang cocok.
                      </p>
                    ) : null}

                    <ul id="admin-list" className="divide-y divide-line">
                      {filtered.slice(0, 400).map((agent) => {
                        const key = agent.key || agentKey(agent);
                        const isEditing = editing && editing.key === key;
                        const confirming = pendingDelete === key;
                        const added = isAddedAgent(tab, agent, site);
                        const edited = isEditedAgent(tab, agent, site);

                        if (isEditing) {
                          return (
                            <li key={key} className="bg-brand-50/40 px-2.5 py-2">
                              <form onSubmit={submitEdit} className="grid gap-2 sm:grid-cols-[1fr_1fr_120px_auto]">
                                <input
                                  value={editing.name}
                                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                  className={INPUT}
                                  aria-label="Nama agent"
                                />
                                <input
                                  value={editing.channel}
                                  onChange={(e) =>
                                    setEditing({ ...editing, channel: e.target.value })
                                  }
                                  placeholder="Chanel"
                                  className={INPUT}
                                  aria-label="Chanel agent"
                                />
                                <select
                                  value={editing.status}
                                  onChange={(e) =>
                                    setEditing({ ...editing, status: e.target.value })
                                  }
                                  className={INPUT}
                                  aria-label="Kategori agent"
                                >
                                  <option value={AGENT_LISTS.REGULAR}>Agent Utama</option>
                                  <option value={AGENT_LISTS.SUPPORT}>Agent Support</option>
                                </select>
                                <div className="flex items-center gap-1">
                                  <button type="submit" className="focus-ring rounded bg-brand-600 px-2 py-2 text-[10px] font-bold uppercase text-white hover:bg-brand-700">
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditing(null)}
                                    className="focus-ring rounded border border-slate-200 px-2 py-2 text-[10px] font-bold uppercase text-slate-500 hover:bg-slate-100"
                                  >
                                    Batal
                                  </button>
                                </div>
                              </form>
                            </li>
                          );
                        }

                        return (
                          <li
                            key={key}
                            id={`admin-row-${key}`}
                            className={`grid grid-cols-[1fr_110px_96px] items-center gap-2 px-2.5 py-1.5 transition-colors ${
                              addedKey === key
                                ? "bg-brand-50 ring-1 ring-inset ring-brand-400"
                                : "bg-white hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[12.5px] font-medium text-ink" title={agent.name}>
                                {agent.name}
                              </p>
                              <p className="truncate text-[10.5px] text-slate-400">
                                {[agent.channel, agent.ldap].filter(Boolean).join(" · ") || "-"}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {AGENT_STATUS_LABELS[tab]}
                              </span>
                              {added ? (
                                <span className="rounded border border-steel-100 bg-steel-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-steel-700">
                                  Baru
                                </span>
                              ) : null}
                              {edited ? (
                                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-700">
                                  Diedit
                                </span>
                              ) : null}
                            </div>

                            <div className="flex items-center justify-end gap-0.5">
                              {confirming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(key)}
                                    className="focus-ring rounded bg-red-600 px-2 py-1 text-[10px] font-bold uppercase text-white transition-colors hover:bg-red-700"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDelete(null)}
                                    className="focus-ring rounded border border-slate-200 px-2 py-1 text-[10px] font-bold uppercase text-slate-500 transition-colors hover:bg-slate-100"
                                  >
                                    Batal
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(agent)}
                                    className="focus-ring rounded p-1.5 text-slate-300 transition-colors hover:bg-brand-50 hover:text-brand-600"
                                    aria-label={`Edit ${agent.name}`}
                                    title="Edit / ubah kategori"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(key)}
                                    className="focus-ring rounded p-1.5 text-slate-300 transition-colors hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Hapus ${agent.name}`}
                                    title="Hapus dari daftar"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Yang dihapus */}
                  {removedAgents.length > 0 ? (
                    <div className="mt-4 rounded-md border border-amber-200 bg-amber-50/60 px-3 py-3">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-amber-700">
                        Dihapus dari {active.label} (site {SITE_LABELS[site]}) ({removedAgents.length})
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {removedAgents.map((agent) => {
                          const key = agentKey(agent);
                          return (
                            <li key={key} className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate text-[11.5px] text-slate-600">
                                {agent.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRestore(key)}
                                className="focus-ring inline-flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold uppercase text-amber-700 transition-colors hover:bg-amber-100"
                              >
                                <Check size={11} />
                                Pulihkan
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
                  <button
                    id="admin-reset"
                    type="button"
                    onClick={() => {
                      store.reset();
                      setPendingDelete(null);
                      setEditing(null);
                      setImportState(null);
                      setFormMessage({
                        tone: "success",
                        text: `Master agent ${SITE_LABELS[site]} dikembalikan ke kondisi awal.`,
                      });
                    }}
                    className={OUTLINE_BTN}
                  >
                    <RotateCcw size={12} />
                    Kembalikan master {SITE_LABELS[site]}
                  </button>
                  <button type="button" onClick={onClose} className={PRIMARY_BTN}>
                    Selesai
                  </button>
                </footer>
              </>
            ) : (
              <>
                <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3">
                  <div>
                    <h2 id="admin-title" className="text-[13px] font-bold text-slate-800">
                      Login Admin
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Masuk untuk mengelola master agent Jakarta dan Jogja.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="focus-ring -mr-1 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Tutup login admin"
                  >
                    <X size={16} />
                  </button>
                </header>

                <form onSubmit={submitLogin} className="px-4 py-4">
                  <div>
                    <label htmlFor="admin-user" className={LABEL}>
                      Username
                    </label>
                    <input
                      id="admin-user"
                      autoFocus
                      autoComplete="off"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className={INPUT}
                    />
                  </div>
                  <div className="mt-3">
                    <label htmlFor="admin-pass" className={LABEL}>
                      Password
                    </label>
                    <input
                      id="admin-pass"
                      type="password"
                      autoComplete="off"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={INPUT}
                    />
                  </div>

                  {loginError ? (
                    <p
                      id="admin-login-error"
                      role="alert"
                      className="mt-2.5 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-600"
                    >
                      {loginError}
                    </p>
                  ) : null}

                  <button type="submit" className={`${PRIMARY_BTN} mt-4 w-full`}>
                    <KeyRound size={13} />
                    Masuk
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
