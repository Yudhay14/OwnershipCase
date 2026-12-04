# Ownership Digital

**Creator Ownership & Checker Distribution System** — professional internal operations tool.

Migrasi frontend dari `ownership_digital_checker_v6.html` (HTML + JS + SheetJS) ke
**React + Tailwind CSS + Lucide React + Framer Motion**, ditambah menu **GAP CO** yang
di-port dari `GAPCO_v2.html`.

> **UI/UX dirombak. Business logic, data flow, dan algoritma TIDAK diubah.**
> Dua file legacy (`ownership_digital_checker_v6.html` dan `GAPCO_v2.html`) tetap disimpan
> sebagai sumber kebenaran uji parity — **jangan dihapus**.
>
> **Sejak v3.2 site Jakarta dan Jogja dipisahkan total**: tab site sendiri, master agent
> sendiri, satu input SCH, hasil distribusi dan riwayat sendiri. Algoritma CO (ownership,
> redistribusi round-robin, Support) tetap sama persis.

---

## Menjalankan

```bash
npm install
npm run dev        # development server
npm run build      # production build ke ./dist
npm run preview    # serve hasil build
```

### Penyimpanan bersama (Supabase)

Master agent dan riwayat CO disimpan di Supabase agar tidak hilang saat aplikasi dibuka di
browser atau komputer lain. Tanpa konfigurasi ini aplikasi tetap berjalan seperti biasa
(data hanya tersimpan di browser).

1. Buat project di Supabase, lalu jalankan `supabase/schema.sql` di **SQL Editor**
   (membuat tabel `app_state` beserta policy RLS untuk anon key).
2. Ambil **Project URL** dan **anon public key** di *Project Settings → API*.
3. Isi environment:
   - Netlify: *Site configuration → Environment variables* → `VITE_SUPABASE_URL`,
     `VITE_SUPABASE_ANON_KEY`.
   - Lokal: salin `.env.example` menjadi `.env.local`, lalu isi nilainya.
4. Redeploy (Netlify) atau restart `npm run dev`; variabel `VITE_*` dibaca saat build.

Cara kerja:

- Satu tabel `app_state` berisi 4 baris: `agentOverrides:JAKARTA`, `agentOverrides:JOGJA`,
  `coHistory:JAKARTA`, dan `coHistory:JOGJA`.
- Saat aplikasi dibuka, data cloud ditarik sekali. Bila baris cloud belum ada, data lokal
  yang sudah ada diunggah otomatis (migrasi dari localStorage).
- Setiap perubahan admin atau run baru langsung dikirim ke Supabase (digabung ~300 ms).
- `localStorage` tetap dipakai sebagai cache, jadi data terakhir tetap tampil saat offline.
- Untuk memastikan sudah tersambung, buka **Table Editor → app_state** setelah mengubah
  master agent; baris `agentOverrides:<SITE>` akan muncul/menunjukkan `updated_at` baru.

## Verifikasi

```bash
npm test                         # 50 test: parity (OD + GAPCO) + pipeline + export + agentStore + site + import + riwayat
node scripts/make-fixtures.mjs   # generate Excel fixture (OD + GAP CO + site Jogja)
npm run preview -- --port 4188   # jalankan di terminal lain (pakai port yang bebas)
node scripts/e2e-smoke.mjs http://localhost:4188/   # 100 check e2e di Chrome asli (Jakarta + Jogja + admin + GAP CO)
```

Uji berkas besar (opsional, butuh file WCT puluhan MB):

```bash
npm run fixture:large            # bikin tests/fixtures/CO_WCT_large.xlsx (~65 MB, 100 ribu baris)
npm run check:dense              # buktikan parsing mode dense identik dengan mode default
npm run perf:large -- http://localhost:4188/   # uji UI tetap responsif + hasil tetap benar
```

`tests/parity.test.mjs` membandingkan helper hasil port dengan fungsi asli di
`ownership_digital_checker_v6.html`. **File legacy itu jangan dihapus** — dipakai sebagai
sumber kebenaran uji parity.

