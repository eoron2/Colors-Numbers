import {
  getContrastTextColor,
  getHebrewColorName,
  Lab,
  labDistanceSq,
  rgbToHex,
  rgbToLab,
} from './colorNaming';

export type DetailLevel = 'simple' | 'balanced' | 'detailed';

export interface PaletteColor {
  number: number; // 1-based display number (1..K)
  r: number;
  g: number;
  b: number;
  hex: string;
  textColor: string;
  name: string;
  pixelCount: number;
  regionCount: number;
}

export interface ColorRegion {
  id: number; // 0-based index
  colorNumber: number; // 1-based palette number
  area: number;
  labelX: number;
  labelY: number;
  maxRadius: number; // inscribed radius in processing pixels
  showLabel: boolean;
}

export interface PaintByNumbersResult {
  width: number;
  height: number;
  colorCount: number;
  detailLevel: DetailLevel;
  palette: PaletteColor[];
  regions: ColorRegion[];
  regionMap: Int32Array; // maps pixel index -> regionId
  colorMap: Uint8Array; // maps pixel index -> 1-based colorNumber
  sourcePixels: Uint8ClampedArray; // original scaled RGBA for reference preview
}

const DETAIL_SETTINGS: Record<
  DetailLevel,
  {maxDim: number; blurPasses: number; smoothPasses: number; minAreaRatio: number; minLabelRadius: number}
> = {
  simple: {
    maxDim: 560,
    blurPasses: 2,
    smoothPasses: 2,
    minAreaRatio: 0.0028,
    minLabelRadius: 3.0,
  },
  balanced: {
    maxDim: 660,
    blurPasses: 1,
    smoothPasses: 2,
    minAreaRatio: 0.0014,
    minLabelRadius: 2.4,
  },
  detailed: {
    maxDim: 760,
    blurPasses: 1,
    smoothPasses: 1,
    minAreaRatio: 0.0007,
    minLabelRadius: 2.0,
  },
};

/**
 * Fast separable box blur approximation of Gaussian smoothing on RGBA data.
 */
function smoothImageRGB(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  passes: number
): Uint8ClampedArray {
  let current = new Uint8ClampedArray(src);
  let next = new Uint8ClampedArray(src.length);

  for (let p = 0; p < passes; p++) {
    // Horizontal pass (radius 1)
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        const xm = x > 0 ? x - 1 : x;
        const xp = x < width - 1 ? x + 1 : x;
        const i0 = (rowOffset + xm) * 4;
        const i1 = (rowOffset + x) * 4;
        const i2 = (rowOffset + xp) * 4;
        next[i1] = (current[i0] + current[i1] * 2 + current[i2]) >> 2;
        next[i1 + 1] = (current[i0 + 1] + current[i1 + 1] * 2 + current[i2 + 1]) >> 2;
        next[i1 + 2] = (current[i0 + 2] + current[i1 + 2] * 2 + current[i2 + 2]) >> 2;
        next[i1 + 3] = 255;
      }
    }
    // Vertical pass (radius 1)
    for (let y = 0; y < height; y++) {
      const ym = y > 0 ? y - 1 : y;
      const yp = y < height - 1 ? y + 1 : y;
      for (let x = 0; x < width; x++) {
        const i0 = (ym * width + x) * 4;
        const i1 = (y * width + x) * 4;
        const i2 = (yp * width + x) * 4;
        current[i1] = (next[i0] + next[i1] * 2 + next[i2]) >> 2;
        current[i1 + 1] = (next[i0 + 1] + next[i1 + 1] * 2 + next[i2 + 1]) >> 2;
        current[i1 + 2] = (next[i0 + 2] + next[i1 + 2] * 2 + next[i2 + 2]) >> 2;
        current[i1 + 3] = 255;
      }
    }
  }

  return current;
}

/**
 * Deterministic K-Means++ initialization + clustering in CIE Lab space.
 */
