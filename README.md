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

### How the Pipeline Fits Together

1. **Client & Rendering Loop (`components/graph/graph-canvas.tsx`)**
   - Uses a mutable `viewportRef` driving a `requestAnimationFrame` loop so panning and cursor-centered zooming stay fluid without triggering React context re-renders per pointer tick.
   - Reads pre-clipped screen-space line segments directly from WebAssembly linear memory via `HEAPF32.subarray(...)` (zero per-frame object allocation).
   - Falls back seamlessly to `mathjs` + JS Marching Squares if the compiled `.wasm` binary is not present.

2. **C++20 WebAssembly SIMD128 Engine (`engine/src/`)**
   - **`parser.cpp`** — Pratt / Shunting-Yard compiler that parses each expression **once on edit** into a flat bytecode tape with Unicode normalization (`²`, `³`, `·`, `π`, `θ`, `−`).
   - **`vm.cpp`** — Evaluates 4 `float` coordinates per instruction (`-msimd128`), uses **Interval Arithmetic** to cleanly split poles/asymptotes (`tan(x)`, `1/x`), and computes exact first derivatives with **Dual Numbers** + **Brent's method** roots, extrema, and intersections.
   - **`implicit_quadtree.cpp`** — Interval-arithmetic **Quadtree Marching Squares** that prunes empty macro-cells before refining zero-crossing edges with Newton-Raphson steps.
   - **`vector_field.cpp`** — Dormand–Prince **RK45** adaptive integrator for 1D ODE slope fields and 2D autonomous vector field streamlines.
   - **`wasm_api.cpp`** — Flat C ABI exposing reusable `Float32` vertex and feature-point buffers directly to JavaScript.

3. **3-Tier AI Expression Compiler (`app/dashboard/ai-plot-action.ts`)**
   - **Tier 1 (Self-Hosted Small Model)** — Calls your quantized **Flan-T5-Small ONNX** service (`EIGENPLOT_MODEL_URL`) running on pure `onnxruntime` (Render Free Tier compatible, ~80 MB INT8 weights hosted on Hugging Face Hub).
   - **Tier 2 (Groq LLM Fallback)** — Uses `GROQ_API_KEY` with strict JSON grammar enforcement when the self-hosted model is unreachable or cold-starting.
   - **Tier 3 (Local Semantic Parser)** — Zero-latency deterministic intent matcher for common curves, plus direct pass-through for valid mathematical expressions.

4. **Auth, State & Persistence**
   - **Clerk (`proxy.ts`)** protects `/dashboard` routes with prebuilt `<SignIn />` and `<SignUp />` catch-all routes (`/login/[[...sign-in]]`, `/signup/[[...sign-up]]`) styled to match the editorial UI, and automatically redirects signed-in users away from auth pages.
   - **PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)** persists `Project` records (including debounced viewport JSON in `Project.data`) and cascading `Equation` records (`expression`, `color`, `visible`).
   - **SSL Normalization (`lib/db.ts`)** explicitly upgrades `sslmode=require` / `prefer` / `verify-ca` to `verify-full` for forward compatibility with `pg` v9.

---

## Features

| Area | Highlights |
| --- | --- |
| **Graphing Engine** | Explicit curves, implicit quadtree relations, polar curves, 1D ODE slope fields, 2D RK45 vector fields, 1:1 aspect ratio, real-time root/extremum/intersection dots with hover & pin tooltips. |
| **Interactive Studio** | Cursor-aware **Scientific Keypad** (`123`, `Trig`, `Log & Misc`), AI prompt bar with quick preset chips, viewport presets (`10×10`, `Trig 2π`, `Unit`, `50×50`), fullscreen mode (`F` / `Esc`), compressed URL state sharing, and high-res PNG export. |
| **Projects Dashboard** | Pure-light editorial workspace with **Overview / List / Table** views, `⌘K` / `/` instant search, status filters, sortable columns, KPI hairline strip, create/rename/delete dialogs, and an overlay-expanding sidebar rail that never clips the canvas. |
| **Landing Experience** | Full-viewport **WebGL swaying blossom hero** (`144×60` wind mesh, spring-driven flowers, tumbling petals), real-time Snell's-law liquid glass dropdown shader, geometric `EigenMark` watermark, interactive SVG curve preview, and Swiss-editorial feature/AI/pricing sections. |
| **Accessibility** | Full keyboard navigation across hero dropdowns, dashboard search, and fullscreen controls; `prefers-reduced-motion` respected across WebGL, CSS, and Motion animations. |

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
│       ├── actions.ts                  # Create, rename, delete project actions
│       ├── ai-plot-action.ts           # 3-tier AI expression compiler (ONNX → Groq → Local)
│       └── [projectId]/
│           ├── page.tsx                # Project graphing workspace
│           └── actions.ts              # Equation, color, visibility & viewport persistence
├── components/
│   ├── hero-section.tsx                # WebGL blossom scene & liquid glass nav
│   ├── runcycle-hero.css               # Scoped hero + Swiss-editorial landing tokens
│   ├── logo.tsx                        # Geometric EigenMark SVG monogram & FlipText wordmark
│   ├── features.tsx                    # 02 · Core Engine hairline grid
│   ├── content.tsx                     # 03 · AI Capabilities tab showcase
│   ├── pricing.tsx                     # 04 · Three-tier editorial plans
│   ├── footer.tsx                      # Blossom-backed high-contrast footer
│   ├── landing/hero-graph-preview.tsx  # 01 · Interactive SVG curve preview
│   ├── dashboard/
│   │   ├── sidebar.tsx                 # Fixed rail with overlay hover expansion
│   │   ├── projects-client.tsx         # Overview / List / Table views & CRUD modals
│   │   ├── control-panel.tsx           # Expressions list, AI prompt bar & preset chips
│   │   ├── scientific-keypad.tsx       # Cursor-aware scientific calculator keypad
│   │   └── visualization-pane.tsx      # Viewport presets, Share, Export & Fullscreen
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

### 4. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## WebAssembly Engine

EigenPlot works out of the box using its `mathjs` fallback. To compile the native C++20 SIMD128 engine:

1. Install and activate the [Emscripten SDK (`emsdk`)](https://emscripten.org/docs/getting_started/downloads.html).
2. Run:

```bash
./engine/build-wasm.sh
```

This compiles `engine/src/*.cpp` with `-std=c++20 -O3 -flto -msimd128` and outputs:
- `lib/wasm/eigenplot_engine.mjs`
- `public/wasm/eigenplot_engine.wasm`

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