---

## Layout: Operational Workspace

```
┌──────┬──────────────────────┬────────────────────────────────────┐
│ MENU │  CONTROL PANEL 304px │  Header + tab site (JKT / JOG)     │
│ 96px │                      ├────────────────────────────────────┤
│      │  1. File CRM         │  Metric bar (4 metrik, satu baris) │
│  OD  │  2. File SCH         ├────────────────────────────────────┤
│ GAP  │  3. File WCT         │  Data Table                        │
│  CO  │  4. Filter Tanggal   │  (sticky header, scroll internal)  │
│      │                      │                                    │
│      │  1. Munculkan Data   │                                    │
│      │  2. Bagi Checker     │                                    │
│      │  3. Export Excel     │                                    │
│      │  Bantuan · Riwayat   │                                    │
└──────┴──────────────────────┴────────────────────────────────────┘
```

Menu rail kiri berisi **Ownership** dan **GAP CO**, plus tombol **admin** di pojok bawah.
Menu aktif menentukan control panel + workspace yang dirender, jadi tiap menu memakai pola yang
sama: panel kiri + workspace kanan. Lebar rail 96px dipilih agar label muat tanpa terpotong
(dijaga oleh check e2e “menu labels fit inside the rail”).

- **Desktop** tinggi terkunci `100vh`: halaman tidak ikut memanjang, tabel punya scroll sendiri.
- **Mobile** satu kolom: control panel di atas, workspace di bawah, halaman boleh di-scroll.
- Control panel punya `overflow-y: auto` sendiri untuk layar pendek.

## Pemakaian CO per site

1. Pilih tab **Jakarta** atau **Jogja** di header workspace.
2. Unggah **CRM**, **SCH** (Schedule), dan **WCT** untuk site tersebut. Hanya ada
   satu input SCH; sheet dan master agent mengikuti tab site yang aktif.
3. Pilih tanggal, klik **1. Munculkan Data**, lalu **2. Bagi Checker** dan **3. Export Excel**.

Baris WCT bertipe **Interaction Ticket** yang kolom **Workflow (W)**-nya memuat OCR (mis.
`XLSatu_Case_OCR`) bukan CO, jadi tidak ikut ditarik ke hasil maupun didistribusikan. Workflow
bertanda NOCR (mis. `XLSatu_Case_NONOCR_OWS`) tetap diproses. Aturan ini sama dengan menu GAP CO
(logic bersama di `src/utils/workflow.js`).

Setiap site menyimpan file, schedule, hasil, statistik, dan riwayatnya sendiri. Berpindah tab
tidak menghapus atau mencampur hasil site lain.

| Site | Sheet SCH | Kolom Schedule | Master awal |
|---|---|---|---|
| Jakarta | `Absenteeism` | E | 97 Agent Utama + 31 Agent Support |
| Jogja | `Absenteism` | F | 201 Agent Utama (+ Support sesuai file) |

## Arsitektur

