# SketchBoard: design

## Intent
People who want to learn to draw often have a finished picture they admire but no idea how to build it up. SketchBoard takes a finished picture and shows how to draw it, stage by stage, with guidance on each stage.

Two ways in, one pipeline:

1. **Upload**: the user uploads an existing drawing, painting or sketch.
2. **Prompt**: the user types a prompt, the app generates the finished drawing, then continues as in 1.

```
Upload image --+
               +--> final image --> stage plan + stage images --> sketch board
Prompt --> AI -+
```

## Goals
- Every stage image is a true subset of the final image, and the last stage equals it. Following the board converges on the final picture.
- Guidance per stage is specific to this image, not generic ("Block the head as a tilted oval, about a third of the page height").
- Works for line sketches and for tonal or colour paintings.
- A board is ready in under ~30 s for a typical image.
- Board is pleasant to step through: previous / next / play, compare with final.

## Non-goals (MVP)
- Video input, or recovering the artist's real stroke order.
- Accounts, cloud storage, sharing links (boards live in the browser's local storage).
- Teaching feedback on the user's own attempt (no "upload your drawing, we grade it").
- Native mobile apps (the web app should still work on a phone).

## Anti-goals
- Stages that drift from the final image or don't add up.
- Generic, interchangeable guidance text.
- An AI call per stage (cost and drift).

## Approaches considered
- **A. AI draws each stage.** Looks like a real tutorial, but stages drift, are slow, and cost one call per step.
- **B. Algorithmic breakdown only.** Consistent and cheap, but mechanical, with no construction shapes or tailored guidance.
- **C. Hybrid (chosen).** A vision model writes the plan and guidance, code renders the stages. Consistency of B, tutorial quality of A, one AI call per image.

## Design

### Stack (my calls)
- **Next.js + TypeScript** for the app and a thin API layer. The API layer only holds secrets and proxies AI calls.
- **Stage rendering in the browser** (canvas plus OpenCV.js/WASM). No separate image service to run. Images are downscaled to ~1024 px on the long side first.
- **Vision model** (Claude, `claude-sonnet-5-5`) for the stage plan, with structured JSON output.
- **Image generation** behind a small provider adapter (provider and cost to be picked at build time, see open items).

### Pipeline
1. **Normalise**: resize, detect whether the image is line art, tonal, or colour.
2. **Layer extraction** (code), coarse to fine:
   - *Shapes*: heavy blur plus threshold or k-means regions, giving big masses.
   - *Main outlines*: Canny on a blurred image, high threshold, long contours kept.
   - *Detail lines*: Canny, low threshold, short contours kept.
   - *Tone*: posterised grey levels, light to dark.
   - *Colour* (paintings): k-means palette, one layer per colour group.
3. **Plan** (one vision call): input is the downscaled image plus the layer previews. Output is 4 to 8 stages, each with a title, guidance text, which layers it adds, an optional focus region (normalised bounding box), and optional construction shapes (ellipses, lines, rectangles, normalised coordinates).
4. **Compose**: stage N is the cumulative composite of its layers over a blank page. The last stage is the final image. Construction shapes render as an SVG overlay on early stages only.
5. **Validate**: reject a plan whose layers don't cover the image or whose last stage differs from the final. Fall back to a default 5-stage plan with generic guidance, so the board never fails.

### Prompt path
- Prompt is rewritten server-side into a drawing-friendly instruction ("clean pencil sketch, white background, clear contours, single subject").
- Result goes into the normal pipeline. The user sees the final image first and can regenerate before the board is built.

### Board UI
- Large canvas with the current stage. The previous stage is ghosted and the newly added parts are highlighted.
- Filmstrip of all stages. Prev / next / auto-play.
- Guidance panel: stage title, text, focus-region highlight.
- Compare slider against the final image.
- Export: PNG contact sheet and PDF (one stage per page, with guidance).

### Data
- Board = original image, stage images, plan JSON. Stored in local storage / IndexedDB.

## Milestones
1. Pipeline on fixed sample images, with no AI: layers and cumulative stages.
2. Board UI over those stages.
3. Vision-model plan and guidance, with validation and fallback.
4. Prompt path with image generation.
5. Export, polish, error states, mobile layout.

## Constraints and risks
- Image generation costs money per image and needs an API key. Keys stay server-side.
- Uploaded art may be someone else's work. Show a short notice, don't store images server-side.
- Hard cases: very busy photos, tiny or low-contrast images. The fallback plan covers the failures.

## Open items for the builder
- Pick the image-generation provider and set a per-user rate limit.
- Tune layer thresholds on a set of ~20 sample images (sketch, portrait, landscape, painting).
- Decide the final stage-count range after seeing real output (starting at 4 to 8).
