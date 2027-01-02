<div align="center">
  <img src="public/eigenplot-mark.svg" alt="" width="64" height="64" />
  <h1>EigenPlot</h1>
  <p><strong>A graphing calculator that understands plain words.</strong></p>
  <p>
    <a href="https://eigenplot.vercel.app/calculator"><strong>Open the calculator</strong></a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#run-it-yourself">Run it yourself</a> ·
    <a href="#troubleshooting">Troubleshooting</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/React-19-3b588c?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/C%2B%2B20-WebAssembly-3b588c?style=flat-square&logo=webassembly&logoColor=white" alt="C++20 compiled to WebAssembly" />
    <img src="https://img.shields.io/badge/Prisma-7-0a0a0a?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 7" />
    <img src="https://github.com/CodeVoyager3/EigenPlot/actions/workflows/engine.yml/badge.svg" alt="Test status" />
  </p>
</div>

<p align="center">
  <img src="docs/images/studio.webp" alt="The calculator with a sine wave, a circle and a line. Their crossings are marked, and sliders for a and b sit under the equations." width="100%" />
</p>

Type `y = a*sin(b*x)`, or write "circle with radius 3 centered at (1, 2)". EigenPlot draws it, marks where curves cross, and stays sharp while you zoom. The calculator is free to use without an account. With one, your graphs save themselves.

## Contents

