# SketchBoard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web app that turns an uploaded drawing/painting, or an AI-generated one from a prompt, into a step-by-step sketch board with guidance on each stage.

**Architecture:** Everything image-related runs in the browser: normalise the image, extract coarse-to-fine layers with OpenCV.js, compose cumulative stage images. One server-side vision call (Claude) writes the stage plan and guidance; if it fails or is invalid, a default plan is used. A second server route generates the image for the prompt path. Boards are saved in IndexedDB.

**Tech Stack:** Next.js (App Router) + TypeScript, `@techstark/opencv-js`, `zod`, `@anthropic-ai/sdk` (model `claude-sonnet-5-5`), `idb-keyval`, `jspdf`, Vitest (+ Testing Library), Playwright (smoke only).

**Spec:** `docs/superpowers/specs/2026-12-16-sketchboard-design.md`

## Global Constraints

- Images are downscaled to at most **1024 px on the long side** before any processing; images with a short side under **64 px** are rejected.
- A plan has **4 to 8 stages** (fewer only when fewer layers exist: minimum is `min(4, layerCount)`).
- **The last stage must equal the final image** (every pixel within 8 per channel). Guaranteed by a `remainder` layer.
- Every layer except `shapes` takes its pixel colours from the final image.
- API keys stay server-side. Uploaded images are never stored on a server; boards live in IndexedDB only.
- Exactly **one** vision call per board; never one per stage.
- Board must always build: any AI failure (error, timeout of 20 s, invalid plan) falls back to the default plan.
- Prompt path rewrites the prompt server-side to a clean pencil sketch on white background.
- Show a short notice on the upload screen that uploaded art may be someone else's work and is not stored on a server.

## Review Focus