function quantizeColorsLab(
  pixels: Uint8ClampedArray,
  pixelCount: number,
  k: number
): {assignments: Uint8Array; centroidsRGB: Array<{r: number; g: number; b: number}>} {
  // Sample pixels evenly for fast centroid learning (max ~12,000 samples)
  const sampleStep = Math.max(1, Math.floor(pixelCount / 12000));
  const samplesLab: Lab[] = [];
  const samplesRGB: Array<{r: number; g: number; b: number}> = [];

  for (let i = 0; i < pixelCount; i += sampleStep) {
    const idx = i * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];
    samplesRGB.push({r, g, b});
    samplesLab.push(rgbToLab(r, g, b));
  }

  const nSamples = samplesLab.length;
  const centroids: Lab[] = [];

  // Pick first centroid deterministically near median luminance / vivid sample
  centroids.push({...samplesLab[Math.floor(nSamples / 2)]});

  const minDists = new Float64Array(nSamples).fill(Infinity);

  // K-Means++ deterministic farthest-weighted pick
  for (let c = 1; c < k; c++) {
    let maxDist = -1;
    let bestIdx = 0;
    const prevCentroid = centroids[c - 1];

    for (let i = 0; i < nSamples; i++) {
      const d = labDistanceSq(samplesLab[i], prevCentroid);
      if (d < minDists[i]) {
        minDists[i] = d;
      }
      if (minDists[i] > maxDist) {
        maxDist = minDists[i];
        bestIdx = i;
      }
    }
    centroids.push({...samplesLab[bestIdx]});
  }

  // Run K-Means iterations on samples
  const sampleAssign = new Uint8Array(nSamples);
  const sumL = new Float64Array(k);
  const sumA = new Float64Array(k);
  const sumB = new Float64Array(k);
  const counts = new Int32Array(k);

  for (let iter = 0; iter < 16; iter++) {
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    counts.fill(0);
    let changed = 0;

    for (let i = 0; i < nSamples; i++) {
      const s = samplesLab[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = labDistanceSq(s, centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      if (sampleAssign[i] !== bestC) {
        sampleAssign[i] = bestC;
        changed++;
      }
      sumL[bestC] += s.l;
      sumA[bestC] += s.a;
      sumB[bestC] += s.b;
      counts[bestC]++;
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = {
          l: sumL[c] / counts[c],
          a: sumA[c] / counts[c],
          b: sumB[c] / counts[c],
        };
      }
    }

    if (iter > 3 && changed < nSamples * 0.002) break;
  }

  // Assign every pixel using quantized 5-bit RGB lookup cache for blazing speed
  const lut = new Int8Array(32 * 32 * 32).fill(-1);
  const assignments = new Uint8Array(pixelCount);
  const rgbSumR = new Float64Array(k);
  const rgbSumG = new Float64Array(k);
  const rgbSumB = new Float64Array(k);
  const rgbCount = new Int32Array(k);

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];

    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bestC = lut[key];
    if (bestC === -1) {
      const lab = rgbToLab(r, g, b);
      let bestD = Infinity;
      bestC = 0;
      for (let c = 0; c < k; c++) {
        const d = labDistanceSq(lab, centroids[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      lut[key] = bestC;
    }

    assignments[i] = bestC;
    rgbSumR[bestC] += r;
    rgbSumG[bestC] += g;
    rgbSumB[bestC] += b;
    rgbCount[bestC]++;
  }

  const centroidsRGB = Array.from({length: k}, (_, c) => {
    const count = rgbCount[c];
    if (count === 0) {
      return {r: 128, g: 128, b: 128};
    }
    return {
      r: Math.round(rgbSumR[c] / count),
      g: Math.round(rgbSumG[c] / count),
      b: Math.round(rgbSumB[c] / count),
    };
  });

  return {assignments, centroidsRGB};
}

/**
 * Spatial mode filter (3x3 neighborhood majority vote) to clean jagged boundaries.
 */
function applyModeFilter(
  labels: Uint8Array,
  width: number,
  height: number,
  k: number,
  passes: number
): Uint8Array {
  let current = new Uint8Array(labels);
  let next = new Uint8Array(labels.length);
  const freq = new Int32Array(k);

  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < height; y++) {
      const yMin = Math.max(0, y - 1);
      const yMax = Math.min(height - 1, y + 1);
      for (let x = 0; x < width; x++) {
        const xMin = Math.max(0, x - 1);
        const xMax = Math.min(width - 1, x + 1);
        freq.fill(0);

        for (let ny = yMin; ny <= yMax; ny++) {
          const row = ny * width;
          for (let nx = xMin; nx <= xMax; nx++) {
            freq[current[row + nx]]++;
          }
        }

        const centerLabel = current[y * width + x];
        let bestLabel = centerLabel;
        let bestCount = freq[centerLabel];
        for (let c = 0; c < k; c++) {
          if (freq[c] > bestCount) {
            bestCount = freq[c];
            bestLabel = c;
          }
        }
        next[y * width + x] = bestLabel;
      }
    }
    current.set(next);
  }

  return current;
}

