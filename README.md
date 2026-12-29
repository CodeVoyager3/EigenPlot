<div align="center">
  <img src="public/eigenplot-mark.svg" alt="EigenPlot Logo" width="68" height="68" />
  <h1>EigenPlot</h1>
  <p>
    <strong>High-performance mathematical graphing and AI-assisted symbolic analysis.</strong><br />
    Powered by a C++20 WebAssembly SIMD128 engine, a 3-tier AI expression translator, and a pure-light Swiss-editorial workspace built on Next.js 16.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.1-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16.1" />
    <img src="https://img.shields.io/badge/React-19-3b588c?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/C%2B%2B20-WebAssembly%20SIMD128-3b588c?style=flat-square&logo=webassembly&logoColor=white" alt="C++20 WASM SIMD128" />
    <img src="https://img.shields.io/badge/ONNX-Flan--T5--Small-dd6f86?style=flat-square" alt="ONNX Flan-T5-Small" />
    <img src="https://img.shields.io/badge/Prisma-7-0a0a0a?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 7" />
    <img src="https://img.shields.io/badge/Clerk-Auth-3b588c?style=flat-square&logo=clerk&logoColor=white" alt="Clerk Auth" />
  </p>

  <p>
    <a href="#architecture">Architecture</a> ·
    <a href="#features">Features</a> ·
    <a href="#supported-math-grammars">Math Grammars</a> ·
    <a href="#getting-started">Getting Started</a> ·
    <a href="#webassembly-engine">WASM Build</a> ·
    <a href="#self-hosted-ai-model">AI Service</a>
  </p>
</div>

---

## Overview

EigenPlot combines a deterministic, zero-copy **C++20 WebAssembly** rendering engine with **natural-language math synthesis** so students, educators, and researchers can plot explicit functions, implicit relations, polar curves, ODE slope fields, and RK45 phase portraits at 60–120 FPS.

The interface follows a unified **pure-light Swiss-editorial** design system anchored by a geometric `EigenMark` SVG monogram, an interactive **WebGL blossom hero** with real-time Snell's-law liquid glass refraction dropdowns, and a distraction-free graphing studio.

---

## Architecture

<p align="center">
  <img src="docs/architecture.svg" alt="EigenPlot System Architecture" width="100%" />
</p>

### How the Engine &amp; AI Pipeline Work

1. **Natural-Language → Equation Pipeline (`app/dashboard/ai-plot-action.ts`, `ml/`)**
   - **Tier 1 (Built-in translator, `lib/math-language.ts`)** — Runs in the browser in well under a millisecond with no network. It answers only when every number and meaningful word is understood, and otherwise passes the prompt on. `npm run test:language` scores it.
   - **Tier 2 (Hugging Face + Render ONNX Service)** — Loads dynamic **INT8-quantized Flan-T5-Small ONNX** weights (~80 MB) from **Hugging Face Hub** (`MODEL_REPO`) and serves `POST /translate` via FastAPI + pure `onnxruntime` on Render Free Tier (no PyTorch at inference time, fits cleanly inside 512 MB RAM).
   - **Tier 3 (Groq LLM)** — Asked as well when the self-hosted service has not answered within 0.9 s or is unset (`GROQ_API_KEY`). The first valid answer wins, results are checked before use, and repeats are cached in memory.
   - **Optional Prompt Cache (`ml/supabase/prompt_cache.sql`)** — Caches repeated natural-language prompts in Supabase.

2. **C++20 WebAssembly SIMD128 Engine (`engine/src/`)**
   - **`parser.cpp`** — Pratt / Shunting-Yard compiler that parses each expression **once on edit** into a flat stack bytecode tape, classifying `y = f(x)`, `F(x, y) = 0`, `r = f(theta)`, `dy/dx`, and `vec(P, Q)`.
   - **`vm.cpp`** — Evaluates 4 `float` coordinates per instruction (`-msimd128`), uses **Interval Arithmetic** to detect poles/asymptotes (`tan(x)`, `1/x`), and computes exact first derivatives with **Dual Numbers** + **Brent's method** roots, extrema, and intersections.
   - **`implicit_quadtree.cpp`** — Interval-arithmetic **Quadtree Marching Squares** that prunes empty macro-cells before refining zero-crossing edges with Newton-Raphson steps.
   - **`vector_field.cpp`** — Dormand–Prince **RK45** adaptive integrator for 1D ODE slope fields and 2D autonomous vector field streamlines.
   - **`wasm_api.cpp`** — Flat C ABI exposing reusable `g_vertex_buffer` and `g_feature_points` Float32 arenas with zero `embind` copy overhead.

