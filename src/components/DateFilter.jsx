import { CalendarDays } from "lucide-react";

/**
 * Filter tanggal log: tersusun vertikal mengikuti lebar control panel.
 * Aturan filter tetap di src/utils/processing.js.
 */
const INPUT =
  "focus-ring tnum h-[36px] w-full rounded-md border border-line bg-white pl-8 pr-2.5 text-[12px] text-ink transition-colors hover:border-brand-300 focus:border-brand-400";

function DateField({ id, label, required, value, onChange }) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.05em] text-muted">
        {label}
        {required ? (
          <span className="ml-0.5 text-danger-500" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      <span className="relative block">
        <CalendarDays
          size={13}
          strokeWidth={1.8}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={INPUT}
        />
      </span>
    </label>
  );
}

export default function DateFilter({ date1, date2, onDate1Change, onDate2Change }) {
  return (
    <div className="space-y-2.5">
      <DateField
        id="filter-date-1"
        label="Tanggal Utama"
        required
        value={date1}
        onChange={onDate1Change}
      />
      <DateField
        id="filter-date-2"
        label="Tanggal Kedua"
        value={date2}
        onChange={onDate2Change}
      />
    </div>
  );
}
