export type Raster = { width: number; height: number; data: Uint8ClampedArray };

export type Mode = "line" | "tonal" | "colour";

export type BoardErrorCode =
  | "blank-image"
  | "too-small"
  | "bad-file"
  | "generation-failed"
  | "rate-limited";

const DEFAULT_MESSAGES: Record<BoardErrorCode, string> = {
  "blank-image": "That image doesn't have enough detail to build steps. Try one with clearer lines.",
  "too-small": "That image is too small. Use one at least 64 px on each side.",
  "bad-file": "That file isn't an image we can read.",
  "generation-failed": "Couldn't generate a drawing. Try again.",
  "rate-limited": "You've reached the hourly limit. Try again later.",
};

export class BoardError extends Error {
  code: BoardErrorCode;
  constructor(code: BoardErrorCode, message?: string) {
    super(message ?? DEFAULT_MESSAGES[code]);
    this.name = "BoardError";
    this.code = code;
  }
}

export type LayerKind = "shapes" | "outlines" | "detail" | "tone" | "colour" | "remainder";

/** One drawable layer. `pixels` is RGBA with alpha 0 wherever the layer draws nothing. */
export type Layer = { id: string; kind: LayerKind; pixels: Raster };