3. **Canvas renderer and saving**
   - **`lib/graph-engine.ts`, `lib/graph-renderer.ts`, `components/graph/graph-canvas.tsx`** — One entry point for every graph on the site. Curves are sampled at full quality while moving; sampling gets coarser only if a frame misses its time budget. `mathjs` is downloaded only when WebAssembly is unavailable or a function needs it.
   - **`hooks/use-autosave.ts` → `PATCH /api/projects/[id]/state`** — Saves the difference between the screen and what the server last confirmed. It retries, flushes when the tab closes, and keeps unsent edits in the browser until they arrive. The route checks ownership on every write.
   - **PostgreSQL + Prisma 7** — `Project.data` holds the view and slider values; `Equation` rows hold the expressions.

---

## Features

| Area | Highlights |
| --- | --- |
| **Graphing Engine** | Explicit curves, implicit quadtree relations, polar curves, 1D ODE slope fields, 2D RK45 vector fields, 1:1 aspect ratio, real-time root/extremum/intersection dots with hover & pin tooltips. |
| **Studio** | Graph and expressions side by side on wide screens and together on phones; math keypad, sliders for free letters, undo/redo, messages that say what is wrong with an equation, pinned points, share links and PNG download. |
| **My graphs** | Thumbnails drawn by the real engine, search by name or equation, starter graphs, rename / duplicate / delete. |
| **Landing page** | WebGL blossom hero with a box that graphs what you type, and live examples drawn by the calculator's own engine. |
| **Accessibility** | The graph works from the keyboard: arrows pan, `+` / `-` zoom, `0` resets, `N` / `P` step through and read out points of interest, `Enter` pins one. No axe-core violations on any page from 320 px to desktop. `prefers-reduced-motion` is respected. |

---

## Supported Math Grammars

| Type | Example | Solver |
| --- | --- | --- |
| **Explicit** | `y = exp(-0.15*x) * sin(2.5*x)` | Adaptive subdivision + Interval pole clipper |
| **Implicit** | `(x^2 + y^2 - 4)^3 = 4 * x^2 * y^3` | Interval Quadtree Marching Squares + Newton-Raphson |
| **Polar** | `r = 5 * cos(5 * theta)` | Parametric θ-sampling |
| **1D ODE Slope Field** | `dy/dx = sin(x) - 0.4*y` | Normalized direction grid + RK45 streamlines |
| **2D Vector Field** | `vec(y, -sin(x) - 0.25*y)` | Dormand–Prince RK45 phase-portrait integration |

---

## Project Structure

```text
eigenplot/
├── app/
│   ├── page.tsx                        # Editorial landing page & WebGL hero
│   ├── layout.tsx                      # Root layout, ClerkProvider, pure-light theme lock
│   ├── calculator/page.tsx             # Standalone graphing studio
│   ├── login/[[...sign-in]]/page.tsx   # Clerk SignIn (with active-session redirect)
│   ├── signup/[[...sign-up]]/page.tsx  # Clerk SignUp (with active-session redirect)
│   ├── forgot-password/page.tsx        # Redirects to /login
│   ├── sso-callback/page.tsx           # OAuth callback handler
│   └── dashboard/
│       ├── page.tsx                    # Projects workspace (guarded DB query)
│       ├── actions.ts                  # Create, duplicate, rename, delete project actions
│       ├── ai-plot-action.ts           # Sentence → equation (built-in → ONNX → Groq)
│       └── [projectId]/page.tsx        # Project graphing workspace
├── components/
│   ├── hero-section.tsx                # WebGL blossom scene & liquid glass nav
│   ├── runcycle-hero.css               # Scoped hero + Swiss-editorial landing tokens
│   ├── logo.tsx                        # Geometric EigenMark SVG monogram & FlipText wordmark
│   ├── features.tsx                    # Feature list
│   ├── pricing.tsx                     # Plans
│   ├── footer.tsx                      # Blossom-backed high-contrast footer
│   ├── landing/                        # Hero prompt box & live engine examples
│   ├── dashboard/
│   │   ├── sidebar.tsx                 # Desktop navigation & mobile menu
│   │   └── projects-client.tsx         # My graphs: thumbnails, search, starters
│   ├── studio/                         # Studio layout, expression list, keypad, sliders, save status
│   └── graph/graph-canvas.tsx          # Zero-copy WASM + rAF canvas renderer
├── docs/
│   └── architecture.svg                # System architecture diagram
├── engine/
│   ├── build-wasm.sh                   # Emscripten SIMD128 build script
│   └── src/
│       ├── engine.hpp                  # Bytecode, Interval, Dual, Grad2D, ABI types
│       ├── parser.cpp                  # Pratt / Shunting-Yard expression compiler
│       ├── vm.cpp                      # Scalar, SIMD128, Dual, Interval & Brent solvers
│       ├── implicit_quadtree.cpp       # Interval Quadtree + Marching Squares
│       ├── vector_field.cpp            # RK45 ODE & vector-field streamline solver
│       └── wasm_api.cpp                # Flat C ABI exporting Float32 buffers
├── ml/
│   ├── render-service/                 # FastAPI + pure onnxruntime service (Render Free Tier)
│   ├── supabase/prompt_cache.sql       # Optional prompt translation cache schema
│   └── train/                          # Dataset generator & Flan-T5-Small fine-tuning scripts
├── hooks/use-graph.tsx                 # GraphProvider context + debounced DB saves
├── lib/
│   ├── db.ts                           # Prisma 7 + pg Pool singleton (verify-full SSL)
│   ├── feature-points.ts               # Root, extremum & intersection inspection helpers
│   ├── graph-share.ts                  # Compressed URL state codec
│   └── wasm-engine.ts                  # Zero-copy WASM loader & mathjs fallback bridge
├── prisma/schema.prisma                # Project & Equation models
├── public/
│   ├── eigenplot-mark.svg              # Black-on-white SVG favicon
│   └── hero/                           # Blossom artwork & Inter Display webfont
└── proxy.ts                            # Clerk middleware protecting /dashboard
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```env
# PostgreSQL (Prisma 7 + pg Pool)
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot?sslmode=verify-full"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot?sslmode=verify-full"

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."

