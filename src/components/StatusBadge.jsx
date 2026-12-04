/**
 * Badge kecil untuk tabel: kategori, schedule, checker.
 * Tanpa `uppercase` menyeluruh supaya nama agent tetap casing aslinya.
 */
const BASE =
  "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10.5px] font-semibold leading-[16px] whitespace-nowrap";

const VARIANTS = {
  // kategori
  biasa: "uppercase bg-slate-50 text-slate-600 border-line",
  wct: "uppercase bg-brand-50 text-brand-700 border-brand-200",

  // schedule
  eligible: "bg-success-50 text-success-700 border-success-200",
  ineligible: "bg-danger-50 text-danger-700 border-danger-200",
  support: "bg-slate-50 text-slate-600 border-line",
  unknown: "bg-warning-50 text-warning-700 border-warning-200",

  // checker
  ownership: "bg-success-50 text-success-700 border-success-200",
  redistribution: "bg-brand-50 text-brand-700 border-brand-200",

  // hasil validasi GAP CO
  done: "bg-success-50 text-success-700 border-success-200",
  inbound: "bg-warning-50 text-warning-700 border-warning-200",
  belum: "bg-warning-50 text-warning-700 border-warning-200",
  tidak: "bg-danger-50 text-danger-700 border-danger-200",

  neutral: "bg-slate-50 text-slate-600 border-line",
};

export default function StatusBadge({ variant = "neutral", children, title, className = "" }) {
  return (
    <span className={`${BASE} ${VARIANTS[variant] || VARIANTS.neutral} ${className}`} title={title}>
      {children}
    </span>
  );
}
