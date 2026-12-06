# EigenPlot

**High-performance mathematical graphing and AI-assisted symbolic analysis — built with Next.js 16, Cult UI, Prisma, Clerk, and a C++20 WebAssembly SIMD128 engine.**

EigenPlot combines a tactile, accessible workspace with a custom C++20 WebAssembly rendering pipeline (with automatic `mathjs` fallback) to plot explicit functions, implicit relations, and polar curves at up to 120fps.

---

## Features

- **C++20 WebAssembly Engine (`engine/`)**
  - **Bytecode Compiler (`parser.cpp`)**: Pratt / Shunting-Yard parser compiling expressions once per edit into a flat stack bytecode tape, with constant folding, implicit multiplication, and Unicode normalization (`²`, `³`, `·`, `π`, `θ`, `−`).
  - **SIMD128 & Interval Arithmetic (`vm.cpp`)**: Evaluates 4 `float` coordinates per instruction (`-msimd128`), uses Interval Arithmetic to detect vertical asymptotes/poles cleanly, and performs recursive adaptive subdivision for sharp oscillations.
  - **Implicit Quadtree Marching Squares (`implicit_quadtree.cpp`)**: Prunes empty macro-blocks via Interval Arithmetic before subdividing zero-crossing cells and applying directional Newton-Raphson refinement.
  - **Real-Time Calculus (`vm.cpp`)**: Dual-number automatic differentiation + Brent's method root, extremum, y-intercept, and pairwise curve intersection detection with interactive canvas hover tooltips.
  - **Zero-Copy JS Bridge (`lib/wasm-engine.ts`)**: Reads screen-space vertex segments directly from WASM linear memory (`HEAPF32.subarray`) without per-frame object allocations, and falls back gracefully to `mathjs` when the compiled WASM binary isn't built yet.
- **Interactive Graphing Workspace**
  - **Mutable `viewportRef` + `rAF` Loop**: Smooth 60–120fps pan and cursor-centered zoom without React context re-renders on every pointer tick.
  - **Scientific Calculator Keypad (`components/dashboard/scientific-keypad.tsx`)**: Auto-opens when editing an equation (with `123`, `Trig`, and `Log & Misc` tabs) and inserts functions/symbols at the active cursor position.
  - **AI Expression Bar (`components/dashboard/control-panel.tsx`)**: Translates natural-language math prompts into plottable expressions via Groq (`GROQ_API_KEY`) with a built-in deterministic fallback.
- **Projects Dashboard & Persistence**
  - **Clerk Authentication** & **PostgreSQL + Prisma 7** (`@prisma/adapter-pg`).
  - **Projects Overview (`/dashboard`)**: Real-time search, Grid/List view switcher, live project/equation counters, equation previews, and create/rename/delete workflows.
  - **Per-Project Persistence (`/dashboard/[projectId]`)**: Saves expressions, colors, visibility toggles, and debounced viewport bounds (`Project.data`).
- **Modern UI & Accessibility**
  - Redesigned landing page and dashboard powered by **Cult UI** (`TextureCard`, `TextureButton`, `NeumorphEyebrow`, `DirectionAwareTabs`, `TextAnimate`, `RollingNumber`) and Tailwind CSS v4 with full light/dark theme support and `prefers-reduced-motion` awareness.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16.1 (App Router, Turbopack, Server Actions) |
| **UI & Motion** | React 19, Tailwind CSS v4, Cult UI, Radix UI, Motion, Lucide Icons |
| **Math / Rendering** | C++20 + Emscripten WebAssembly (`-msimd128`), HTML5 Canvas, `mathjs` fallback |
| **Database** | PostgreSQL, Prisma 7 (`@prisma/adapter-pg`) |
| **Authentication** | Clerk (`@clerk/nextjs`) |

---

## Project Structure

```text
eigenplot/
├── app/
│   ├── page.tsx                        # Landing page
│   ├── calculator/page.tsx             # Standalone graphing calculator
│   ├── dashboard/
│   │   ├── page.tsx                    # Projects overview
│   │   ├── actions.ts                  # Create, rename, delete project actions
│   │   └── [projectId]/
│   │       ├── page.tsx                # Project graphing workspace
│   │       └── actions.ts              # Equation, color, viewport, and AI actions
├── components/
│   ├── dashboard/
│   │   ├── control-panel.tsx           # Expressions sidebar + AI prompt bar
│   │   ├── scientific-keypad.tsx       # Cursor-aware scientific calculator keypad
│   │   ├── projects-client.tsx         # Dashboard search, Grid/List views, modals
│   │   ├── sidebar.tsx                 # Navigation & theme toggle
│   │   └── visualization-pane.tsx      # Canvas container & viewport controls
│   ├── graph/graph-canvas.tsx          # Zero-copy WASM + rAF canvas renderer
│   └── landing/hero-graph-preview.tsx  # Interactive hero SVG curve preview
├── engine/
│   ├── build-wasm.sh                   # Emscripten build script
│   └── src/
│       ├── engine.hpp                  # Bytecode, Interval, Dual, Grad2D, ABI types
│       ├── parser.cpp                  # Pratt / Shunting-Yard expression compiler
│       ├── vm.cpp                      # Scalar, SIMD128, Dual, Interval & Brent solvers
│       ├── implicit_quadtree.cpp       # Interval Quadtree + Marching Squares
│       └── wasm_api.cpp                # Flat C ABI exporting Float32 buffers
├── hooks/use-graph.tsx                 # GraphProvider context + debounced persistence
├── lib/
│   ├── db.ts                           # Prisma + pg Pool singleton
│   ├── wasm-engine.ts                  # Zero-copy WASM loader & bridge
│   └── wasm/eigenplot_engine.mjs       # Emscripten glue (or placeholder until built)
└── prisma/schema.prisma                # Project & Equation models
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
# PostgreSQL
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot?sslmode=verify-full"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot?sslmode=verify-full"

# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."

# Optional: Groq API key for natural-language AI math prompts
GROQ_API_KEY="gsk_..."
```

### 3. Push Database Schema & Generate Prisma Client

```bash
npx prisma generate
npx prisma db push
```

### 4. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Building the C++20 WebAssembly Engine (Optional)

The app works out of the box using the `mathjs` fallback. To enable the native C++20 SIMD128 WebAssembly engine:

1. Install and activate the [Emscripten SDK (`emsdk`)](https://emscripten.org/docs/getting_started/downloads.html).
2. Run the build script:

```bash
./engine/build-wasm.sh
```

This compiles `engine/src/*.cpp` with `-std=c++20 -O3 -flto -msimd128` and outputs:
- `lib/wasm/eigenplot_engine.mjs`
- `public/wasm/eigenplot_engine.wasm`

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Generate Prisma Client and build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
