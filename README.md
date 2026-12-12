# NextHand — Pre-Loved Marketplace & 3D Market World (Malaysia)

NextHand is a secondhand product trading platform built with **Next.js (App Router)**, **Payload CMS**, **Tailwind CSS v4**, and an interactive **Three.js 3D Market World** featuring custom **Blender 5.2** Desa Kita-style avatars, stalls, landmarks, and 37 sculpted 3D product models.

---

## 1. Live Application (Recommended — Zero Setup)

The complete full-stack web app, cloud database (29 live Malaysia listings), AI condition/pricing inspector, and interactive 3D Market World are deployed and ready to launch directly in any modern browser:

- **Main Marketplace App:** https://nexthand0312.figma.site/
- **3D Market World:** https://nexthand0312.figma.site/immersive-market

### Demo Account Credentials
- **Email:** `maya@nexthand.demo`
- **Password:** `NextHand2026!`

*(You can also sign up for a new account, browse listings in **For you** or **Marketplace**, make offers, message sellers, test checkout/handover, or click **Market World** in the top navigation bar.)*

### Quick 3D Market World Controls
- **Move:** `WASD` / Arrow keys on desktop, or the on-screen **WALK** joystick on touchscreens
- **Camera Look:** Click empty street space or press `L` to toggle mouse-look (`ESC` releases cursor)
- **Camera Perspective:** Press `V` (or top HUD button) to toggle **3rd Person / 1st Person**
- **Browse Stalls & 360° 3D Viewer:** Click any market booth (or press `E` nearby), then click any product to open its interactive **360° 3D Studio Viewer** alongside real product photos
- **AI Condition & Pricing Inspector:** Click **`+ Sell`** to upload a product photo and test automated condition inspection and suggested Malaysia pricing
- **Environment Toggles:** Live Malaysia time-of-day sky & streetlamps, festive toggle, audio BGM visualizer, and interactive street minimap

---

## 2. Quick Local Preview — 3D Market World Only (Works Offline)

The entire **3D Market World** (`public/nexthand-market-world.html`, all `.glb` 3D models, brand logos, background music, and built-in Malaysia fallback booths) runs locally without Node.js or any database setup.

### Prerequisites
- Python 3 (built-in HTTP server) **or** Node.js (`npx serve`)

### Launch Steps
1. Open a terminal in the `public/` folder of this repository (or inside `nexthand/public/` if extracted from `nexthand-complete.zip`):
   ```bash
   cd public
   python -m http.server 8000
   ```
   *(Or using Node.js: `npx serve public -l 8000`)*
2. Open in your browser:
   ```text
   http://localhost:8000/nexthand-market-world.html
   ```

> **Note:** When run standalone as static files without the Next.js backend, the 3D Market World automatically loads its built-in Malaysia sample booths, avatars, logos, and all 3D `.glb` models offline.

---

## 3. Running the Full Next.js + Payload CMS App Locally

### Important Architecture Note (Figma Make Cloud Backend)
This codebase was developed and deployed using **Figma Make's managed Payload CMS template** (`@payloadcms/figma`). In production (`https://nexthand0312.figma.site`), the database, authentication, and uploaded listing media are provisioned automatically by **Figma Cloud** via platform-injected environment variables (`FIGMA_CONTENT_API_*`).

Because those Figma Cloud credentials are only available inside Figma Make's runtime, cloning this repo and running `pnpm dev` directly on a local machine will fail to connect to the cloud database unless you use one of the two methods below.

### Method A — Launch Inside Figma Make (Exact Cloud Environment)
1. Open or import this GitHub repository (`wongjames2618-fyp/nexthand-marketplace`) in **Figma Make**.
2. Figma Make automatically executes `.figma/make/install` and `.figma/make/dev`, provisions the Payload Cloud backend, and serves the app with hot reload.

### Method B — Convert for Standalone Local Execution (`localhost:3000`)
If you prefer to run the entire Next.js + Payload CMS stack completely offline on a local machine without Figma Cloud:

**Prerequisites:**
- **Node.js** `>= 24.22.1` (see `.mise.toml`)
- **pnpm** `10.x` (`corepack enable` or `npm install -g pnpm`)

**Steps:**
1. Install dependencies plus a local SQLite adapter & lexical editor:
   ```bash
   pnpm install
   pnpm add @payloadcms/db-sqlite @payloadcms/richtext-lexical
   ```
2. Update `src/payload.config.ts`:
   - Replace `buildFigmaConfig(...)` from `@payloadcms/figma` with Payload's standard `buildConfig(...)` from `payload`.
   - Configure a local SQLite database (`sqliteAdapter({ client: { url: 'file:./nexthand.db' } })`), `editor: lexicalEditor()`, and `secret: process.env.PAYLOAD_SECRET || 'local-dev-secret'`.
   - Set `upload: { staticDir: 'media', mimeTypes: ['image/*'] }` in `src/collections/Media.ts`.
3. Update `next.config.ts` and regenerate the Payload admin import map:
   - Replace the custom Figma image loader (`loader: 'custom', loaderFile: './figma-image-loader.ts'`) with `images: { unoptimized: true }`.
   - Run `pnpm generate:importmap` to regenerate `src/app/(payload)/admin/importMap.js` without `@payloadcms/figma` components.
4. *(Optional)* Create a `.env.local` file for live AI photo analysis (if omitted, `/api/ai/analyze-listing` automatically falls back to built-in local vision heuristics):
   ```env
   PAYLOAD_SECRET=replace-with-local-secret
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   GEMINI_API_KEY=your-optional-gemini-api-key
   ```
5. Start the development server:
   ```bash
   pnpm run dev
   ```
   Then open `http://localhost:3000` (Marketplace) and `http://localhost:3000/immersive-market` (3D Market World).

---

## 4. Repository Structure

```text
.
├── src/
│   ├── app/
│   │   ├── (frontend)/
│   │   │   ├── page.tsx                        # Main Marketplace server entry
│   │   │   ├── MarketplaceApp.tsx              # Interactive feed, search, offers, chat, checkout
│   │   │   ├── actions.ts                      # Next.js Server Actions (auth, listings, offers, orders)
│   │   │   ├── layout.tsx                      # Root layout, favicon & OpenGraph metadata
│   │   │   ├── immersive-market/page.tsx       # 3D Market World host page
│   │   │   └── api/
│   │   │       ├── marketplace-3d/route.ts     # Live listings -> 3D booth & sculpted model mapper
│   │   │       ├── market-world/listings/      # Publish new 3D booth listings
│   │   │       └── ai/analyze-listing/route.ts # Multimodal AI condition & price estimator + local fallback
│   │   └── (payload)/                          # Payload CMS Admin UI, REST & GraphQL endpoints
│   ├── collections/                            # Payload schemas (Users, Marketplace, Media, Admins, etc.)
│   ├── lib/                                    # Auth & Payload helper utilities
│   └── payload.config.ts                       # Payload CMS configuration
├── public/
│   ├── nexthand-market-world.html              # Three.js interactive 3D Market World & 360° Product Studio
│   ├── nexthand-logo.png                       # Official transparent NextHand brand logo
│   ├── nexthand-logo-badge.png                 # Official rounded badge & favicon
│   ├── nexthand-market-world-bgm.mp3           # Spatial ambient market background track
│   └── models/                                 # Blender 5.2 Desa Kita-style .glb assets (37 products, avatars, booths, landmarks)
├── blender/                                    # (Included in archive) Procedural Blender 5.2 Python build scripts
├── .figma/make/                                # Figma Make install/dev/deploy lifecycle scripts
├── next.config.ts
└── package.json
```