```
src/
├── App.jsx                  # shell: menu rail + control panel + workspace + dialog
├── pages/
│   ├── WorkspacePage.jsx    # workspace CO per site: header + tab + metric bar + table
│   └── GapCoPage.jsx        # workspace GAP CO: header + banner + metric bar + table
├── components/              # presentation only
│   ├── AppMenu.jsx          # menu rail (Ownership / GAP CO) + logo admin
│   ├── SiteTabs.jsx         # tab site Jakarta / Jogja (dipakai header, admin, riwayat)
│   ├── AdminDialog.jsx      # login + master agent per site (import, tambah, edit, hapus)
│   ├── HistoryDialog.jsx    # riwayat penarikan CO + rekap agent per site
│   ├── LeftPanel.jsx        # control panel CO (GAP, SCH, WCT, tanggal, tombol)
│   ├── GapCoPanel.jsx       # control panel GAP CO (field 1-3 + tombol)
│   ├── FileField.jsx        # field upload + status + nama file
│   ├── DateFilter.jsx       # filter tanggal vertikal
│   ├── MetricBar.jsx        # metric bar horizontal compact
│   ├── DataTable.jsx        # tabel hasil CO
│   ├── GapCoTable.jsx       # tabel hasil GAP CO (kolom dinamis + Title WCT)
│   ├── StatusBadge.jsx      # termasuk badge Done CO / Belum CO / CO Tidak Sesuai
│   ├── Header.jsx           # header workspace CO + tab site + status site aktif
│   ├── EmptyState.jsx · LoadingState.jsx
│   ├── HelpDialog.jsx       # bantuan CO (termasuk alur per site)
│   ├── GapCoHelpDialog.jsx  # bantuan GAP CO
│   ├── ToastNotification.jsx
│   └── CountUp.jsx
├── config/
│   ├── admin.js             # kredensial gerbang admin (gerbang UI, bukan keamanan)
│   └── app.js               # nama pemilik, tahun, dan versi aplikasi
├── workers/
│   └── checker.worker.js    # parse + gabung log per site di luar main thread
├── hooks/
│   ├── useToasts.js         # tumpukan notifikasi bersama
│   ├── useAgentStore.js     # binding React master agent per site
│   ├── useHistoryStore.js   # binding React riwayat per site
│   ├── useCheckerApp.js     # orkestrasi CO per site (tanpa algoritma)
│   └── useGapCoApp.js       # orkestrasi GAP CO (tanpa algoritma)
├── utils/                   # LOCKED business logic
│   ├── sites.js             # konstanta site (JAKARTA / JOGJA)
│   ├── text.js · dates.js · columns.js · agents.js
│   ├── agentStore.js        # master per site + override tambah/hapus/edit/import
│   ├── agentImport.js       # parsing + validasi + preview Excel master agent
│   ├── historyStore.js      # riwayat penarikan CO per site (Supabase + cache)
│   ├── cloud.js             # klien Supabase + baca/tulis tabel app_state
│   ├── cloudSync.js         # tarik data cloud sekali saat aplikasi dibuka
│   ├── schedule.js          # parsing Absenteeism/Absenteism, eligibility 05-14
│   ├── processing.js        # computeMergedData + distribusi per site
│   ├── readWorkbooks.js     # reader Log Biasa + WCT (mode dense)
│   ├── checkerWorker.js     # klien Web Worker (postMessage -> Promise)
│   ├── exportExcel.js       # export Final_Checker_Distribution_Report.xlsx
│   ├── gapco.js             # validasi GAP CO (port GAPCO_v2.html) + export
│   └── xlsxFreeze.js        # util freeze header, dipakai kedua export
└── data/
    ├── siteAgents.js        # master agent per site (hasil generate)
    └── agents.js            # 234 Agent Utama + 27 Support legacy (LOCKED, verbatim)
```

`src/data/siteAgents.js` di-generate dari dua workbook master agent:

```bash
node scripts/extract-site-agents.mjs [file-jakarta.xlsx] [file-jogja.xlsx]
```

Migrasi mempertahankan **seluruh** 234 Agent Utama + 27 Support legacy: 211 di antaranya
sudah tercantum di file site, 50 sisanya tanpa site di file tetap disimpan di site Jakarta.
Agent legacy yang tercantum di file Jogja dipindahkan ke master Jogja sehingga tidak lagi
ikut distribusi Jakarta.

`src/data/agents.js` tetap utuh sebagai daftar sumber migrasi dan diverifikasi parity
(`node scripts/extract-agents.mjs`).

---

## Aturan yang dikunci

