import React from "react";
import type { PhoneDesign } from "./data/timeline";
import { theme } from "./data/timeline";

type Spec = {
  w: number;
  h: number;
  r: number; // body corner radius
  top: number; // bezel sizes
  bottom: number;
  side: number;
  sr: number; // screen corner radius
  home?: { r: number };
  notch?: { w: number; h: number };
  island?: { w: number; h: number; y: number };
};

const SPECS: Record<PhoneDesign, Spec> = {
  "home-early": { w: 128, h: 250, r: 24, top: 46, bottom: 58, side: 9, sr: 4, home: { r: 17 } },
  "home-tall": { w: 132, h: 292, r: 28, top: 44, bottom: 46, side: 8, sr: 3, home: { r: 15 } },
  notch: { w: 142, h: 304, r: 36, top: 8, bottom: 8, side: 8, sr: 28, notch: { w: 60, h: 18 } },
  island: { w: 142, h: 304, r: 36, top: 8, bottom: 8, side: 8, sr: 28, island: { w: 46, h: 14, y: 14 } },
  "island-small": { w: 142, h: 304, r: 36, top: 8, bottom: 8, side: 8, sr: 28, island: { w: 34, h: 11, y: 14 } },
};

export const PHONE_BOX = { w: 200, h: 340 };

/** Draw-on props: pathLength=1 so progress maps straight to dashoffset. */
const draw = (p: number) => ({
  pathLength: 1,
  strokeDasharray: "1 1",
  strokeDashoffset: 1 - p,
  opacity: p > 0.001 ? 1 : 0,
});

type Props = {
  design: PhoneDesign;
  /** Draw progress 0..1 for body, screen and the identifying detail. */
  body: number;
  screen: number;
  detail: number;
  /** Stroke width multiplier (thicker when zoomed out). */
  sw: number;
};

export const PhoneOutline: React.FC<Props> = ({ design, body, screen, detail, sw }) => {
  const s = SPECS[design];
  const cx = PHONE_BOX.w / 2;
  const x0 = cx - s.w / 2;
  const y0 = PHONE_BOX.h - 6 - s.h; // bottom-anchored

  const sx = x0 + s.side;
  const sy = y0 + s.top;
  const sw_ = s.w - s.side * 2;
  const sh = s.h - s.top - s.bottom;
  const sr = s.sr;

  // Screen outline; for a notch the outline dips around it.
  let screenD: string;
  if (s.notch) {
    const { w, h } = s.notch;
    const nr = 9;
    screenD =
      `M ${sx + sr} ${sy} H ${cx - w / 2} V ${sy + h - nr} Q ${cx - w / 2} ${sy + h} ${cx - w / 2 + nr} ${sy + h} ` +
      `H ${cx + w / 2 - nr} Q ${cx + w / 2} ${sy + h} ${cx + w / 2} ${sy + h - nr} V ${sy} ` +
      `H ${sx + sw_ - sr} Q ${sx + sw_} ${sy} ${sx + sw_} ${sy + sr} V ${sy + sh - sr} ` +
      `Q ${sx + sw_} ${sy + sh} ${sx + sw_ - sr} ${sy + sh} H ${sx + sr} Q ${sx} ${sy + sh} ${sx} ${sy + sh - sr} ` +
      `V ${sy + sr} Q ${sx} ${sy} ${sx + sr} ${sy} Z`;
  } else {
    screenD =
      `M ${sx + sr} ${sy} H ${sx + sw_ - sr} Q ${sx + sw_} ${sy} ${sx + sw_} ${sy + sr} V ${sy + sh - sr} ` +
      `Q ${sx + sw_} ${sy + sh} ${sx + sw_ - sr} ${sy + sh} H ${sx + sr} Q ${sx} ${sy + sh} ${sx} ${sy + sh - sr} ` +
      `V ${sy + sr} Q ${sx} ${sy} ${sx + sr} ${sy} Z`;
  }

  let notchD = "";
  if (s.notch) {
    const { w, h } = s.notch;
    const nr = 9;
    notchD =
      `M ${cx - w / 2} ${sy} V ${sy + h - nr} Q ${cx - w / 2} ${sy + h} ${cx - w / 2 + nr} ${sy + h} ` +
      `H ${cx + w / 2 - nr} Q ${cx + w / 2} ${sy + h} ${cx + w / 2} ${sy + h - nr} V ${sy}`;
  }

  const stroke = 3 * sw;
  const accentStroke = 3.4 * sw;
  const glow = detail > 0.95;

  return (
    <svg
      width={PHONE_BOX.w}
      height={PHONE_BOX.h}
      viewBox={`0 0 ${PHONE_BOX.w} ${PHONE_BOX.h}`}
      style={{ overflow: "visible", display: "block" }}
    >
      {/* body */}
      <rect
        x={x0}
        y={y0}
        width={s.w}
        height={s.h}
        rx={s.r}
        fill="none"
        stroke={theme.text}
        strokeWidth={stroke}
        {...draw(body)}
      />
      {/* screen */}
      <path
        d={screenD}
        fill={`rgba(255,255,255,${0.035 * screen})`}
        stroke={theme.text}
        strokeOpacity={0.55}
        strokeWidth={stroke * 0.7}
        {...draw(screen)}
      />

      {/* identifying detail, in accent blue */}
      {s.home && (
        <>
          <circle
            cx={cx}
            cy={y0 + s.h - s.bottom / 2}
            r={s.home.r}
            fill={glow ? `${theme.accent}22` : "none"}
            stroke={theme.accent}
            strokeWidth={accentStroke}
            {...draw(detail)}
          />
          <line
            x1={cx - 16}
            x2={cx + 16}
            y1={y0 + s.top / 2}
            y2={y0 + s.top / 2}
            stroke={theme.text}
            strokeOpacity={0.55}
            strokeWidth={stroke}
            strokeLinecap="round"
            {...draw(detail)}
          />
        </>
      )}
      {s.notch && (
        <path
          d={notchD}
          fill="none"
          stroke={theme.accent}
          strokeWidth={accentStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...draw(detail)}
        />
      )}
      {s.island && (
        <rect
          x={cx - s.island.w / 2}
          y={sy + s.island.y - 6}
          width={s.island.w}
          height={s.island.h}
          rx={s.island.h / 2}
          fill={glow ? `${theme.accent}33` : "none"}
          stroke={theme.accent}
          strokeWidth={accentStroke}
          {...draw(detail)}
        />
      )}
    </svg>
  );
};