/**
 * Connected-component labeling (4-connected) with flat typed-array queue.
 */
function findConnectedComponents(
  colorAssignments: Uint8Array,
  width: number,
  height: number
): {regionMap: Int32Array; regionColors: number[]; regionAreas: number[]} {
  const total = width * height;
  const regionMap = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  const regionColors: number[] = [];
  const regionAreas: number[] = [];

  let currentId = 0;

  for (let i = 0; i < total; i++) {
    if (regionMap[i] !== -1) continue;

    const targetColor = colorAssignments[i];
    regionMap[i] = currentId;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x > 0) {
        const left = idx - 1;
        if (regionMap[left] === -1 && colorAssignments[left] === targetColor) {
          regionMap[left] = currentId;
          queue[tail++] = left;
        }
      }
      if (x < width - 1) {
        const right = idx + 1;
        if (regionMap[right] === -1 && colorAssignments[right] === targetColor) {
          regionMap[right] = currentId;
          queue[tail++] = right;
        }
      }
      if (y > 0) {
        const up = idx - width;
        if (regionMap[up] === -1 && colorAssignments[up] === targetColor) {
          regionMap[up] = currentId;
          queue[tail++] = up;
        }
      }
      if (y < height - 1) {
        const down = idx + width;
        if (regionMap[down] === -1 && colorAssignments[down] === targetColor) {
          regionMap[down] = currentId;
          queue[tail++] = down;
        }
      }
    }

    regionColors.push(targetColor);
    regionAreas.push(tail);
    currentId++;
  }

  return {regionMap, regionColors, regionAreas};
}

/**
 * Merges small noisy regions into their most frequent bordering neighbor color,
 * then re-runs connected components so every final region is clean and kid-friendly.
 */
function mergeSmallRegions(
  colorAssignments: Uint8Array,
  width: number,
  height: number,
  minArea: number
): Uint8Array {
  const result = new Uint8Array(colorAssignments);
  const total = width * height;

  // Run up to 2 merge passes so chained small specks cleanly dissolve
  for (let pass = 0; pass < 2; pass++) {
    const {regionMap, regionColors, regionAreas} = findConnectedComponents(
      result,
      width,
      height
    );
    const numRegions = regionAreas.length;
    const isSmall = new Uint8Array(numRegions);
    let anySmall = false;

    for (let r = 0; r < numRegions; r++) {
      if (regionAreas[r] < minArea) {
        isSmall[r] = 1;
        anySmall = true;
      }
    }
    if (!anySmall) break;

    // Collect pixels per small region and pick the dominant non-small neighbor color
    const neighborCounts: Array<Map<number, number>> = new Array(numRegions);
    for (let r = 0; r < numRegions; r++) {
      if (isSmall[r]) {
        neighborCounts[r] = new Map<number, number>();
      }
    }

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        const rId = regionMap[idx];
        if (!isSmall[rId]) continue;

        const counts = neighborCounts[rId];
        if (x > 0) {
          const nr = regionMap[idx - 1];
          if (nr !== rId && (!isSmall[nr] || regionAreas[nr] > regionAreas[rId])) {
            const c = regionColors[nr];
            counts.set(c, (counts.get(c) || 0) + 1);
          }
        }
        if (x < width - 1) {
          const nr = regionMap[idx + 1];
          if (nr !== rId && (!isSmall[nr] || regionAreas[nr] > regionAreas[rId])) {
            const c = regionColors[nr];
            counts.set(c, (counts.get(c) || 0) + 1);
          }
        }
        if (y > 0) {
          const nr = regionMap[idx - width];
          if (nr !== rId && (!isSmall[nr] || regionAreas[nr] > regionAreas[rId])) {
            const c = regionColors[nr];
            counts.set(c, (counts.get(c) || 0) + 1);
          }
        }
        if (y < height - 1) {
          const nr = regionMap[idx + width];
          if (nr !== rId && (!isSmall[nr] || regionAreas[nr] > regionAreas[rId])) {
            const c = regionColors[nr];
            counts.set(c, (counts.get(c) || 0) + 1);
          }
        }
      }
    }

    const replacementColor = new Int16Array(numRegions).fill(-1);
    for (let r = 0; r < numRegions; r++) {
      if (!isSmall[r]) continue;
      let bestColor = -1;
      let bestHits = -1;
      for (const [c, hits] of neighborCounts[r].entries()) {
        if (hits > bestHits) {
          bestHits = hits;
          bestColor = c;
        }
      }
      replacementColor[r] = bestColor;
    }

    for (let i = 0; i < total; i++) {
      const rId = regionMap[i];
      if (isSmall[rId] && replacementColor[rId] !== -1) {
        result[i] = replacementColor[rId];
      }
    }
  }

  return result;
}

