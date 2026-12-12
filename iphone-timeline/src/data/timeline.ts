/**
 * EDITABLE TIMELINE DATA — everything shown in the video lives here.
 * Change text, add/remove entries, or tweak the title; the composition
 * re-times itself (duration is derived from the number of entries).
 *
 * One flagship per year. "Flagship" = the top model of that year's lineup
 * (the Pro from 2019 on). Names/years were checked against Apple's
 * launch announcements (Sept 2025 iPhone 17 Pro; Sept 9, 2026 iPhone 18 Pro).
 */

/** How the phone outline is drawn — this is the "evolution" in the animation. */
export type PhoneDesign =
  | "home-early" // 3:2 display, round home button (2007–2011)
  | "home-tall" // taller 16:9-ish display, home button (2012–2016)
  | "notch" // edge-to-edge, Face ID notch, no home button (2017–2021)
  | "island" // Dynamic Island pill (2022–2025)
  | "island-small"; // smaller Dynamic Island (2026)

export type PhoneEntry = {
  year: number;
  /** Full marketing name shown under the year. */
  model: string;
  /** Short label used when the timeline is zoomed out. */
  short: string;
  /** One key feature, fades up under the model name. */
  feature: string;
  design: PhoneDesign;
  /** Optional accent callout above the phone for design milestones. */
  milestone?: string;
};

export const phones: PhoneEntry[] = [
  { year: 2007, model: "iPhone", short: "iPhone", feature: "Multi-touch. No keyboard.", design: "home-early", milestone: "The one that started it" },
  { year: 2008, model: "iPhone 3G", short: "3G", feature: "3G data + the App Store", design: "home-early" },
  { year: 2009, model: "iPhone 3GS", short: "3GS", feature: "Faster, with video recording", design: "home-early" },
  { year: 2010, model: "iPhone 4", short: "4", feature: "Retina display", design: "home-early" },
  { year: 2011, model: "iPhone 4S", short: "4S", feature: "Siri arrives", design: "home-early" },
  { year: 2012, model: "iPhone 5", short: "5", feature: "Taller 4-inch screen + LTE", design: "home-tall" },
  { year: 2013, model: "iPhone 5s", short: "5s", feature: "Touch ID + 64-bit A7 chip", design: "home-tall" },
  { year: 2014, model: "iPhone 6 / 6 Plus", short: "6", feature: "Bigger displays + Apple Pay", design: "home-tall" },
  { year: 2015, model: "iPhone 6s", short: "6s", feature: "3D Touch", design: "home-tall" },
  { year: 2016, model: "iPhone 7", short: "7", feature: "Water resistance", design: "home-tall" },
  { year: 2017, model: "iPhone X", short: "X", feature: "Face ID + edge-to-edge OLED", design: "notch", milestone: "Goodbye, home button" },
  { year: 2018, model: "iPhone XS", short: "XS", feature: "A12 Bionic, first 7nm chip", design: "notch" },
  { year: 2019, model: "iPhone 11 Pro", short: "11 Pro", feature: "Triple-camera system", design: "notch" },
  { year: 2020, model: "iPhone 12 Pro", short: "12 Pro", feature: "5G + MagSafe", design: "notch" },
  { year: 2021, model: "iPhone 13 Pro", short: "13 Pro", feature: "120Hz ProMotion display", design: "notch" },
  { year: 2022, model: "iPhone 14 Pro", short: "14 Pro", feature: "48MP camera", design: "island", milestone: "Hello, Dynamic Island" },
  { year: 2023, model: "iPhone 15 Pro", short: "15 Pro", feature: "Titanium, USB-C, Action button", design: "island" },
  { year: 2024, model: "iPhone 16 Pro", short: "16 Pro", feature: "Camera Control + Apple Intelligence", design: "island" },
  { year: 2025, model: "iPhone 17 Pro", short: "17 Pro", feature: "A19 Pro + vapor-chamber cooling", design: "island" },
  { year: 2026, model: "iPhone 18 Pro", short: "18 Pro", feature: "A20 Pro (2nm) + smaller Dynamic Island", design: "island-small", milestone: "The island shrinks" },
];

/** Title card shown at the very end. */
export const titleCard = {
  eyebrow: "EVERY FLAGSHIP",
  title: "iPhone",
  range: "2007 – 2026",
  subtitle: "Twenty years, one idea: a better screen in your hand.",
};

/** Header shown in the corner while the camera pans. */
export const hud = "iPhone · The flagship timeline";

/** Theme — swap colours here. */
export const theme = {
  bg: "#06070b",
  bgGlow: "#0b1530",
  text: "#f5f7fb",
  muted: "#7d8597",
  accent: "#2f8bff",
  font: `"Inter", "SF Pro Display", -apple-system, "Helvetica Neue", Arial, sans-serif`,
};
