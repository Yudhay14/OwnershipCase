import ScannerIllustration from "./ScannerIllustration.jsx";

/** Empty state di workspace kanan: ilustrasi scanner + judul sesuai site. */
export default function EmptyState({
  title = "Belum ada data",
  subtitle = 'Upload file terlebih dahulu kemudian klik "Munculkan Data".',
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <ScannerIllustration />
      <p className="mt-6 text-[15px] font-semibold tracking-tight text-ink">{title}</p>
      <p className="mt-1.5 max-w-[360px] text-[11.5px] leading-relaxed text-muted">{subtitle}</p>
    </div>
  );
}