- [What you can draw](#what-you-can-draw)
- [What you can do](#what-you-can-do)
- [How it works](#how-it-works)
- [Speed](#speed)
- [Run it yourself](#run-it-yourself)
- [Deploy it](#deploy-it)
- [Troubleshooting](#troubleshooting)
- [Work on the code](#work-on-the-code)
- [Limits](#limits)
- [License](#license)

## What you can draw

| Kind | Type this | Or say this |
| --- | --- | --- |
| Function | `y = x^2 - 2x - 3` | "parabola with vertex (1, -4)" |
| Relation | `x^2 + y^2 = 9` | "circle with radius 3" |
| Polar curve | `r = 4cos(5theta)` | "rose with 5 petals" |
| Slope field | `dy/dx = x - y` | "slope field of dy/dx = x - y" |
| Vector field | `vec(y, -sin(x) - 0.25y)` | "pendulum phase portrait" |

Write math the way you would on paper: `sin^2(x)`, `|x - 2|`, `3xcos(x)`, `2πx` and `√(x)` all work.

**Functions:** `sin cos tan sec csc cot`, `asin acos atan`, `sinh cosh tanh`, `exp ln log10 log2`, `sqrt cbrt abs floor ceil sign`. `log` means the natural logarithm. **Constants:** `pi e tau phi`.

Any other single letter becomes a slider, so `y = m*x + b` gives you one for `m` and one for `b`.

## What you can do

<img src="docs/images/phone.webp" alt="The calculator on a phone, with the graph above the list of equations" width="250" align="right" />

- **Read exact points.** Roots, peaks and crossings are marked, including where a line meets a circle. Click one to pin its coordinates.
- **Move sliders** and watch the graph change.
- **Use it on a phone.** The graph and equations share the screen, with a math keypad.
- **Undo anything**, including "Clear all".
- **Share a graph.** The link holds the whole graph. People can open and change their own copy without an account, and yours stays as it was.
- **Download a PNG** of the current view.
- **Keep your work.** Graphs in an account save as you type. Without one, the last graph stays in your browser.

### Keyboard

Focus the graph with <kbd>Tab</kbd>, then:

| Key | Action |
| --- | --- |
| Arrow keys | Move the view (<kbd>Shift</kbd> for bigger steps) |
| <kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd> | Zoom in, zoom out, reset |
| <kbd>N</kbd> <kbd>P</kbd> | Next or previous point, read aloud by screen readers |
| <kbd>Enter</kbd> <kbd>Esc</kbd> | Pin the point, clear pins |

Anywhere in the calculator, <kbd>F</kbd> shows only the graph and <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes.

<br clear="right" />

## How it works

<p align="center">
  <img src="docs/architecture.svg" alt="Architecture: the browser translates words, compiles and draws graphs, and builds share links. The server handles unclear prompts, saves and sign-in, using two language models, PostgreSQL and Clerk." width="100%" />
</p>

Drawing happens entirely in the browser. The server is only needed for prompts the browser cannot read, for saved graphs and for accounts.

### 1. Words become equations

```mermaid
flowchart LR
  A["Your words"] --> B{"Is every number<br/>and word understood?"}
  B -- "Yes" --> E["Equation"]
  B -- "No" --> C["Ask Eigen, our own model"]
  C -- "No answer in 0.9 s" --> D["Ask Groq too"]
  C --> F{"First usable<br/>answer"}
  D --> F
  F --> E
```

[`lib/math-language.ts`](lib/math-language.ts) matches a sentence against known shapes and reads their numbers. It is deliberately strict. If a number or a meaningful word is left over, it does not guess, because a confident wrong graph is worse than a slower right one.

Only then does the server action [`ai-plot-action.ts`](app/dashboard/ai-plot-action.ts) ask a language model. **Eigen**, EigenPlot's own fine-tuned model, gets a 0.9 second head start, and after that Groq is asked as well. Answers must pass a syntax check, repeated prompts come from memory, and the search stops after 6 seconds. If both models fail, a recognized shape is still drawn, with a note naming the words that were ignored.

### 2. Equations become bytecode

[`parser.cpp`](engine/src/parser.cpp) turns an equation into a short list of instructions for a small stack machine. This happens once per edit, so moving the view never reads the text again. The parser also decides which kind of curve it is, and refuses unknown words instead of plotting `hello` as h·e·l·l·o.

### 3. Bytecode becomes lines

Each kind of curve has its own method:

| Curve | Method |
| --- | --- |
| Function | Samples every 5 pixels, then splits wherever the curve bends. Interval arithmetic finds the gaps in `tan(x)` and `1/x`. |
| Relation | Skips blocks where interval arithmetic proves there is no curve, then traces the rest in cells of about 3 pixels. |
| Polar | Splits each arc until it is within half a pixel, so petals stay round at any zoom. |
| Fields | Draws arrows on a fixed grid, and flow lines with an adaptive Dormand-Prince (RK45) solver. |

Roots, peaks and crossings between functions come from exact derivatives (dual numbers) and Brent's method, in double precision. Crossings between a function and a relation are found by walking along the function.

The results are read straight from WebAssembly memory without copying. Curves and points sit on separate canvas layers, so hovering never redraws a curve. If a frame takes too long while you move, the next one uses coarser sampling, and full quality returns when you stop.

[mathjs](https://mathjs.org) is downloaded only if WebAssembly is unavailable or an equation needs a function the engine lacks, such as `max`.

### 4. Graphs save themselves

```mermaid
sequenceDiagram
  participant You
  participant Browser
  participant Server
  participant DB as PostgreSQL
  You->>Browser: Edit an equation
  Browser->>Browser: Keep a local copy
  Note over Browser: Wait 0.4 s for more typing
  Browser->>Server: Send only what changed
  Server->>Server: Is this your graph?
  Server->>DB: Save everything or nothing
  DB-->>Browser: Confirmed, local copy removed
```

[`use-autosave.ts`](hooks/use-autosave.ts) compares the screen with the last state the server confirmed, and sends the difference. Every retry works out that difference again, so nothing is applied twice.

- **Closing the tab** sends the last change on the way out.
- **Losing the connection** keeps changes in the browser. They are sent when it returns, or on your next visit.
- **Someone else's graph** cannot be read or changed. The server checks the owner on every request.

### 5. Links carry the graph

[`graph-share.ts`](lib/graph-share.ts) compresses the equations, colors, slider values and view into the address itself (`/calculator?s=…`). The database keeps no copy, so a link cannot expire or be switched off, and **anyone who has it can read that graph**. Later changes to your graph do not change links you already sent.

Opening a link leaves the visitor's own graph alone. If they edit the shared one, their earlier graph is set aside and can be brought back.

## Speed

Measured in headless Chromium at 1440 × 900 (double pixel density), on a machine without a graphics card. "Before" is the last version that ran without the WebAssembly engine.

| | Before | Now |
| --- | --- | --- |
| Pause after zooming, `sin(x*y) = cos(x) + sin(y)` | 313 to 358 ms | 20 ms |
| Pause after zooming, heart curve | 38 ms | 1.5 ms |
| Curve pixels that differ while moving | 5 to 16% | 0 to 0.1% |
| JavaScript for the first page | 510 KB | 372 KB |

The built-in translator answered 98 of 98 prompts it was developed on. On 50 new ones it got 35 right, 1 wrong and passed 14 to a model. After covering the gaps that showed, it gets 48. `npm run test:language` prints today's score.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.15 or newer, a PostgreSQL database and a free [Clerk](https://clerk.com) application.

**1. Get the code**

```bash
git clone https://github.com/CodeVoyager3/EigenPlot.git
cd EigenPlot
npm install
```

**2. Create `.env`** in the project folder

```env
# Database
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/eigenplot"

# Accounts (Clerk dashboard, API keys)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
```

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | The app's database connection |
| `DIRECT_URL` | For Prisma commands | Connection used by `prisma db push`. Falls back to `DATABASE_URL` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Yes | Accounts |
| `GROQ_API_KEY`, `GROQ_MODEL` | No | Language model for prompts the browser cannot read |
| `EIGENPLOT_MODEL_URL`, `EIGENPLOT_MODEL_API_KEY` | No | Your own copy of [Eigen](ml/README.md) |
| `NEXT_PUBLIC_SITE_URL` | No | Site address for link previews. Vercel sets this by itself |

Never commit `.env`. Git already ignores it.

**3. Create the tables**

```bash
npx prisma db push
```

For Supabase, use the script [described below](#supabase) instead.

**4. Start it**

```bash
npm run dev
```

Open <http://localhost:3000>. The compiled engine is in the repository, so you do not need a C++ compiler.

## Deploy it

### Vercel

Import the repository and add the variables above under **Settings → Environment Variables**, for **Production**. Changes to variables take effect after a redeploy.

### Supabase

1. Open the **SQL Editor** and run [`prisma/supabase-setup.sql`](prisma/supabase-setup.sql) once. It creates the tables and closes them to Supabase's public web API, which `prisma db push` does not do.
2. Under **Connect**, copy the **Transaction pooler** string (port `6543`) into `DATABASE_URL`. The direct connection is IPv6-only, which Vercel cannot reach.
3. For Prisma commands on your computer, put the **Session pooler** string (port `5432`) into `DIRECT_URL`.

Replace `[YOUR-PASSWORD]` with the database password, URL-encoding any special characters. The app turns on encryption for Supabase by itself, without verifying the server's certificate, because Supabase uses a private certificate authority.

If you add a table later, enable row level security on it as the script does.

> [!NOTE]
> Supabase pauses free projects after about a week of low activity. Saving then fails with `P1001` until you resume the project in its dashboard.

### Status page

[`/status`](https://eigenplot.vercel.app/status) shows everyone whether the website, saved graphs, accounts, Eigen and the backup model are working, with the last 30 days and recent problems.

- **Live state:** [`/api/status`](lib/status-checks.ts) asks each service when somebody looks. Services that are not set up are left out.
- **History:** [a GitHub workflow](.github/workflows/status.yml) checks the public site about every 10 minutes and keeps the results in one file behind the `status-data` Git tag. They are not in the database, because then an outage of the database could not be recorded.
- **Eigen** sleeps after 15 idle minutes on Render's free plan. That is shown as asleep, not as a fault. It is checked once an hour, because every check wakes it and uses some of the plan's monthly hours.

A new problem makes that workflow run fail, so GitHub can email you about it. To get the first results at once, open **Actions → status → Run workflow**. In your own copy, change the addresses in `status.yml`, `scripts/check-status.mjs` and `lib/status-checks.ts`.

> [!NOTE]
> GitHub may start scheduled runs late, and turns them off after 60 days without activity in the repository. The **Actions** tab turns them back on.

## Troubleshooting

When saving fails, the message shows a code. The server log (on Vercel: **Logs**) names the likely fix.

| Code | Cause | Fix |
| --- | --- | --- |
| `P1001` | The database cannot be reached | Resume it if it is paused. Otherwise check that `DATABASE_URL` is set for Production, and redeploy |
| `P2021` | The tables do not exist | Run the Supabase script, or `npx prisma db push` |
| `P1000` | Wrong user name or password | Copy the connection string again and URL-encode special characters |
| `P1011` | The certificate is not trusted | On hosts other than Supabase, end the string with `?uselibpqcompat=true&sslmode=require` |

| Problem | Reason |
| --- | --- |
| "Sign in to save" | The session ended. Sign in again in the same browser and your changes are sent |
| "Offline" | Changes are kept in the browser and sent when the connection returns |
| A sentence is not understood | Name the curve and its numbers, or type the equation. Without a model key, only the built-in translator answers |

## Work on the code

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm test` | Test typed math, share links, connection strings, the status check and sentence accuracy |
| `npm run lint` | Check code style |
| `node --env-file=.env scripts/compare-models.mjs` | [Compare Eigen with the backup model](ml/README.md#compare-eigen-with-the-backup-model) |
| `./engine/test.sh` | Test the C++ engine with memory checks |
| `./engine/test.sh fuzz 60` | Feed the engine random input for 60 seconds (needs clang) |

GitHub Actions runs `npm test`, the engine tests and the fuzzer on every pull request.

### Rebuild the engine

Only needed after changing `engine/src/`. Install [Emscripten](https://emscripten.org/docs/getting_started/downloads.html), then:

```bash
./engine/build-wasm.sh
```

Commit both files it writes to `lib/wasm/`.

### Where things are

```text
app/
  page.tsx                  Landing page
  calculator/               Calculator, no account needed
  dashboard/                My graphs, one graph, and their server actions
  api/projects/[id]/state/  Save route
  status/, api/status/      Status page and its live checks
components/
  studio/                   Calculator screen: equations, keypad, sliders, save status
  graph/                    Canvas and thumbnails
  landing/                  Hero prompt, live examples, scroll effects
hooks/
  use-graph.tsx             Graph state, undo, share links on arrival
  use-autosave.ts           Saving
lib/
  math-language.ts          Words to equations
  ai-models.ts              Eigen and the backup model
  expression.ts             Notation clean-up, sliders, error messages
  graph-engine.ts           Picks WebAssembly or mathjs
  graph-renderer.ts         Grid and curves on canvas
  graph-share.ts            Share links
  wasm/                     Compiled engine
engine/                     C++ source and tests
ml/                         Training and hosting for Eigen, the language model
prisma/                     Database schema and Supabase script
scripts/check-status.mjs    Regular check behind the status history
tests/                      Tests run by npm test
proxy.ts                    Sign-in check
```

### Eigen, the language model

[`ml/`](ml/README.md) trains and hosts Eigen, a fine-tuned Flan-T5-Small of about 80 MB that fits Render's free plan. It is optional. `ml/supabase/prompt_cache.sql` defines a prompt cache that the app does not use yet.

## Limits

- No inequalities, parametric curves, piecewise functions or 3D.
- Sentences are understood in English only.
- Roots, peaks and crossings are searched for in the visible area. Two that sit very close together may show as one until you zoom in.
- Polar curves that never repeat, such as spirals, are drawn for six turns.
- If one graph is open in two places, the newest save of each equation wins.

## License

[MIT](LICENSE). You can use, change and share the code, including commercially, as long as you keep the copyright notice.

The Supabase skills in `.claude/skills/` and the Inter font in `public/hero/` belong to their authors and keep their own licenses.
