import { Easing, interpolate } from "remotion";
import { phones } from "./data/timeline";

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const N = phones.length;

/** World layout (px at camera scale 1). */
export const GAP = 400; // horizontal distance between years
export const AXIS_Y = 640; // y of the timeline axis in the world

/** Timing (frames). With 20 entries: 60 + 20*45 + 120 + 120 = 1200 = 40s. */
export const INTRO = 60;
export const STEP = 45; // time spent on each phone
export const OVERVIEW = 120; // zoom-out + hold
export const TITLE = 120; // title card
export const MOVE = 0.55; // fraction of a step spent panning

export const OV0 = INTRO + N * STEP;
export const TITLE0 = OV0 + OVERVIEW;
export const DURATION = TITLE0 + TITLE;

export const xOf = (i: number) => i * GAP;

export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Fractional index of the entry the camera is centred on. */
export function camIndex(frame: number): number {
  const t = (frame - INTRO) / STEP;
  if (t < 0) return -1;
  const i = Math.floor(t);
  const m = easeInOut(clamp01((t - i) / MOVE));
  return Math.min(i - 1 + m, N - 1);
}

/** 0 → 1 while the camera zooms out to show the full timeline. */
export function overviewProgress(frame: number): number {
  return easeInOut(
    interpolate(frame, [OV0, OV0 + OVERVIEW * 0.8], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }),
  );
}

/** Camera transform for a frame. */
export function camera(frame: number) {
  const idx = camIndex(frame);
  const z = overviewProgress(frame);

  const spanW = (N - 1) * GAP + 560;
  const fit = Math.min(1, (WIDTH - 160) / spanW);

  const focusX = xOf(idx);
  const midX = xOf((N - 1) / 2);
  const cx = focusX + (midX - focusX) * z;
  const cy = 540 + (690 - 540) * z;
  const scale = Math.exp(Math.log(fit) * z);
  return { idx, z, cx, cy, scale };
}