1. **Blank or uniform image** (all white, one flat colour): no layers can be extracted. Expect a friendly "not enough detail to build steps" error, no crash.
2. **PNG with transparency**: expect transparent pixels flattened onto white, not black.
3. **Malformed AI plan** (invalid JSON, unknown layer id, layer used twice, 12 stages): expect the default plan, board still builds.
4. **Non-image or corrupt upload, EXIF-rotated photo**: expect a clear error for the first and correct orientation for the second.
5. **Image generation fails, is refused, or the user is rate limited**: expect an error message with a retry button, and no half-built board.

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts, .env.example
src/lib/types.ts                  shared types (Raster, Layer, Plan, Board)
src/lib/image/normalize.ts        decode-independent normalise + mode detection
src/lib/image/load.ts             File/Blob -> Raster (browser), EXIF, errors
src/lib/layers/cv.ts              OpenCV.js loader
src/lib/layers/extract.ts         layer extraction + remainder
src/lib/stages/compose.ts         layers -> stage rasters
src/lib/plan/schema.ts            zod schema, validatePlan, defaultPlan
src/lib/plan/client.ts            fetchPlan with timeout + fallback
src/lib/plan/prompt.ts            server-side message builder
src/lib/board/build.ts            orchestrator -> Board
src/lib/board/store.ts            IndexedDB persistence
src/lib/generate/provider.ts      ImageProvider adapter, rewritePrompt, rate limit
src/lib/export/sheet.ts, pdf.ts   contact sheet + PDF
src/app/api/plan/route.ts         vision plan route
src/app/api/generate/route.ts     image generation route
src/app/page.tsx                  upload / prompt entry
src/app/board/[id]/page.tsx       sketch board page
src/components/                   BoardCanvas, Filmstrip, GuidancePanel, CompareSlider, ExportMenu
tests/                            mirrors src/lib; tests/helpers/raster.ts builds synthetic images
```

---

### Task 1: Project scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `.gitignore`, `src/app/layout.tsx`, `src/app/page.tsx`, `tests/smoke.test.ts`

**Interfaces:**
- Produces: `npm test` runs Vitest; `npm run dev` serves the app; `.env.example` lists `ANTHROPIC_API_KEY`, `IMAGE_PROVIDER`, `IMAGE_PROVIDER_KEY`.

- [ ] **Step 1: Write the failing test** `tests/smoke.test.ts`: `it("runs", () => expect(1 + 1).toBe(2))`
- [ ] **Step 2: Run `npm test`** → Expected: FAIL (no package.json / vitest not installed)
- [ ] **Step 3: Scaffold** with `git init` and `create-next-app` (TypeScript, App Router, `src/` dir, no Tailwind needed); add dev deps `vitest @testing-library/react jsdom`; runtime deps `@techstark/opencv-js zod @anthropic-ai/sdk idb-keyval jspdf`. Page renders the title "SketchBoard".
- [ ] **Step 4: Run `npm test` and `npm run build`** → Expected: PASS, build succeeds
- [ ] **Step 5: Commit** `git add -A && git commit -m "scaffold next.js app with vitest"`

---

### Task 2: Raster type, normalise, mode detection

**Files:**
- Create: `src/lib/types.ts`, `src/lib/image/normalize.ts`, `tests/helpers/raster.ts`
- Test: `tests/image/normalize.test.ts`

**Interfaces:**
- Produces in `types.ts`:
  - `type Raster = { width: number; height: number; data: Uint8ClampedArray }` (RGBA)
  - `type Mode = "line" | "tonal" | "colour"`
  - `class BoardError extends Error { code: "blank-image" | "too-small" | "bad-file" | "generation-failed" | "rate-limited" }`
- Produces in `normalize.ts`: `normalize(r: Raster, maxSide?: number): { raster: Raster; mode: Mode }` (default `maxSide` 1024); `detectMode(r: Raster): Mode`.
- Produces in `tests/helpers/raster.ts`: `makeRaster(w, h, fill)`, `drawCircle(r, cx, cy, radius, rgba)`, `drawRect(...)` for synthetic fixtures.

- [ ] **Step 1: Write failing tests:**
  - `downscales 4000x2000 to 1024x512` (aspect kept)
  - `does not upscale a 300x200 image`
  - `flattens transparent pixels onto white` (alpha 0 pixel → `[255,255,255,255]`)
  - `throws BoardError too-small for 40x40`
  - `detects line for black strokes on white`, `tonal for a grey gradient`, `colour for saturated multi-hue image`
- [ ] **Step 2: Run** `npx vitest run tests/image/normalize.test.ts` → Expected: FAIL
- [ ] **Step 3: Implement** `normalize` and `detectMode`. Mode rule: mean saturation > 0.15 → `colour`; else if ≥ 85 % of pixels are within 40 of white or black → `line`; else `tonal`. Resize with box averaging, no OpenCV.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "add raster types and normalize"`

---

### Task 3: Layer extraction

**Files:**
- Create: `src/lib/layers/cv.ts`, `src/lib/layers/extract.ts`
- Test: `tests/layers/extract.test.ts`

**Interfaces:**
- Consumes: `Raster`, `Mode`, `BoardError` from Task 2.
- Produces:
  - `type LayerKind = "shapes" | "outlines" | "detail" | "tone" | "colour" | "remainder"`
  - `type Layer = { id: string; kind: LayerKind; pixels: Raster }` (RGBA, alpha 0 where the layer draws nothing)
  - `getCv(): Promise<typeof import("@techstark/opencv-js")>` (memoised, awaits WASM init)
  - `extractLayers(r: Raster, mode: Mode): Promise<Layer[]>` in drawing order. Ids: `shapes`, `outlines`, `detail`, `tone-1..3` (tonal only), `colour-1..6` (colour only, largest area first), `remainder` (last, only if any pixel differs from the composite by more than 8 per channel).

