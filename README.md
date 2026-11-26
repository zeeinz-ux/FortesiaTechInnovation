<p align="center">
  <a href="https://fortesiatechinnovation.web.id">
    <img src="./.github/assets/hero-banner.svg" alt="Fortesia Tech Innovation | Software House &amp; Digital Product Studio" width="100%" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js_15-09090B?style=flat-square&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React_19-09090B?style=flat-square&amp;logo=react&amp;logoColor=38BDF8" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-09090B?style=flat-square&amp;logo=typescript&amp;logoColor=6366F1" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-09090B?style=flat-square&amp;logo=tailwindcss&amp;logoColor=38BDF8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Three.js-09090B?style=flat-square&amp;logo=threedotjs&amp;logoColor=white" alt="Three.js" />
</p>

<p align="center">
  <a href="https://fortesiatechinnovation.web.id">Website Resmi</a>
  &nbsp;&middot;&nbsp;
  <a href="https://wa.me/6285129792711">Konsultasi WhatsApp</a>
  &nbsp;&middot;&nbsp;
  <a href="mailto:fortesiatechinnovation@gmail.com">Email Studio</a>
</p>

Repositori resmi situs web [**Fortesia Tech Innovation**](https://fortesiatechinnovation.web.id), *software house* dan studio produk digital untuk pengembangan website perusahaan, landing page konversi tinggi, aplikasi web custom, serta sistem otomasi bisnis di Jabodetabek dan seluruh Indonesia.

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

## Rekayasa Antarmuka &amp; Performa

<p align="center">
  <img src="./.github/assets/showcase-bento.svg" alt="Empat Pilar Rekayasa UI dan Performa Fortesia" width="100%" />
</p>

| Lapisan | Teknologi &amp; Pendekatan | Sumber |
| :--- | :--- | :--- |
| **Core Framework** | Next.js 15 (App Router), React 19, TypeScript `strict` | [`app/layout.tsx`](./app/layout.tsx) |
| **Tema &amp; Styling** | Tailwind CSS v4, token light/dark tanpa flash (`@custom-variant dark`) | [`app/globals.css`](./app/globals.css) |
| **Tipografi Lokal** | Self-hosted variable WOFF2 (`Inter` &amp; `Playfair Display`) | [`app/fonts/`](./app/fonts/) |
| **Kanvas 3D WebGL** | Partikel Three.js *TorusKnot* adaptif dengan fallback frame statis | [`ThreeHeroCanvas.tsx`](./components/ui/ThreeHeroCanvas.tsx) |
| **SEO &amp; Lokasi** | Schema.org JSON-LD (`Organization`, `ProfessionalService`, `FAQPage`) | [`JsonLd.tsx`](./components/seo/JsonLd.tsx) |

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

## Maskot &amp; Pipeline Asisten ForteAI

Panel konsultasi interaktif **ForteAI** memadukan sprite WebP `2x` Retina ringan (~13 KiB per pose), kurva terbang Cubic Bezier adaptif, dan arsitektur resolusi tiga tingkat agar tetap responsif meski tanpa koneksi AI eksternal.

<p align="center">
  <img src="./.github/assets/forteai-pipeline.svg" alt="Arsitektur Bertingkat Asisten ForteAI" width="100%" />
</p>

<div align="center">

| Pose Interaktif (`greet`) | Pose Melayang (`forward`) | Pose Terbang (`fly`) |
| :---: | :---: | :---: |
| <img src="./public/images/forteai-mascot.webp" alt="ForteAI Pose Greet" width="76" /> | <img src="./public/images/forteai-mascot-forward.webp" alt="ForteAI Pose Forward" width="74" /> | <img src="./public/images/forteai-mascot-fly.webp" alt="ForteAI Pose Fly" width="84" /> |
| *Eye-tracking kursor &amp; idle bob* | *Transisi landing &amp; gerak vertikal* | *Terbang horizontal kiri/kanan simetris* |

</div>

1. **Quick Action:** Pertanyaan umum dijawab seketika di sisi klien tanpa memanggil API eksternal.
2. **Local Knowledge &amp; Fallback:** Pertanyaan seputar layanan, alur kerja, atau kontak diselesaikan secara deterministik dan berfungsi sebagai cadangan otomatis bila kuota layanan AI habis.
3. **Serverless AI Proxy:** Route [`/api/assistant`](./app/api/assistant/route.ts) meneruskan pertanyaan terbuka di sisi server dengan validasi origin, pembatasan laju (*rate limiting*) per IP, serta proteksi kredensial API.

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

## Anatomi Halaman &amp; Struktur Direktori

Susunan halaman utama dirangkai melalui [`app/page.tsx`](./app/page.tsx) dengan kontrak navigasi section berikut:

| Urutan | Section | Fokus Konten |
| :---: | :--- | :--- |
| `01` | [`Hero.tsx`](./components/sections/Hero.tsx) | Hero utama + kanvas partikel 3D `ThreeHeroCanvas` |
| `02` | [`TechMarquee.tsx`](./components/sections/TechMarquee.tsx) | Deretan ikon SVG teknologi self-hosted |
| `03` | [`ServicesGrid.tsx`](./components/sections/ServicesGrid.tsx) | Katalog layanan web, aplikasi custom, dan otomasi |
| `04` | [`CapabilityShowcase.tsx`](./components/sections/CapabilityShowcase.tsx) | Kapabilitas teknis lintas platform &amp; arsitektur sistem |
| `05` | [`WhyUs.tsx`](./components/sections/WhyUs.tsx) &amp; [`Workflow.tsx`](./components/sections/Workflow.tsx) | Keunggulan kerja &amp; tahapan eksekusi proyek |
| `06` | [`Testimonials.tsx`](./components/sections/Testimonials.tsx) &amp; [`FAQ.tsx`](./components/sections/FAQ.tsx) | Bukti kolaborasi klien &amp; pertanyaan yang sering diajukan |
| `07` | [`CTABanner.tsx`](./components/sections/CTABanner.tsx) | Formulir konsultasi WhatsApp &amp; embed peta lokasi studio |

<details>
<summary>Buka pohon direktori repositori lengkap</summary>

```text
app/
├── api/assistant/route.ts   # Serverless proxy asisten AI + rate limiter
├── fonts/                   # Variable WOFF2 lokal (Inter & Playfair Display)
├── globals.css              # Token tema light/dark & animasi UI
├── layout.tsx               # Shell global, metadata SEO, inisialisasi tema
├── not-found.tsx            # Halaman 404 kustom
└── page.tsx                 # Susunan section halaman utama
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
├── icons/tech/              # Ikon teknologi SVG self-hosted (cache 1 tahun)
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

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

## Menjalankan di Lokal &amp; Environment

Pastikan **Node.js 20+** terpasang, lalu jalankan perintah pengembangan dari root proyek:

```bash
npm install
npm run dev          # http://localhost:3000
```

| Perintah | Kegunaan |
| :--- | :--- |
| `npm run dev` | Menjalankan development server lokal Next.js |
| `npx tsc --noEmit` | Memeriksa tipe TypeScript secara ketat (`strict`) |
| `npm run build` | Membangun output produksi Next.js (`.next`) |
| `node scripts/fetch-tech-icons.mjs` | Menyinkronkan ulang koleksi ikon SVG di `public/icons/tech/` |

Untuk menguji integrasi Gemini API secara lokal, salin [`.env.example`](./.env.example) menjadi `.env.local` dan isi nilainya hanya di komputer lokal (**jangan pernah commit `.env` atau `.env.local`**):

| Variabel | Wajib | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Tidak | `-` | Kunci API Google AI Studio untuk respons AI terbuka di `/api/assistant` |
| `GEMINI_MODEL` | Tidak | `gemini-3.5-flash-lite` | Override nama model Gemini secara opsional |
| `GITHUB_PAGES` | Tidak | `-` | Set ke `"true"` hanya untuk ekspor statis ke `./out` |

> Tanpa `GEMINI_API_KEY`, situs web dan panel ForteAI tetap aktif menggunakan fallback lokal.

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

## Deployment

<details open>
<summary>Vercel (Direkomendasikan untuk Produksi Penuh)</summary>

1. Arahkan **Production Branch** proyek di dashboard Vercel ke branch utama repositori (`master`).
2. Daftarkan `GEMINI_API_KEY` (dan opsional `GEMINI_MODEL`) pada **Settings &rarr; Environment Variables**.
3. Setiap push ke branch produksi otomatis menjalankan `npm run build` beserta dukungan serverless `/api/assistant` dan header cache aset statis.

</details>

<details>
<summary>Static Export / GitHub Pages</summary>

Build standar (`npm run build`) menghasilkan server build di `.next`. Untuk menghasilkan export statis di `./out` secara lokal di PowerShell:

```powershell
$env:GITHUB_PAGES="true"; npm run build
```

Repositori menyertakan workflow manual (`workflow_dispatch`) pada [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml). Pada mode static export murni, server route `/api/assistant` tidak aktif sehingga ForteAI otomatis melayani pengguna melalui basis pengetahuan lokal.

</details>

<p align="center">
  <img src="./.github/assets/divider-pulse.svg" alt="" width="100%" />
</p>

<p align="center">
  <strong>Fortesia Tech Innovation</strong> &nbsp;&middot;&nbsp;
  <a href="https://fortesiatechinnovation.web.id">fortesiatechinnovation.web.id</a> &nbsp;&middot;&nbsp;
  <a href="https://wa.me/6285129792711">WhatsApp</a> &nbsp;&middot;&nbsp;
  <a href="mailto:fortesiatechinnovation@gmail.com">Email</a>
</p>
