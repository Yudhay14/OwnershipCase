import { SITE_LABELS, SITE_ORDER } from "../utils/sites.js";

/**
 * Tab site Jakarta / Jogja. Tab yang aktif menentukan master agent, file
 * GAP/SCH/WCT, hasil distribusi, dan riwayat yang ditampilkan.
 */
export default function SiteTabs({ site, onChange, counts, size = "sm", idPrefix = "site" }) {
  return (
    <div
      role="tablist"
      aria-label="Pilih site"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-line bg-white p-0.5"
    >
      {SITE_ORDER.map((id) => {
        const active = site === id;
        const count = counts ? counts[id] : 0;
        return (
          <button
            key={id}
            id={`${idPrefix}-tab-${id.toLowerCase()}`}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`focus-ring inline-flex items-center gap-1.5 rounded-[4px] px-2.5 font-bold uppercase tracking-[0.05em] transition-colors ${
              size === "sm" ? "py-1.5 text-[10.5px]" : "py-2 text-[11.5px]"
            } ${
              active
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            }`}
          >
            {SITE_LABELS[id]}
            {count > 0 ? (
              <span
                className={`tnum rounded px-1 py-0.5 text-[9.5px] font-bold ${
                  active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
