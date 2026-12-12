import React from "react";
import {
  AbsoluteFill,
  interpolate,
  interpolateColors,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { hud, phones, theme, titleCard, type PhoneEntry } from "./data/timeline";
import { PHONE_BOX, PhoneOutline } from "./PhoneOutline";
import {
  AXIS_Y,
  GAP,
  HEIGHT,
  INTRO,
  N,
  STEP,
  TITLE0,
  WIDTH,
  camera,
  clamp01,
  easeOut,
  xOf,
} from "./timing";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const PHONE_BOTTOM = AXIS_Y - 84; // phone sits above the axis

/* ------------------------------------------------------------------ */
/* One year on the timeline                                             */
/* ------------------------------------------------------------------ */
const Entry: React.FC<{
  p: PhoneEntry;
  i: number;
  frame: number;
  camIdx: number;
  ov: number;
}> = ({ p, i, frame, camIdx, ov }) => {
  const { fps } = useVideoConfig();
  const start = INTRO + i * STEP + 6;
  const local = frame - start;
  const l = Math.max(0, local);

  // Marker springs in.
  const pop = spring({ frame: l, fps, config: { damping: 11, stiffness: 150, mass: 0.7 } });
  // Text springs / fades up.
  const rise = (delay: number, dur = 16) =>
    easeOut(clamp01((local - delay) / dur));
  const yearIn = spring({ frame: Math.max(0, local - 3), fps, config: { damping: 14, stiffness: 120 } });

  // Spotlight: entries near the camera are bright, far ones recede.
  const d = Math.abs(i - camIdx);
  const spot = interpolate(d, [0, 1, 3], [1, 0.8, 0.22], {
    extrapolateRight: "clamp",
  });
  const opacity = lerp(spot, 1, ov);

  const age = local / STEP;
  const markerColor = interpolateColors(age, [0.5, 1.3], [theme.accent, "#c8d0df"]);

  // Zoomed-out: bigger markers, bigger year, short model name only.
  const markBoost = lerp(1, 3, ov);
  const textBoost = lerp(1, 2.1, ov);
  const strokeBoost = lerp(1, 3.2, ov);

  const ringT = clamp01(local / 28);
  const phoneIn = easeOut(clamp01((local - 2) / 20));

  const stemLen = (AXIS_Y - 14 * markBoost) - PHONE_BOTTOM;

  return (
    <div style={{ position: "absolute", left: xOf(i) - GAP / 2, top: 0, width: GAP, height: HEIGHT * 2, opacity }}>
      {/* milestone callout */}
      {p.milestone && (
        <div
          style={{
            position: "absolute",
            left: 0,
            width: GAP,
            top: PHONE_BOTTOM - PHONE_BOX.h - 62,
            textAlign: "center",
            opacity: rise(30) * (1 - ov),
            transform: `translateY(${(1 - rise(30)) * 18}px)`,
          }}
        >
          <span
            style={{
              display: "inline-block",
              padding: "8px 18px",
              borderRadius: 999,
              border: `2px solid ${theme.accent}`,
              color: theme.accent,
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: 0.4,
              background: `${theme.accent}14`,
            }}
          >
            {p.milestone}
          </span>
        </div>
      )}

      {/* phone outline */}
      <div
        style={{
          position: "absolute",
          left: (GAP - PHONE_BOX.w) / 2,
          top: PHONE_BOTTOM - PHONE_BOX.h,
          opacity: phoneIn > 0 ? 1 : 0,
          transform: `translateY(${(1 - phoneIn) * 24}px)`,
        }}
      >
        <PhoneOutline
          design={p.design}
          body={easeOut(clamp01((local - 4) / 22))}
          screen={easeOut(clamp01((local - 14) / 20))}
          detail={easeOut(clamp01((local - 26) / 14))}
          sw={strokeBoost}
        />
      </div>

      {/* stem + marker + pulse ring */}
      <div
        style={{
          position: "absolute",
          left: GAP / 2 - 1.5 * strokeBoost,
          top: PHONE_BOTTOM + 6,
          width: 3 * strokeBoost,
          height: Math.max(0, stemLen - 6) * pop,
          background: `linear-gradient(${theme.muted}00, ${theme.muted})`,
          opacity: 0.6,
        }}
      />
      <svg
        width={GAP}
        height={160}
        viewBox={`0 0 ${GAP} 160`}
        style={{ position: "absolute", left: 0, top: AXIS_Y - 80, overflow: "visible" }}
      >
        <circle
          cx={GAP / 2}
          cy={80}
          r={lerp(14, 58, ringT) * markBoost}
          fill="none"
          stroke={theme.accent}
          strokeWidth={2.5 * markBoost}
          opacity={(1 - ringT) * 0.7 * (local > 0 ? 1 : 0)}
        />
        <circle
          cx={GAP / 2}
          cy={80}
          r={14 * pop * markBoost}
          fill={markerColor}
          stroke={theme.bg}
          strokeWidth={5 * markBoost}
        />
      </svg>

      {/* text block */}
      <div
        style={{
          position: "absolute",
          left: 0,
          width: GAP,
          top: AXIS_Y + 34,
          textAlign: "center",
          transform: `scale(${textBoost})`,
          transformOrigin: "50% 0",
        }}
      >
        <div
          style={{
            fontSize: 78,
            fontWeight: 700,
            letterSpacing: -2.5,
            lineHeight: 1,
            color: theme.text,
            opacity: yearIn,
            transform: `scale(${lerp(0.7, 1, yearIn) * lerp(1, 0.68, ov)})`,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {p.year}
        </div>
        <div style={{ position: "relative", height: 56, marginTop: 14 }}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              fontSize: 40,
              fontWeight: 600,
              letterSpacing: -0.5,
              color: theme.accent,
              opacity: rise(9) * (1 - ov),
              transform: `translateY(${(1 - rise(9)) * 26}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {p.model}
          </div>
          <div
            style={{
              position: "absolute",
              inset: 0,
              fontSize: 36,
              fontWeight: 600,
              color: theme.accent,
              opacity: ov,
              whiteSpace: "nowrap",
            }}
          >
            {p.short}
          </div>
        </div>
        <div
          style={{
            margin: "6px auto 0",
            maxWidth: 340,
            fontSize: 27,
            lineHeight: 1.3,
            fontWeight: 400,
            color: theme.muted,
            opacity: rise(19) * (1 - ov),
            transform: `translateY(${(1 - rise(19)) * 26}px)`,
          }}
        >
          {p.feature}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Era brackets shown in the zoomed-out view                           */
/* ------------------------------------------------------------------ */
const family = (d: PhoneEntry["design"]) =>
  d.startsWith("home") ? "Home button" : d.startsWith("island") ? "Dynamic Island" : "Notch";

const eras = (() => {
  const out: { label: string; from: number; to: number }[] = [];
  phones.forEach((p, i) => {
    const label = family(p.design);
    const last = out[out.length - 1];
    if (last && last.label === label) last.to = i;
    else out.push({ label, from: i, to: i });
  });
  return out;
})();

const Eras: React.FC<{ ov: number }> = ({ ov }) => {
  const t = easeOut(clamp01((ov - 0.55) / 0.45));
  return (
    <>
      {eras.map((e, k) => {
        const left = xOf(e.from) - GAP / 2 + 14;
        const width = (e.to - e.from + 1) * GAP - 28;
        return (
          <div
            key={e.label}
            style={{
              position: "absolute",
              left,
              top: AXIS_Y + 330,
              width,
              opacity: t,
              transform: `translateY(${(1 - t) * 30}px)`,
            }}
          >
            <div
              style={{
                height: 22,
                borderRadius: 11,
                background: `linear-gradient(90deg, ${theme.accent}, ${theme.accent}${k === eras.length - 1 ? "ff" : "99"})`,
                transformOrigin: "0 50%",
                transform: `scaleX(${t})`,
              }}
            />
            <div style={{ marginTop: 26, textAlign: "center", color: theme.text, fontSize: 112, fontWeight: 700, letterSpacing: -3 }}>
              {e.label}
            </div>
            <div style={{ textAlign: "center", color: theme.muted, fontSize: 64, fontWeight: 400 }}>
              {phones[e.from].year}–{phones[e.to].year}
            </div>
          </div>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */
export const IPhoneTimeline: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cam = camera(frame);

  const x0 = xOf(0);
  const xN = xOf(N - 1);
  const axisFrom = x0 - GAP * 1.2;
  const axisTo = xN + GAP * 1.2;

  // Accent progress line follows the camera.
  const litTo = Math.max(x0, xOf(Math.min(cam.idx, N - 1)));

  // Intro headline.
  const introIn = easeOut(clamp01(frame / 22));
  const introOut = clamp01((frame - 40) / 16);

  // HUD.
  const hudOpacity = clamp01((frame - 50) / 20) * (1 - clamp01(cam.z * 2));

  // Title card.
  const tl = frame - TITLE0;
  const tIn = (delay: number) =>
    spring({ frame: Math.max(0, tl - delay), fps, config: { damping: 16, stiffness: 90 } });
  const titleVeil = easeOut(clamp01(tl / 24));

  // Background glow drifts slowly with the camera (parallax).
  const bgX = 50 - cam.cx * 0.004;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1400px 800px at ${bgX}% 60%, ${theme.bgGlow} 0%, ${theme.bg} 70%)`,
        fontFamily: theme.font,
        color: theme.text,
        overflow: "hidden",
      }}
    >
      {/* World, moved by the camera */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: WIDTH,
          height: HEIGHT,
          transformOrigin: "0 0",
          transform: `translate(${WIDTH / 2}px, ${HEIGHT / 2}px) scale(${cam.scale}) translate(${-cam.cx}px, ${-cam.cy}px)`,
          opacity: lerp(1, 0.07, titleVeil),
        }}
      >
        {/* axis */}
        <div
          style={{
            position: "absolute",
            left: axisFrom,
            width: axisTo - axisFrom,
            top: AXIS_Y - 1.5 * lerp(1, 3.2, cam.z),
            height: 3 * lerp(1, 3.2, cam.z),
            background: `linear-gradient(90deg, transparent, ${theme.muted}66 12%, ${theme.muted}66 88%, transparent)`,
            opacity: clamp01(frame / 30),
          }}
        />
        <div
          style={{
            position: "absolute",
            left: axisFrom,
            width: Math.max(0, litTo - axisFrom),
            top: AXIS_Y - 2 * lerp(1, 3.2, cam.z),
            height: 4 * lerp(1, 3.2, cam.z),
            background: `linear-gradient(90deg, transparent, ${theme.accent} 25%)`,
            boxShadow: `0 0 24px ${theme.accent}88`,
          }}
        />

        {phones.map((p, i) => (
          <Entry key={p.year + p.model} p={p} i={i} frame={frame} camIdx={cam.idx} ov={cam.z} />
        ))}
        <Eras ov={cam.z} />
      </div>

      {/* Intro headline */}
      {frame < INTRO + 10 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <div style={{ opacity: introIn * (1 - introOut), transform: `translateY(${(1 - introIn) * 30 - introOut * 20}px)` }}>
            <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: -3.5 }}>Every flagship iPhone.</div>
            <div style={{ fontSize: 48, fontWeight: 500, color: theme.accent, marginTop: 14, letterSpacing: 1 }}>
              {phones[0].year} → {phones[N - 1].year}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {/* HUD */}
      <div
        style={{
          position: "absolute",
          left: 80,
          top: 64,
          fontSize: 26,
          fontWeight: 500,
          letterSpacing: 1,
          color: theme.muted,
          opacity: hudOpacity,
        }}
      >
        <span style={{ color: theme.accent }}>●</span>&nbsp;&nbsp;{hud}
      </div>

      {/* Title card */}
      {tl > -1 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <div
            style={{
              fontSize: 28,
              fontWeight: 600,
              letterSpacing: 10,
              color: theme.accent,
              opacity: tIn(0),
              transform: `translateY(${(1 - tIn(0)) * 24}px)`,
            }}
          >
            {titleCard.eyebrow}
          </div>
          <div
            style={{
              fontSize: 260,
              fontWeight: 700,
              letterSpacing: -9,
              lineHeight: 1.05,
              marginTop: 8,
              opacity: tIn(6),
              transform: `scale(${lerp(0.9, 1, tIn(6))})`,
            }}
          >
            {titleCard.title}
          </div>
          <div
            style={{
              fontSize: 64,
              fontWeight: 500,
              color: theme.text,
              opacity: tIn(14),
              transform: `translateY(${(1 - tIn(14)) * 24}px)`,
              letterSpacing: 2,
            }}
          >
            {titleCard.range}
          </div>
          <div
            style={{
              fontSize: 30,
              color: theme.muted,
              marginTop: 26,
              opacity: tIn(22),
              transform: `translateY(${(1 - tIn(22)) * 24}px)`,
            }}
          >
            {titleCard.subtitle}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