- [ ] **Step 1: Write failing tests** with synthetic images (black circle + rect on white, then a coloured version):
  - `shapes layer is a blurred copy inside a region mask` (covers the circle area; alpha 0 on the white background)
  - `outlines pixels equal final pixels at the same positions` (also for detail, tone, colour layers)
  - `detail does not overlap outlines` (no pixel with alpha > 0 in both)
  - `line mode returns no tone or colour layers`; `colour mode returns up to 6 colour layers sorted by area`
  - `composite of all layers over white equals the input within 8 per channel` (convergence; the key invariant)
  - `empty layers are dropped`; `all-white image throws BoardError blank-image`
- [ ] **Step 2: Run** `npx vitest run tests/layers/extract.test.ts` → Expected: FAIL
- [ ] **Step 3: Implement** `getCv` and `extractLayers`. Recipes: `shapes`: grayscale, Gaussian blur (kernel ≈ long side / 20, odd), Otsu threshold; mask pixels take the blurred colour. `outlines`: Canny 100/200 on σ≈2 blur, drop contours shorter than 3 % of long side, dilate 1 px. `detail`: Canny 30/90 minus outlines. `tone`: three grey bands (mid first, then dark, then light) excluding pixels already drawn, bands under 0.5 % of pixels dropped. `colour`: k-means K=6 in Lab. Compose in a helper to compute `remainder`. All thresholds are named constants at the top of the file.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Tune.** Run the extractor on ~20 sample images (sketch, portrait, landscape, painting) the user drops into `tests/fixtures/samples/` and eyeball the layer previews; adjust the constants only. Skip if no samples yet and note it in the commit.
- [ ] **Step 6: Commit** `git add -A && git commit -m "extract coarse-to-fine layers with remainder"`

---

### Task 4: Stage composition

**Files:**
- Create: `src/lib/stages/compose.ts`
- Test: `tests/stages/compose.test.ts`

**Interfaces:**
- Consumes: `Layer`, `Raster`.
- Produces: `composeStage(layers: Layer[], layerIds: string[], size: { width: number; height: number }): Raster`: draws the named layers, in the order given, over opaque white. `composeStages(layers: Layer[], stages: { layerIds: string[] }[]): Raster[]`: cumulative, stage N includes the layers of stages 1..N.

