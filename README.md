<p align="center">
  <a href="https://fortesiatechinnovation.web.id">
    <img src="./.github/assets/hero-banner.svg" alt="Fortesia Tech Innovation — Software House &amp; Digital Product Studio" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://fortesiatechinnovation.web.id">Website Resmi</a>
  &nbsp;&middot;&nbsp;
  <a href="https://wa.me/6285129792711">Konsultasi WhatsApp</a>
  &nbsp;&middot;&nbsp;
  <a href="mailto:fortesiatechinnovation@gmail.com">Email Studio</a>
</p>

Codebase situs resmi [**Fortesia Tech Innovation**](https://fortesiatechinnovation.web.id) — *software house* dan studio produk digital untuk pengembangan website bisnis, landing page konversi tinggi, aplikasi web custom, serta sistem otomasi di Jabodetabek dan seluruh Indonesia.

---

## Ringkasan Arsitektur

Seluruh halaman dirancang sebagai aplikasi tunggal **Next.js 15 App Router** dengan fokus pada kejelasan visual, performa render di perangkat desktop maupun mobile, serta jalur konsultasi langsung ke WhatsApp.

| Lapisan | Teknologi &amp; Pendekatan | Referensi |
| :--- | :--- | :--- |
| **Core Framework** | Next.js 15 (App Router), React 19, TypeScript `strict` | [`app/layout.tsx`](./app/layout.tsx) |
| **Desain &amp; Tema** | Tailwind CSS v4, variabel CSS light/dark tanpa flash (`@custom-variant dark`) | [`app/globals.css`](./app/globals.css) |
| **Tipografi Lokal** | Self-hosted variable WOFF2 (`Inter` &amp; `Playfair Display`) tanpa request eksternal | [`app/fonts/`](./app/fonts/) |
| **Kanvas 3D WebGL** | Partikel Three.js *TorusKnot* adaptif dengan fallback frame statis untuk Software WebGL | [`ThreeHeroCanvas.tsx`](./components/ui/ThreeHeroCanvas.tsx) |
| **Asisten ForteAI** | Maskot WebP interaktif + panel konsultasi bertingkat dengan fallback lokal | [`ForteAIAssistant.tsx`](./components/ui/ForteAIAssistant.tsx) |
| **SEO &amp; Lokasi** | Schema.org JSON-LD (`Organization`, `ProfessionalService`, `FAQPage`) + sinkronisasi lokasi terpusat | [`JsonLd.tsx`](./components/seo/JsonLd.tsx) |

---

## Fitur Utama &amp; Rekayasa Performa

- **Rendering Three.js Terkontrol (`ThreeHeroCanvas`)** — Membatasi frame rate dan menonaktifkan fisika pada layar kecil, menjeda loop animasi saat komponen berada di luar viewport atau tab tidak aktif, serta otomatis beralih ke satu frame statis pada renderer software (`SwiftShader`, `llvmpipe`, dll.).
- **Aset Teknologi &amp; Media Self-Hosted** — Ikon teknologi disimpan lokal sebagai SVG di [`public/icons/tech/`](./public/icons/tech/) dengan header `Cache-Control: immutable` selama 1 tahun pada [`next.config.ts`](./next.config.ts), sehingga runtime tidak bergantung pada CDN pihak ketiga.
- **Maskot Interaktif Ringan** — Sprite maskot menggunakan format WebP `2x` Retina dan menunda pemuatan pose penerbangan tambahan hingga selesai fase render kritis awal.
- **Peta Lokasi Tanpa Gangguan Render Awal** — Embed Google Maps di [`CTABanner.tsx`](./components/sections/CTABanner.tsx) dimuat *lazy* melalui `IntersectionObserver` lengkap dengan skema lokasi terpusat di [`lib/location.ts`](./lib/location.ts).
- **Deteksi Lingkungan Audit Terpisah (`lib/audit.ts`)** — Memastikan animasi splash pembuka dan efek berat tidak menahan pengukuran metrik awal pada alat audit otomatis, tanpa mengurangi pengalaman pengunjung asli.

---

## Pipeline Asisten ForteAI

<p align="center">
  <img src="./.github/assets/forteai-pipeline.svg" alt="Arsitektur Bertingkat Asisten ForteAI" width="100%" />
</p>

1. **Quick Action** — Pertanyaan umum dijawab seketika di sisi klien tanpa memanggil API eksternal.
2. **Local Knowledge &amp; Fallback** — Permintaan standar seputar layanan, alur kerja, atau lokasi diselesaikan secara deterministik dan bertindak sebagai cadangan otomatis bila layanan AI tidak tersedia.
3. **Serverless AI Proxy** — Route [`/api/assistant`](./app/api/assistant/route.ts) meneruskan pertanyaan terbuka secara aman di sisi server dengan validasi origin dan pembatasan laju (*rate limiting*) per alamat IP.

---

## Struktur Halaman &amp; Direktori

Alur halaman utama disusun berurutan melalui [`app/page.tsx`](./app/page.tsx):

`Hero` &rarr; `TechMarquee` &rarr; `ServicesGrid` &rarr; `CapabilityShowcase` &rarr; `WhyUs` &rarr; `Workflow` &rarr; `Testimonials` &rarr; `FAQ` &rarr; `CTABanner`

<details>
<summary>Lihat pohon direktori lengkap</summary>

```text
app/
├── api/assistant/route.ts   # Serverless proxy asisten AI + rate limiter
├── fonts/                   # Variable WOFF2 lokal (Inter & Playfair Display)
├── globals.css              # Token tema light/dark & animasi UI
├── layout.tsx               # Shell global, metadata SEO, inisialisasi tema
├── not-found.tsx            # Halaman 404 kustom
└── page.tsx                 # Susunan 9 section utama
components/
├── sections/                # Header, Hero, TechMarquee, ServicesGrid, CapabilityShowcase,
│                            # WhyUs, Workflow, Testimonials, FAQ, CTABanner, Footer
├── seo/JsonLd.tsx           # Structured data JSON-LD
└── ui/                      # Container, Logo, LoadingScreen, ThemeToggle, ThreeHeroCanvas,
                             # ScrollReveal, ForteAIAssistant, ForteAIChatPanel, FloatingWhatsApp
lib/
├── audit.ts                 # Deteksi automated audit runner
├── forteai-knowledge.ts     # Basis pengetahuan layanan & logika fallback lokal
└── location.ts              # Sumber tunggal metadata lokasi studio & area layanan
public/
├── icons/tech/              # Ikon teknologi SVG self-hosted
├── images/                  # Aset sprite WebP & PNG maskot ForteAI
├── favicon.svg              # Ikon aplikasi
├── logo.svg                 # Lockup brand
├── og.svg                   # Gambar Open Graph dasar
├── robots.txt               # Kebijakan crawling
└── sitemap.xml              # Peta situs statis
scripts/
└── fetch-tech-icons.mjs     # Skrip sinkronisasi ulang ikon SVG ke public/icons/tech/
```

</details>

---

## Pengembangan Lokal

Pastikan **Node.js 20+** terpasang, lalu jalankan perintah berikut dari root repositori:

```bash
npm install
npm run dev          # Membuka server pengembangan di http://localhost:3000
```

| Perintah | Fungsi |
| :--- | :--- |
| `npm run dev` | Menjalankan Next.js development server lokal |
| `npx tsc --noEmit` | Memeriksa tipe TypeScript secara ketat (`strict`) |
| `npm run build` | Membangun output produksi Next.js (`.next`) |
| `node scripts/fetch-tech-icons.mjs` | Memperbarui koleksi ikon SVG lokal di `public/icons/tech/` |

---

## Konfigurasi Environment Variables

Untuk menguji integrasi Gemini API pada route `/api/assistant` secara lokal, salin [`.env.example`](./.env.example) menjadi `.env.local` dan isi kredensial Anda hanya di file lokal tersebut (**jangan pernah commit `.env` atau `.env.local` ke repositori**):

| Variabel | Wajib | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Tidak | `—` | Kunci API Google AI Studio untuk respons AI terbuka di `/api/assistant` |
| `GEMINI_MODEL` | Tidak | `gemini-3.5-flash-lite` | Mengganti nama model Gemini secara opsional |
| `GITHUB_PAGES` | Tidak | `—` | Set ke `"true"` hanya ketika mengekspor situs statis ke `./out` |

> Tanpa `GEMINI_API_KEY`, situs dan panel chat ForteAI tetap berjalan normal menggunakan basis pengetahuan dan fallback lokal.

---

## Deployment

### Vercel (Direkomendasikan)

1. Arahkan **Production Branch** proyek di dashboard Vercel ke branch utama repositori.
2. Tambahkan `GEMINI_API_KEY` (dan opsional `GEMINI_MODEL`) melalui **Settings &rarr; Environment Variables** di Vercel.
3. Push ke branch utama untuk memicu `npm run build` otomatis beserta dukungan server route `/api/assistant` dan header cache aset statis.

### Static Export (GitHub Pages)

Build standar (`npm run build`) menghasilkan output server Next.js di `.next`. Untuk menghasilkan export statis di `./out` secara lokal pada PowerShell:

```powershell
$env:GITHUB_PAGES="true"; npm run build
```

Repositori ini menyertakan workflow manual (`workflow_dispatch`) pada [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml). Pada mode export statis murni, route server `/api/assistant` tidak aktif sehingga ForteAI otomatis melayani pengguna lewat fallback lokal.