# Optional: Tier 1 — Self-hosted quantized Flan-T5-Small ONNX service
EIGENPLOT_MODEL_URL="https://your-service.onrender.com"
EIGENPLOT_MODEL_API_KEY="optional-bearer-token"

# Optional: Tier 2 — Groq LLM API fallback
GROQ_API_KEY="gsk_..."
GROQ_MODEL="openai/gpt-oss-20b"
```

### 3. Generate Prisma Client & Push Schema

```bash
npx prisma generate
npx prisma db push
```

### Using Supabase

1. In the project's **SQL Editor**, run [`prisma/supabase-setup.sql`](prisma/supabase-setup.sql) once. It creates the tables and closes them to Supabase's public web API, which `prisma db push` does not do.
2. Under **Connect**, copy the **Transaction pooler** string (port `6543`) into `DATABASE_URL`. The direct connection is IPv6-only, which Vercel cannot reach.
3. For Prisma commands on your own computer, put the **Session pooler** string (port `5432`) into `DIRECT_URL`.

Replace `[YOUR-PASSWORD]` with the database password, URL-encoding any special characters. The app turns on encryption for Supabase hosts by itself.

If a later `prisma db push` adds a table, enable row level security on it as the script does.

### Saving fails

The message shows an error code, and the server log (on Vercel: **Logs**) names the likely fix.

| Code | Cause | Fix |
| --- | --- | --- |
| `P2021` | The tables were never created in this database | `npx prisma db push` with that database's `DATABASE_URL` / `DIRECT_URL` |
| `P1001` | Host not reachable: `DATABASE_URL` missing or wrong, or the database is paused | Set it for the Production environment and redeploy, or resume the database |
| `P1000` | Wrong user name or password | Copy the connection string again; URL-encode special characters in the password |
| `P1011` | The host uses a private certificate authority with `sslmode=require` | Add `uselibpqcompat=true&sslmode=require`: encrypted, but the server's identity is not verified |

### 4. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## WebAssembly Engine

The compiled engine is committed in `lib/wasm/`, so nothing extra is needed to run or deploy the app. After changing `engine/src/`, rebuild it and commit both output files:

1. Install and activate the [Emscripten SDK (`emsdk`)](https://emscripten.org/docs/getting_started/downloads.html).
2. Run:

```bash
./engine/build-wasm.sh
```

This compiles `engine/src/*.cpp` with `-std=c++20 -O3 -flto -msimd128` and outputs:
- `lib/wasm/eigenplot_engine.mjs`
- `lib/wasm/eigenplot_engine.wasm`

---

## Self-Hosted AI Model

The `ml/` directory contains a complete pipeline for running a lightweight **INT8-quantized Flan-T5-Small ONNX** translator (~80 MB) within a **512 MB RAM** Render Free Tier container using pure `onnxruntime` (no PyTorch at inference time):

- `ml/train/generate_dataset.py` — Synthesizes natural-language ↔ EigenPlot grammar pairs.
- `ml/train/finetune_flan_t5.py` — Fine-tunes and dynamically quantizes `flan-t5-small` to INT8 ONNX.
- `ml/render-service/` — Minimal FastAPI inference server (`Dockerfile`, `render.yaml`, `requirements.txt`).
- `ml/supabase/prompt_cache.sql` — Optional Supabase table schema for caching prompt translations.

See [`ml/README.md`](ml/README.md) for deployment details.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server (Turbopack) |
| `npm run build` | Generate Prisma Client and build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |

---

<div align="center">
  <sub>Built with precision · <code>∇ × F = 0</code> · <code>e^(iπ) + 1 = 0</code></sub>
</div>
