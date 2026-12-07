// Room colours: each room brings its own accent (header, primary buttons, current page). White text sits on it,
// so the accent is darkened until white text on it reaches WCAG AA contrast (4.5:1); the room keeps its hue.
export const DEFAULT_ACCENT = "#326ce5";
const HEX = /^#[0-9a-f]{6}$/i;

const channel = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const toHex = rgb => "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

// The colour itself when white text already reads on it; otherwise the same hue, darkened just enough.
export function readableAccent(color, min = 4.5) {
  if (!HEX.test(color || "")) return DEFAULT_ACCENT;
  const hex = color.toLowerCase();
  if (contrast(hex, "#ffffff") >= min) return hex;
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  for (let f = 0.95; f > 0; f -= 0.05) {
    const out = toHex(rgb.map(v => v * f));
    if (contrast(out, "#ffffff") >= min) return out;
  }
  return DEFAULT_ACCENT;
}
