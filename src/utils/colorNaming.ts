export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface Lab {
  l: number;
  a: number;
  b: number;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Convert sRGB (0-255) to CIE Lab for perceptual color clustering.
 */
export function rgbToLab(r: number, g: number, b: number): Lab {
  let sr = r / 255;
  let sg = g / 255;
  let sb = b / 255;

  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  // D65 reference white
  const x = (sr * 0.4124564 + sg * 0.3575761 + sb * 0.1804375) / 0.95047;
  const y = (sr * 0.2126729 + sg * 0.7151522 + sb * 0.072175) / 1.0;
  const z = (sr * 0.0193339 + sg * 0.119192 + sb * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function labDistanceSq(c1: Lab, c2: Lab): number {
  const dl = c1.l - c2.l;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return dl * dl + da * da + db * db;
}

/**
 * Returns dark or light ink hex for high-contrast text on top of a swatch.
 */
export function getContrastTextColor(r: number, g: number, b: number): string {
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

function rgbToHsl(r: number, g: number, b: number): {h: number; s: number; l: number} {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return {h: 0, s: 0, l: l * 100};
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    case bn:
      h = (rn - gn) / d + 4;
      break;
  }
  h /= 6;

  return {h: h * 360, s: s * 100, l: l * 100};
}

/**
 * Produces a clear, kid-friendly Hebrew color name from RGB values.
 */
export function getHebrewColorName(r: number, g: number, b: number): string {
  const {h, s, l} = rgbToHsl(r, g, b);

  if (l >= 91) return 'לבן';
  if (l <= 13) return 'שחור';
  if (s <= 14) {
    if (l >= 70) return 'אפור בהיר';
    if (l <= 34) return 'אפור כהה';
    return 'אפור';
  }

  // Cream / beige / warm off-white
  if (l >= 82 && h >= 25 && h <= 65 && s <= 55) {
    return 'שמנת';
  }

  // Browns (warm orange/yellow hues with darker lightness or muted saturation)
  if (h >= 12 && h <= 46 && (l <= 36 || (l <= 52 && s <= 52))) {
    return l <= 26 ? 'חום כהה' : 'חום';
  }
  if (h >= 15 && h <= 42 && l > 52 && l <= 75 && s <= 45) {
    return 'חום בהיר';
  }

  // Chromatic hues
  if (h < 14 || h >= 345) {
    if (l >= 70) return 'ורוד בהיר';
    if (l <= 32) return 'בורדו';
    return 'אדום';
  }
  if (h < 42) {
    if (l >= 72) return 'אפרסק';
    return 'כתום';
  }
  if (h < 68) {
    if (l >= 76) return 'צהוב בהיר';
    if (l <= 40) return 'זהב כהה';
    return 'צהוב';
  }
  if (h < 95) {
    return 'ירוק ליים';
  }
  if (h < 155) {
    if (l >= 66) return 'ירוק בהיר';
    if (l <= 30) return 'ירוק כהה';
    return 'ירוק';
  }
  if (h < 192) {
    if (l >= 70) return 'תכלת';
    return 'טורקיז';
  }
  if (h < 250) {
    if (l >= 68) return 'תכלת';
    if (l <= 30) return 'כחול כהה';
    return 'כחול';
  }
  if (h < 292) {
    if (l >= 68) return 'סגול בהיר';
    if (l <= 30) return 'סגול כהה';
    return 'סגול';
  }
  // 292..345
  if (l >= 68) return 'ורוד בהיר';
  if (l <= 34) return 'סגול ורוד';
  return 'ורוד';
}