| Area | Aturan |
|---|---|
| Pemisahan site | Tab Jakarta memakai master, SCH, GAP/WCT, hasil, dan riwayat Jakarta saja. Agent Jakarta tidak menerima distribusi Jogja dan sebaliknya |
| Agent Utama | Penerima distribusi. Master per site: Jakarta 97 + Jogja 201 (dari file site) |
| Agent Support | Case atas nama Support tetap masuk proses dan didistribusikan ke Agent Utama pada site yang sama; Support tidak menjadi checker |
| WCT | Sheet `Log.`; Creator harus match Agent Utama/Support site itu; Creator di luar itu dibuang; **Creator yang ditampilkan tetap nilai asli** |
| SCH | Satu file per proses. Jakarta: sheet `Absenteeism`, kolom E. Jogja: sheet `Absenteism`, kolom F. Hanya Agent Utama site itu yang dipetakan |
| Filter tanggal | Tanggal Utama wajib, Tanggal Kedua opsional |
| Eligibility | Schedule mulai jam 05:00 s/d sebelum 15:00 |
| Checker | Creator duty 05-14 → ownership. Schedule 15+/X/OFF/Support → pool redistribusi site itu, dibagi rata round-robin. Tanpa balancing tambahan |
| Export | `No, KATEGORI DATA, CASE_ID, CREATE_DATE, CREATOR, SCHEDULE, LOG IN ID, MSISDN, ID 1, CHECKER` — tanpa kolom site/CHECKER TYPE; CASE_ID sebagai text; nama file tetap `Final_Checker_Distribution_Report.xlsx` |
| Agent list | Daftar dasar di `src/data/siteAgents.js` tidak pernah ditulis ulang. Admin menambah/menghapus/mengedit lewat lapisan override per site |
| Riwayat | Disimpan per site (`coHistory:<SITE>` di Supabase, cache `od.coHistory.v1`), maksimal 20 run per site; memuat jumlah case, file sumber, dan rekap per agent |

---

## Admin: master agent per site

Klik **logo di pojok bawah menu rail** untuk membuka login admin, lalu masuk dengan
kredensial di `src/config/admin.js`. Setelah masuk:

- Pilih **site** (Jakarta / Jogja) — master tiap site terpisah.
- Tab **Agent Utama** / **Agent Support** dengan jumlah agent per kategori.
- **Import Excel** (format `No | Agent | Chanel | Status`): file divalidasi, preview
  ditampilkan, baris duplikat/invalid ditandai, lalu pilih **Tambahkan ke master**
  (data lama tetap) atau **Ganti seluruh master site ini**.
- **Tambah agent manual** (nama, chanel opsional, kategori).
- **Edit** nama/chanel dan **ubah kategori** Agent Utama ↔ Agent Support.
- **Hapus** agent (konfirmasi dua langkah, bisa dipulihkan).
- **Cari** nama/chanel/LDAP dan lihat jumlah agent per kategori.
- **Kembalikan master site** untuk membatalkan semua perubahan site tersebut.

Cara kerjanya:

- Daftar dasar per site ada di `src/data/siteAgents.js`; perubahan disimpan sebagai override
  di tabel `app_state` Supabase (`agentOverrides:<SITE>`), terpisah per site;
  `localStorage` (`od.agentOverrides.v2`) hanya cache.
- Override lama `od.agentOverrides.v1` (sebelum pemisahan site) dibaca sebagai master Jakarta
  lalu dimigrasikan ke kunci v2; kunci lama tidak dihapus.
- Tanpa override, daftar efektif **identik** dengan daftar dasar (diuji di
  `tests/agentStore.test.mjs`).
- Setelah mengubah daftar, klik **“1. Munculkan Data”** lagi agar data diproses ulang
  dengan daftar yang baru.
- Perubahan master tidak mengubah riwayat distribusi yang sudah tersimpan; riwayat menyimpan
  nama agent apa adanya.

> **Catatan keamanan:** aplikasi ini murni front-end, jadi login admin hanyalah **gerbang UI**,
> bukan proteksi data. Kredensial ada di dalam bundle JavaScript, dan anon key yang dipakai
> aplikasi mengizinkan tulis ke tabel `app_state`. Bila butuh proteksi nyata, gunakan Supabase
> Auth dan ubah policy RLS menjadi berbasis user (bukan `anon`).