- [ ] **Step 1: Write failing tests:** `composeStage with no ids returns pure white`; `later layer overdraws earlier where alpha > 0`; `composeStages is cumulative` (stage 2 contains stage 1's pixels); `last stage of full layer set equals the final within 8 per channel`.
- [ ] **Step 2: Run** `npx vitest run tests/stages/compose.test.ts` → Expected: FAIL
- [ ] **Step 3: Implement** both functions with straight alpha-over compositing.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "compose cumulative stage images"`

---

### Task 5: Plan schema, validation, default plan

**Files:**
- Create: `src/lib/plan/schema.ts`
- Test: `tests/plan/schema.test.ts`

**Interfaces:**
- Consumes: `Layer`.
- Produces:
  - `type Shape = { type: "ellipse" | "line" | "rect"; x1: number; y1: number; x2: number; y2: number }` (all normalised 0..1; for `ellipse`/`rect` the box corners)
  - `type Stage = { title: string; guidance: string; layerIds: string[]; focus?: { x: number; y: number; w: number; h: number }; shapes?: Shape[] }`
  - `type Plan = { stages: Stage[] }`; `PlanSchema` (zod; title ≤ 60, guidance 1..400 chars, ≤ 8 shapes per stage)
  - `validatePlan(plan: unknown, layers: Layer[]): { ok: true; plan: Plan } | { ok: false; reasons: string[] }`
  - `defaultPlan(layers: Layer[]): Plan`: groups `[shapes] [outlines] [detail] [tone-*/colour-*] [remainder]`, empty groups dropped, generic guidance per kind.

- [ ] **Step 1: Write failing tests:** `accepts a valid plan`; `rejects unknown layer id`; `rejects a layer used twice`; `rejects stage order that contradicts layer order`; `rejects 12 stages`; `rejects when the remainder layer exists but is not in the last stage`; `rejects shapes outside 0..1`; `accepts 3 stages when only 3 layers exist`; `defaultPlan always passes validatePlan` (for line, tonal, colour layer sets).
- [ ] **Step 2: Run** `npx vitest run tests/plan/schema.test.ts` → Expected: FAIL
- [ ] **Step 3: Implement.** Every layer must be used exactly once across stages.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "add plan schema, validation and default plan"`

---

### Task 6: Board builder and storage

**Files:**
- Create: `src/lib/board/build.ts`, `src/lib/board/store.ts`
- Test: `tests/board/build.test.ts`, `tests/board/store.test.ts`

**Interfaces:**
- Consumes: `normalize`, `extractLayers`, `validatePlan`, `defaultPlan`, `composeStages`.
- Produces:
  - `type Board = { id: string; createdAt: number; source: "upload" | "prompt"; prompt?: string; final: Raster; stages: (Stage & { image: Raster })[] }`
  - `type PlanFn = (final: Raster, layers: Layer[]) => Promise<unknown>`
  - `buildBoard(input: Raster, source: Board["source"], planFn: PlanFn, prompt?: string): Promise<Board>`: normalise, extract, call `planFn`, validate, fall back to `defaultPlan` on any throw or invalid result.
  - `saveBoard(b: Board): Promise<void>`, `loadBoard(id: string): Promise<Board | undefined>`, `listBoards(): Promise<Pick<Board, "id" | "createdAt" | "source">[]>` (IndexedDB via `idb-keyval`, rasters stored as `ImageData`-compatible objects).

- [ ] **Step 1: Write failing tests:** `uses the plan when valid`; `falls back when planFn throws`; `falls back when planFn returns invalid JSON shape`; `last stage image equals final`; `blank image rejects with BoardError blank-image`; store: `save then load returns equal board`, `loadBoard of unknown id returns undefined` (use `fake-indexeddb`).
- [ ] **Step 2: Run** `npx vitest run tests/board` → Expected: FAIL
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "build and persist boards with plan fallback"`

---

### Task 7: Upload flow and board UI (default plan, no AI yet)

**Files:**
- Create: `src/lib/image/load.ts`, `src/components/BoardCanvas.tsx`, `Filmstrip.tsx`, `GuidancePanel.tsx`, `CompareSlider.tsx`, `src/app/board/[id]/page.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/image/load.test.ts`, `tests/components/board.test.tsx`

**Interfaces:**
- Consumes: `buildBoard`, `saveBoard`, `loadBoard`, `BoardError`.
- Produces:
  - `loadImageFile(file: Blob): Promise<Raster>`: `createImageBitmap(file, { imageOrientation: "from-image" })`; throws `BoardError("bad-file")` for non-images or undecodable files.
  - Components: `BoardCanvas({ stage, previous, shapes, focus })` draws current stage with the previous one ghosted at 30 % and the newly added pixels highlighted, overlays shapes and focus; `Filmstrip({ stages, index, onSelect })`; `GuidancePanel({ stage, index, total })`; `CompareSlider({ stage, final })`.
  - Board page: prev/next buttons, Space / arrow keys, auto-play at 2 s per stage; upload page shows the notice from Global Constraints and a spinner during build.

- [ ] **Step 1: Write failing tests:** `loadImageFile rejects a text file with bad-file`; `board page shows stage 1 guidance first`; `next advances to stage 2 and previous goes back`; `next is disabled on the last stage`; `filmstrip click selects that stage`.
- [ ] **Step 2: Run** `npx vitest run tests/image tests/components` → Expected: FAIL
- [ ] **Step 3: Implement** the pieces. Build pipeline call in the upload page passes a `planFn` that always rejects (AI comes in Task 8), so the default plan is used. Navigate to `/board/[id]` after `saveBoard`. Layout is single column under 700 px.
- [ ] **Step 4: Run** the same command, then `npm run dev` and upload a sketch by hand → Expected: PASS; stages step through to the final image
- [ ] **Step 5: Commit** `git add -A && git commit -m "upload flow and sketch board ui"`

---

### Task 8: Vision plan route

**Files:**
- Create: `src/lib/plan/prompt.ts`, `src/lib/plan/client.ts`, `src/app/api/plan/route.ts`
- Modify: `src/app/page.tsx` (pass `fetchPlan` as `planFn`)
- Test: `tests/plan/prompt.test.ts`, `tests/plan/route.test.ts`, `tests/plan/client.test.ts`

**Interfaces:**
- Consumes: `PlanSchema`, `Layer`, `Raster`.
- Produces:
  - `POST /api/plan` body `{ image: string; layers: { id: string; kind: LayerKind; coverage: number; preview: string }[] }` (data URLs: image 512 px JPEG, previews 256 px). Returns `200 { stages: ... }` on success, `502 { error }` otherwise.
  - `buildPlanRequest(body): Anthropic.MessageCreateParams`: model `claude-sonnet-5-5`, forced tool call `submit_plan` whose `input_schema` mirrors `PlanSchema`. System text tells the model: 4 to 8 stages, use each layer id exactly once in layer order, guidance must name concrete shapes and positions in this image, use construction shapes only on the first two stages.
  - `fetchPlan(final: Raster, layers: Layer[]): Promise<unknown>` (client): builds the body, posts with a 20 s `AbortController` timeout, rejects on non-200.

- [ ] **Step 1: Write failing tests:** `buildPlanRequest sets the model and forces submit_plan`; `route returns 200 with the tool input when the SDK is mocked`; `route returns 502 when the SDK throws`; `route returns 400 on a body without layers`; `fetchPlan rejects after 20 s` (fake timers); `fetchPlan rejects on 502`.
- [ ] **Step 2: Run** `npx vitest run tests/plan` → Expected: FAIL
- [ ] **Step 3: Implement.** The route reads `ANTHROPIC_API_KEY`; mock the SDK in tests.
- [ ] **Step 4: Run** the same command; then, with a real key in `.env.local`, upload a sample and confirm guidance text is image-specific → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "add vision plan route with fallback"`

---

### Task 9: Prompt path (image generation)

**Needs a decision from the user before this task starts:** which image-generation provider and key to use. Steps 1–4 run with a stub provider without it.

**Files:**
- Create: `src/lib/generate/provider.ts`, `src/app/api/generate/route.ts`
- Modify: `src/app/page.tsx` (prompt tab, preview, regenerate)
- Test: `tests/generate/provider.test.ts`, `tests/generate/route.test.ts`

**Interfaces:**
- Produces:
  - `interface ImageProvider { generate(prompt: string): Promise<Uint8Array> }` (PNG bytes); `getProvider(): ImageProvider` reads `IMAGE_PROVIDER` (`stub` returns a bundled sketch fixture).
  - `rewritePrompt(userPrompt: string): string`: wraps as "clean pencil sketch of …, white background, clear contours, single subject"; trims to 300 chars; throws on empty.
  - `checkRateLimit(ip: string, now?: number): boolean`: 10 generations per hour per IP, in memory.
  - `POST /api/generate` body `{ prompt: string }` returns `200 { image: dataUrl }`, `400` empty prompt, `429` rate limited, `502` provider failure.
- UI: prompt tab shows the generated image first with **Use this** and **Regenerate**; **Use this** runs the Task 6 pipeline with `source: "prompt"`.

- [ ] **Step 1: Write failing tests:** `rewritePrompt wraps and trims`; `rewritePrompt rejects empty`; `11th request in an hour is rate limited`; `limit resets after an hour`; `route returns 429`, `502` when the provider throws, `200` with a data URL on success; UI: `generation failure shows an error and a retry button, no board is saved`.
- [ ] **Step 2: Run** `npx vitest run tests/generate` → Expected: FAIL
- [ ] **Step 3: Implement** adapter, route and UI with the stub provider. Map failures to `BoardError("generation-failed")` and `("rate-limited")` on the client.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Implement the real provider** chosen by the user behind `ImageProvider`, selected by `IMAGE_PROVIDER`; verify manually with one real prompt and confirm the board builds.
- [ ] **Step 6: Commit** `git add -A && git commit -m "prompt path with image generation adapter"`

---

### Task 10: Export (PNG sheet, PDF)

**Files:**
- Create: `src/lib/export/sheet.ts`, `src/lib/export/pdf.ts`, `src/components/ExportMenu.tsx`
- Test: `tests/export/export.test.ts`

**Interfaces:**
- Consumes: `Board`.
- Produces: `buildContactSheet(board: Board): Raster` (grid of stage images with step numbers, 3 columns); `buildPdf(board: Board): Blob` (one page per stage: image, title, guidance; last page the final image). `ExportMenu({ board })` with the two download buttons.

- [ ] **Step 1: Write failing tests:** `contact sheet for 6 stages is 3 columns by 2 rows`; `pdf has one page per stage` (check page count via jsPDF's `getNumberOfPages`); `export of a one-stage board does not crash`.
- [ ] **Step 2: Run** `npx vitest run tests/export` → Expected: FAIL
- [ ] **Step 3: Implement** all three files.
- [ ] **Step 4: Run** the same command → Expected: PASS
- [ ] **Step 5: Commit** `git add -A && git commit -m "export boards as png sheet and pdf"`

---

### Task 11: Error states, mobile layout, smoke test

**Files:**
- Modify: `src/app/page.tsx`, `src/app/board/[id]/page.tsx`, component styles
- Create: `playwright.config.ts`, `tests/e2e/smoke.spec.ts`
- Test: `tests/components/errors.test.tsx`

**Interfaces:**
- Consumes: `BoardError` codes → messages: `blank-image` "That image doesn't have enough detail to build steps. Try one with clearer lines.", `too-small` "That image is too small. Use one at least 64 px on each side.", `bad-file` "That file isn't an image we can read.", `generation-failed` "Couldn't generate a drawing. Try again.", `rate-limited` "You've reached the hourly limit. Try again later."
- Produces: `/board/unknown-id` shows "Board not found" with a link home.

- [ ] **Step 1: Write failing tests:** each `BoardError` code renders its message with the page still usable; unknown board id renders "Board not found"; board layout stacks canvas above guidance at 375 px width.
- [ ] **Step 2: Run** `npx vitest run tests/components/errors.test.tsx` → Expected: FAIL
- [ ] **Step 3: Implement** the error mapping and responsive styles.
- [ ] **Step 4: Write the e2e smoke test** `uploads a sample image, reaches the board, steps to the last stage` (plan route stubbed to 502 so the default plan runs); run `npx playwright test` → Expected: PASS
- [ ] **Step 5: Run everything** `npm test && npm run build && npx playwright test` → Expected: all green
- [ ] **Step 6: Commit** `git add -A && git commit -m "error states, mobile layout and e2e smoke test"`

---

## Self-review notes

- **Spec coverage:** pipeline (T2–T4), plan + fallback + validation (T5–T6), board UI and compare slider (T7), vision plan (T8), prompt path with regenerate (T9), export (T10), error states and mobile (T11), local-only storage (T6), copyright notice (T7), per-user rate limit (T9). Layer-threshold tuning on ~20 samples is T3 step 5.
- **Open items carried from the spec:** image provider choice (blocks T9 step 5), final stage-count range (starts at 4–8, revisit after T8 with real output).
- **Interface check:** `Raster`, `Layer`, `Plan`, `Stage`, `Board`, `BoardError` are defined once (T2/T3/T5/T6) and used under those names throughout.