/**
 * Multi-source BFS distance transform from all region borders to find the
 * deepest interior point (Pole of Inaccessibility) for crisp label placement.
 */
function computeRegionLabelCenters(
  regionMap: Int32Array,
  numRegions: number,
  width: number,
  height: number
): Array<{x: number; y: number; radius: number}> {
  const total = width * height;
  const dist = new Int16Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Seed BFS with every pixel adjacent to a different region or image edge
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const r = regionMap[idx];
      const isBorder =
        x === 0 ||
        y === 0 ||
        x === width - 1 ||
        y === height - 1 ||
        regionMap[idx - 1] !== r ||
        regionMap[idx + 1] !== r ||
        regionMap[idx - width] !== r ||
        regionMap[idx + width] !== r;

      if (isBorder) {
        dist[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const nextDist = dist[idx] + 1;
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0 && dist[idx - 1] === -1) {
      dist[idx - 1] = nextDist;
      queue[tail++] = idx - 1;
    }
    if (x < width - 1 && dist[idx + 1] === -1) {
      dist[idx + 1] = nextDist;
      queue[tail++] = idx + 1;
    }
    if (y > 0 && dist[idx - width] === -1) {
      dist[idx - width] = nextDist;
      queue[tail++] = idx - width;
    }
    if (y < height - 1 && dist[idx + width] === -1) {
      dist[idx + width] = nextDist;
      queue[tail++] = idx + width;
    }
  }

  const bestDist = new Int16Array(numRegions).fill(-1);
  const bestIdx = new Int32Array(numRegions).fill(0);

  for (let i = 0; i < total; i++) {
    const r = regionMap[i];
    if (dist[i] > bestDist[r]) {
      bestDist[r] = dist[i];
      bestIdx[r] = i;
    }
  }

  const centers: Array<{x: number; y: number; radius: number}> = new Array(numRegions);
  for (let r = 0; r < numRegions; r++) {
    const idx = bestIdx[r];
    const x = idx % width;
    const y = (idx - x) / width;
    centers[r] = {x, y, radius: Math.max(1, bestDist[r])};
  }

  return centers;
}

export async function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('לא ניתן לטעון את התמונה שנבחרה'));
    img.src = src;
  });
}