---

## Riwayat penarikan CO

Tombol **Riwayat** di control panel membuka riwayat per site:

- daftar run (waktu, jumlah case, jumlah redistribusi) — Jakarta dan Jogja dipisah,
- rekap case per agent (total, ownership, redistribusi),
- file CRM/SCH/WCT yang dipakai pada run tersebut,
- hapus riwayat site.

Run tercatat otomatis setiap kali **2. Bagi Checker** dijalankan. Yang disimpan hanya
ringkasan (bukan seluruh baris hasil) agar data tetap ringan. Disimpan di Supabase
(`coHistory:<SITE>`) dengan cache `localStorage` (`od.coHistory.v1`).

---

## Menu GAP CO

Menu kedua untuk memvalidasi hasil export CO. Alurnya: export dari menu
**Ownership/Penarikan CO** (`Final_Checker_Distribution_Report.xlsx`) dipakai sebagai **File GAP
Export**, lalu dicocokkan dengan file **SC** dan **WCT**.

Aturan validasi:

| Area | Aturan |
|---|---|
| BIASA | Case ID diawali `C`; dicocokkan dengan `Title` file SC (`/C\d+/i`); `Direction` harus memuat **Outbound** (atau **Attempt**) agar Done CO. Case ID ditemukan tetapi Direction tanpa kata itu - bukan hanya typo - terbaca **Belum CO** |
| WCT - Case ID | `CASE_ID` dicocokkan dengan `Title` file WCT (`/\d{16}/`); semua baris WCT dengan Case ID itu ikut diperiksa |
| WCT - ID 1 | `ID 1` (kolom J file export) dibandingkan dengan `Case Service Type` (kolom D WCT). Pemisah `->` di file WCT dan spasi di file export dinormalisasi dulu, jadi keduanya dianggap sama |
| WCT - Case Type | `Case Type` WCT harus **Interaction Ticket** |
| WCT - Title | `Title` (kolom F) WCT harus memuat **Outbound** atau **Attempt**. Selain itu (termasuk typo `Outboun`/`Attemp`) dianggap gagal |
| Hasil | Semua validasi lolos → `Done CO`; Case ID ditemukan tetapi ID 1 berbeda / Case Type salah / Title typo → `CO Tidak Sesuai` dengan `Result GAP CO` `Inbound`; Case ID tidak ditemukan → `Belum CO` |
| REASON ID | Bila file masih punya kolom REASON ID (format lama), perbandingan reason tetap dijalankan untuk baris BIASA |
| Title WCT | Ditulis tepat di sebelah `CASE_ID`, berisi Title baris WCT yang cocok |
| Output | Data GAP apa adanya + **Title WCT**, **Status**, **Keterangan**, lalu **Result GAP CO** di kolom terakhir; unduhan `Hasil_Proses_GAP_CO.xlsx` |
| Warna Result GAP CO | Selalu berlatar **kuning**; teks **hijau** untuk Done CO, **oranye** untuk Inbound, **merah** untuk Belum CO |
| `__EMPTY` | Kolom tanpa header yang dinamai SheetJS `__EMPTY`/`__EMPTY_1`/... dibuang |

Helper (`normalizeHeader`, `getValue`, `clean`, index SC/WCT) diuji parity terhadap
fungsi yang sama di `GAPCO_v2.html`, sedangkan aturan validasi diuji langsung di
`tests/gapco.test.mjs`. Menu **Ownership** tetap membuang Interaction Ticket ber-Workflow
OCR; GAP CO tidak lagi membuang baris tersebut dan memvalidasinya seperti baris WCT lain.

## Berkas besar (WCT 39-50 MB)

File WCT bisa puluhan MB. Dua hal yang dikerjakan supaya aplikasi tidak beku:

