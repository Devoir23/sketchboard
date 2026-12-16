import { load } from "./opencv-shim";

// OpenCV.js ships no useful types; the loader hands back the runtime object.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CV = any;

let loading: Promise<CV> | undefined;

async function init(): Promise<CV> {
  // The package export is a promise (node) or the runtime object (browser build).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let cv: any = load();
  if (typeof cv.then === "function") cv = await cv;
  else if (!cv.Mat) await new Promise<void>((res) => { cv.onRuntimeInitialized = () => res(); });
  return cv;
}

/** Loads OpenCV.js once and resolves when its WASM runtime is ready. */
export function getCv(): Promise<CV> {
  return (loading ??= init());
}
