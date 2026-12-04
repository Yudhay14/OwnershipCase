import StatusBadge from "./StatusBadge.jsx";
import { GAP_RESULT_KEYS, GAP_CO_KEY, GAP_STATUS_KEY } from "../utils/gapco.js";

/**
 * Tabel hasil GAP CO. Kolom mengikuti data GAP apa adanya (urutan kunci dari
 * file export Ownership Digital), ditambah Title WCT di sebelah CASE_ID, lalu
 * ditutup Status, Keterangan, dan Result GAP CO (paling kanan). Tabel mengisi
 * sisa tinggi workspace dan punya scroll sendiri.
 */

// Result GAP CO: kolom kuning dengan teks hijau / oranye / merah.
const RESULT_TEXT_CLASS = {
  "Done CO": "text-success-700",
  Inbound: "text-warning-700",
  "Belum CO": "text-danger-700",
};

const STATUS_VARIANT = {
  "Done CO": "done",
  "Belum CO": "belum",
  "CO Tidak Sesuai": "tidak",
};

const TH =
  "sticky top-0 z-10 h-[38px] border-b border-line bg-brand-50 px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-brand-700 whitespace-nowrap";
const TD = "px-3 align-middle text-[12px] whitespace-nowrap";

/** Header data GAP = kunci baris pertama tanpa kolom hasil tambahan. */
export function gapBaseHeaders(rows) {
  if (!rows.length) return [];
  return Object.keys(rows[0]).filter((key) => !GAP_RESULT_KEYS.includes(key));
}

export default function GapCoTable({ rows }) {
  if (rows.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-md border border-line bg-white px-4 py-10 text-center">
        <div>
          <p className="text-[12.5px] font-semibold text-ink">Tidak ada data GAP yang terbaca.</p>
          <p className="mt-1 text-[11px] text-muted">
            Periksa file GAP Export yang diunggah, lalu proses ulang.
          </p>
        </div>
      </div>
    );
  }

  const baseHeaders = gapBaseHeaders(rows);
  const minWidth = Math.max(760, baseHeaders.length * 160 + 420);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-line bg-white max-lg:max-h-[70vh] max-lg:min-h-[380px]">
      <div id="gapco-scroll" className="sd-scroll min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left" style={{ minWidth }}>
          <thead>
            <tr>
              <th scope="col" className={`${TH} w-[54px] text-right`}>
                No
              </th>
              {baseHeaders.map((header) => (
                <th key={header} scope="col" className={TH}>
                  {header}
                </th>
              ))}
              <th scope="col" className={`${TH} w-[128px]`}>
                {GAP_STATUS_KEY}
              </th>
              <th scope="col" className={`${TH} min-w-[190px]`}>
                Keterangan
              </th>
              <th scope="col" className={`${TH} w-[120px]`}>
                {GAP_CO_KEY}
              </th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row, index) => (
              <tr
                key={index}
                className={`sd-row-in h-[44px] border-b border-line transition-colors last:border-b-0 ${
                  index % 2 === 1 ? "bg-subtle hover:bg-brand-50/60" : "bg-white hover:bg-brand-50/60"
                }`}
                style={{ animationDelay: `${Math.min(index, 12) * 12}ms` }}
              >
                <td className={`${TD} tnum text-right font-medium text-slate-400`}>{index + 1}</td>

                {baseHeaders.map((header) => (
                  <td key={header} className={`${TD} max-w-[260px] truncate text-slate-600`} title={String(row[header] ?? "")}>
                    {String(row[header] ?? "")}
                  </td>
                ))}

                <td className={TD}>
                  <StatusBadge variant={STATUS_VARIANT[row[GAP_STATUS_KEY]] || "neutral"}>
                    {row[GAP_STATUS_KEY]}
                  </StatusBadge>
                </td>

                <td className={`${TD} max-w-[280px] truncate text-slate-500`} title={String(row.Keterangan ?? "")}>
                  {String(row.Keterangan ?? "")}
                </td>

                <td className="bg-warning-50 px-3 text-center align-middle text-[12px] font-semibold">
                  <span className={RESULT_TEXT_CLASS[row[GAP_CO_KEY]] || "text-slate-700"}>
                    {row[GAP_CO_KEY]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-line bg-subtle px-3 py-2">
        <p className="tnum text-[10.5px] text-muted">
          Menampilkan <span className="font-semibold text-ink">{rows.length}</span> baris
        </p>
        <p className="hidden text-[10.5px] text-muted sm:block">
          Data GAP ditampilkan apa adanya &middot; ditambah kolom Title WCT, Status, Keterangan, dan Result GAP CO
        </p>
      </div>
    </div>
  );
}
