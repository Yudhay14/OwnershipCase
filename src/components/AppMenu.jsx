import { ScanSearch, ShieldCheck, Table2 } from "lucide-react";
import { LogoMark } from "./Logo.jsx";

/**
 * Menu utama aplikasi. Rail tipis navy di kiri (desktop) / bar horizontal (mobile)
 * untuk berpindah antara menu Penarikan CO (Ownership Digital) dan GAP CO, plus
 * tombol admin di pojok bawah untuk mengelola master agent per site.
 *
 * Murni navigasi UI - tidak menyentuh logic menu mana pun.
 */

const ITEMS = [
  {
    id: "ownership",
    label: "Ownership",
    title: "Ownership Digital",
    Icon: Table2,
  },
  {
    id: "gapco",
    label: "GAP CO",
    title: "GAP CO",
    Icon: ScanSearch,
  },
];

const BASE_ITEM =
  "focus-ring flex flex-1 items-center justify-center gap-2 rounded-md px-2.5 py-2 text-[10px] font-semibold uppercase tracking-[0.06em] transition-colors lg:flex-none lg:flex-col lg:gap-1.5 lg:px-1.5 lg:py-2.5 lg:text-[9.5px]";

export default function AppMenu({ active, onChange, onOpenAdmin }) {
  return (
    <nav
      id="app-menu"
      aria-label="Menu utama"
      className="flex shrink-0 items-stretch gap-1 border-b border-brand-700 bg-brand-800 p-1.5 lg:h-full lg:w-[92px] lg:flex-col lg:gap-1 lg:border-b-0 lg:border-r lg:p-2"
    >
      {/* Logo aplikasi */}
      <a
        href="#app-menu"
        aria-label="CO System"
        className="hidden shrink-0 items-center justify-center rounded-md py-1 lg:flex"
      >
        <LogoMark size={24} className="text-brand-100" />
      </a>
      <span aria-hidden="true" className="mx-2 mb-1 hidden h-px bg-brand-700 lg:block" />

      {ITEMS.map((item) => {
        const isActive = active === item.id;
        const Icon = item.Icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            aria-current={isActive ? "page" : undefined}
            title={item.title}
            className={`${BASE_ITEM} ${
              isActive
                ? "bg-brand-600 text-white"
                : "text-brand-200 hover:bg-brand-700 hover:text-white"
            }`}
          >
            <Icon size={17} strokeWidth={1.9} className="shrink-0" />
            <span data-menu-label={item.id} className="max-w-full leading-tight">
              {item.label}
            </span>
          </button>
        );
      })}

      {/* Admin di pojok */}
      <button
        id="admin-open"
        type="button"
        onClick={onOpenAdmin}
        title="Admin - kelola master agent Jakarta & Jogja"
        className={`${BASE_ITEM} mt-1 border border-brand-700 text-brand-200 hover:border-brand-500 hover:bg-brand-700 hover:text-white lg:mt-auto lg:self-center lg:rounded-full lg:border-brand-600 lg:px-2.5 lg:py-2.5`}
      >
        <ShieldCheck size={17} strokeWidth={1.9} />
        <span className="lg:hidden">Admin</span>
      </button>
    </nav>
  );
}