export function generatePaintByNumbers(
  img: HTMLImageElement,
  requestedColors: number,
  detailLevel: DetailLevel = 'balanced'
): PaintByNumbersResult {
  const colorCount = Math.max(4, Math.min(12, Math.round(requestedColors)));
  const config = DETAIL_SETTINGS[detailLevel];

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, config.maxDim / Math.max(srcW, srcH));
  const width = Math.max(120, Math.round(srcW * scale));
  const height = Math.max(120, Math.round(srcH * scale));
  const totalPixels = width * height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('שגיאה באתחול עיבוד התמונה');
  }

  // Paint white backdrop first in case uploaded PNG has transparency
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const rawImageData = ctx.getImageData(0, 0, width, height);
  const sourcePixels = new Uint8ClampedArray(rawImageData.data);

  // 1. Pre-smooth pixels to eliminate grain & micro-texture
  const smoothed = smoothImageRGB(sourcePixels, width, height, config.blurPasses);

  // 2. Perceptual CIE Lab K-Means++ quantization
  const {assignments: rawColors, centroidsRGB} = quantizeColorsLab(
    smoothed,
    totalPixels,
    colorCount
  );

  // 3. Spatial mode filter to clean jagged region boundaries
  const modeCleaned = applyModeFilter(
    rawColors,
    width,
    height,
    colorCount,
    config.smoothPasses
  );

  // 4. Connected components + dissolve tiny islands for kid-friendly regions
  const minArea = Math.max(45, Math.round(totalPixels * config.minAreaRatio));
  const cleanColors = mergeSmallRegions(modeCleaned, width, height, minArea);

  // 5. Final connected components
  const {regionMap, regionColors, regionAreas} = findConnectedComponents(
    cleanColors,
    width,
    height
  );

  // 6. Remap active colors cleanly 1..N sorted from largest coverage (or brightest->darkest)
  const activeColorStats = new Map<number, {pixels: number; regions: number}>();
  for (let r = 0; r < regionColors.length; r++) {
    const c = regionColors[r];
    const prev = activeColorStats.get(c) || {pixels: 0, regions: 0};
    activeColorStats.set(c, {
      pixels: prev.pixels + regionAreas[r],
      regions: prev.regions + 1,
    });
  }

  // Sort active colors by luminance descending (lightest first like classic paint sets)
  const activeIndices = Array.from(activeColorStats.keys()).sort((a, b) => {
    const ca = centroidsRGB[a];
    const cb = centroidsRGB[b];
    const lumA = 0.299 * ca.r + 0.587 * ca.g + 0.114 * ca.b;
    const lumB = 0.299 * cb.r + 0.587 * cb.g + 0.114 * cb.b;
    return lumB - lumA;
  });

  const oldToNumber = new Map<number, number>();
  const baseNameCounts = new Map<string, number>();
  const palette: PaletteColor[] = activeIndices.map((oldIdx, idx) => {
    const num = idx + 1;
    oldToNumber.set(oldIdx, num);
    const {r, g, b} = centroidsRGB[oldIdx];
    const baseName = getHebrewColorName(r, g, b);
    baseNameCounts.set(baseName, (baseNameCounts.get(baseName) || 0) + 1);
    const stats = activeColorStats.get(oldIdx)!;

    return {
      number: num,
      r,
      g,
      b,
      hex: rgbToHex(r, g, b),
      textColor: getContrastTextColor(r, g, b),
      name: baseName,
      pixelCount: stats.pixels,
      regionCount: stats.regions,
    };
  });

  // Disambiguate duplicate Hebrew names (e.g., two greens -> ירוק א', ירוק ב' or brightness nuance)
  const seenNames = new Map<string, number>();
  for (const item of palette) {
    if ((baseNameCounts.get(item.name) || 0) > 1) {
      const n = (seenNames.get(item.name) || 0) + 1;
      seenNames.set(item.name, n);
      item.name = `${item.name} ${n}`;
    }
  }

  // 7. Build 1-based colorMap per pixel
  const colorMap = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    colorMap[i] = oldToNumber.get(cleanColors[i]) || 1;
  }

  // 8. Find optimal interior label position for each region
  const centers = computeRegionLabelCenters(
    regionMap,
    regionColors.length,
    width,
    height
  );

  const regions: ColorRegion[] = regionColors.map((oldColorIdx, id) => {
    const center = centers[id];
    const area = regionAreas[id];
    return {
      id,
      colorNumber: oldToNumber.get(oldColorIdx) || 1,
      area,
      labelX: center.x,
      labelY: center.y,
      maxRadius: center.radius,
      showLabel: center.radius >= config.minLabelRadius && area >= 36,
    };
  });

  return {
    width,
    height,
    colorCount: palette.length,
    detailLevel,
    palette,
    regions,
    regionMap,
    colorMap,
    sourcePixels,
  };
}