1. **Parsing mode `dense`.** SheetJS memakai array internal, bukan objek per sel.
   Terukur pada file 65 MB / 100 ribu baris: `XLSX.read` turun dari **16,8 s ke 5,7 s**
   (±3x). Isi barisnya tetap identik - dikunci oleh `npm run check:dense` dan test
   "mode dense menghasilkan baris identik" di `tests/pipeline.test.mjs`.
2. **Pindah ke Web Worker.** Parsing dan penggabungan dijalankan di
   `src/workers/checker.worker.js`, jadi main thread tidak diblokir. Baris mentah
   tetap tinggal di worker (dipisah per site); yang dikirim balik ke UI hanya hasil akhir
   yang sudah difilter. Worker memakai fungsi yang sama dari `src/utils/*`.

Hasil uji di Chrome asli dengan file 65 MB (100 ribu baris):

| Ukuran | Tahap | Hasil |
|---|---|---|
| Parse WCT | 9,8 s | main thread **tetap responsif** - jeda terpanjang hanya 66 ms |
| Munculkan Data | 9,1 s | 3.572 case WCT - sama persis dengan hitungan fixture |

Catatan: karena worker tidak punya akses `localStorage`, seluruh override agent per site
dikirim dari main thread setiap kali pemrosesan dijalankan.

## Excel export

Isi dan urutan kolom tidak berubah (kolom site tidak ditambahkan ke file export).
Formatting yang ditambahkan atas permintaan pemilik aplikasi:

- header berlatar **navy** dengan teks putih bold (rata tengah, wrap)
- **semua sel rata tengah** (horizontal + vertical)
- border tipis di setiap sel
- baris header **dibekukan** (freeze) + **AutoFilter**

Catatan teknis: SheetJS community **tidak bisa** menulis style maupun freeze pane (sudah diuji:
`A1.s` hilang dan `<pane>` tidak ditulis). Karena itu penulisan memakai **`xlsx-js-style`**
(fork SheetJS yang menambahkan dukungan style) dan freeze pane disuntikkan ke XML lewat
**`fflate`**. Parsing tetap memakai kode SheetJS yang sama.

`buildExportFile(rows)` mengembalikan isi .xlsx (bisa diuji di Node), sedangkan
`exportExcelCombined(rows)` memicu unduhan di browser.

Export GAP CO (`buildGapExportFile` / `exportGapExcel`) memakai formatting yang sama.
Freeze pane disuntikkan oleh util bersama `src/utils/xlsxFreeze.js`.

### Perubahan yang disetujui pemilik aplikasi

Kartu **"Agent WCT Eligible"** pada versi lama menampilkan `cWCTGlobal` (identik dengan
"Total Case WCT"). Kini menampilkan **jumlah Eligible Checker** per site (agent dengan
schedule 05-14).

---

## Catatan

- Semua dependency di-bundle lokal (SheetJS, fflate, Inter) sehingga aplikasi jalan offline.
- Bundle JS ~1.3 MB (453 kB gzip) karena `xlsx-js-style` menggantikan `xlsx`.
- Validasi dan isi pesan notifikasi identik dengan versi lama, ditambah nama site pada toast.
- Tidak ada pagination karena versi lama juga tidak memilikinya.
- Kartu **“Master Agent”** di header mengikuti daftar efektif **site aktif**, jadi angkanya
  berubah setelah admin menambah/menghapus agent atau berganti tab.
- Data hasil penarikan di memori terpisah per site; riwayat + master agent tersimpan di
  `localStorage` browser yang dipakai.
- Copyright pemilik dan versi aplikasi tampil di bawah tombol **Bantuan** pada kedua
  control panel, diambil dari `src/config/app.js` (saat ini “© 2026 Wira Yudha · Versi 3.1”).
  Untuk menaikkan versi, cukup ubah `APP_VERSION` di file itu.
- Master agent Jakarta adalah gabungan file Jakarta + agent legacy yang tidak tercantum di
  file site mana pun. Untuk memakai daftar file Jakarta secara persis, gunakan Admin →
  Import Excel → **Ganti seluruh master site ini**.
