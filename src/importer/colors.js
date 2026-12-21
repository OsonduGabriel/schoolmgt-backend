// Colour helpers for the Excel importer: theme colours, tints, ARGB values.

const THEME_ORDER = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
const SCHEME_ALIASES = { bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" };

const DEFAULT_THEME = {
  dk1: "000000", lt1: "FFFFFF", dk2: "44546A", lt2: "E7E6E6",
  accent1: "4472C4", accent2: "ED7D31", accent3: "A5A5A5", accent4: "FFC000", accent5: "5B9BD5", accent6: "70AD47",
  hlink: "0563C1", folHlink: "954F72",
};

// Reads the 12 theme colours out of xl/theme/theme1.xml (a string); falls back to the Office palette.
export function parseTheme(xml) {
  const theme = { ...DEFAULT_THEME };
  if (!xml) return theme;
  for (const name of Object.keys(DEFAULT_THEME)) {
    const m = new RegExp(`<a:${name}>\\s*<a:(?:srgbClr val|sysClr[^>]*lastClr)="([0-9A-Fa-f]{6})"`).exec(xml);
    if (m) theme[name] = m[1].toUpperCase();
  }
  return theme;
}

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

// Excel "tint": negative darkens, positive lightens (applied to the HSL luminance)
export function applyTint(hex, tint) {
  if (!tint) return hex;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const [h, s, l] = rgbToHsl(r, g, b);
  const l2 = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint;
  const [r2, g2, b2] = hslToRgb(h, s, Math.max(0, Math.min(1, l2)));
  return [r2, g2, b2].map((v) => clamp(v).toString(16).padStart(2, "0")).join("").toUpperCase();
}

// An ExcelJS colour ({argb} | {theme, tint} | {indexed}) -> "#RRGGBB" or null
export function resolveColor(color, theme = DEFAULT_THEME) {
  if (!color) return null;
  if (color.argb) {
    const hex = String(color.argb).slice(-6).toUpperCase();
    return /^[0-9A-F]{6}$/.test(hex) ? `#${hex}` : null;
  }
  if (typeof color.theme === "number") {
    const name = THEME_ORDER[color.theme];
    const base = name ? theme[name] : null;
    return base ? `#${applyTint(base, color.tint || 0)}` : null;
  }
  return null;
}

// A DrawingML colour node (already parsed to an object) -> "#RRGGBB" or null
export function resolveDrawingColor(node, theme = DEFAULT_THEME) {
  if (!node || typeof node !== "object") return null;
  if (node.srgbClr) {
    const v = node.srgbClr["@_val"];
    return v ? `#${String(v).toUpperCase()}` : null;
  }
  if (node.schemeClr) {
    const raw = node.schemeClr["@_val"];
    const name = SCHEME_ALIASES[raw] || raw;
    const base = theme[name];
    if (!base) return null;
    const lumMod = node.schemeClr.lumMod ? Number(node.schemeClr.lumMod["@_val"]) / 100000 : 1;
    const lumOff = node.schemeClr.lumOff ? Number(node.schemeClr.lumOff["@_val"]) / 100000 : 0;
    if (lumMod === 1 && lumOff === 0) return `#${base}`;
    const r = parseInt(base.slice(0, 2), 16);
    const g = parseInt(base.slice(2, 4), 16);
    const b = parseInt(base.slice(4, 6), 16);
    const [h, s, l] = rgbToHsl(r, g, b);
    const [r2, g2, b2] = hslToRgb(h, s, Math.max(0, Math.min(1, l * lumMod + lumOff)));
    return `#${[r2, g2, b2].map((v) => clamp(v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }
  if (node.sysClr) {
    const v = node.sysClr["@_lastClr"];
    return v ? `#${String(v).toUpperCase()}` : null;
  }
  return null;
}

export const isWhite = (hex) => !hex || hex.toUpperCase() === "#FFFFFF";
