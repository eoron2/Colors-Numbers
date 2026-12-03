import {jsPDF} from 'jspdf';
import {PaintByNumbersResult} from './paintByNumbers';

export interface RenderCanvasOptions {
  /** Map from regionId -> filled colorNumber (1-based). Unfilled regions are not in the map. */
  filledRegions?: Map<number, number>;
  /** Scale multiplier for crisp Retina / print rendering (default 2). */
  scale?: number;
  /** Highlight uncolored regions belonging to this colorNumber (e.g. Hint mode). */
  highlightColorNumber?: number | null;
  /** Optional hovered region id for subtle feedback on desktop. */
  hoveredRegionId?: number | null;
  /** If true, fills ALL regions with their target palette colors (for preview/solution). */
  showAllColors?: boolean;
  /** If true, keeps numbers visible even on colored regions (default false). */
  keepNumbersWhenColored?: boolean;
}

/**
 * Renders the numbered coloring drawing (or interactive colored state) onto an HTMLCanvasElement.
 */
export function renderColoringDrawing(
  canvas: HTMLCanvasElement,
  result: PaintByNumbersResult,
  options: RenderCanvasOptions = {}
): void {
  const {
    filledRegions,
    scale = 2,
    highlightColorNumber = null,
    hoveredRegionId = null,
    showAllColors = false,
    keepNumbersWhenColored = false,
  } = options;

  const {width, height, regionMap, regions, palette} = result;
  const outW = width * scale;
  const outH = height * scale;

  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Build color lookup by 1-based colorNumber
  const colorByNumber = new Map(palette.map((p) => [p.number, p]));

  // 1. Paint pixel fills onto an offscreen 1x canvas, then blit crisp onto out canvas
  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = width;
  fillCanvas.height = height;
  const fillCtx = fillCanvas.getContext('2d');
  if (!fillCtx) return;

  const imgData = fillCtx.createImageData(width, height);
  const data = imgData.data;
  const total = width * height;

  // Precompute region -> RGBA fill for O(1) pixel loop
  const regionFillR = new Uint8ClampedArray(regions.length).fill(255);
  const regionFillG = new Uint8ClampedArray(regions.length).fill(255);
  const regionFillB = new Uint8ClampedArray(regions.length).fill(255);

  for (let i = 0; i < regions.length; i++) {
    const reg = regions[i];
    if (showAllColors) {
      const c = colorByNumber.get(reg.colorNumber);
      if (c) {
        regionFillR[i] = c.r;
        regionFillG[i] = c.g;
        regionFillB[i] = c.b;
      }
    } else if (filledRegions && filledRegions.has(reg.id)) {
      const chosenNum = filledRegions.get(reg.id)!;
      const c = colorByNumber.get(chosenNum);
      if (c) {
        regionFillR[i] = c.r;
        regionFillG[i] = c.g;
        regionFillB[i] = c.b;
      }
    } else if (highlightColorNumber !== null && reg.colorNumber === highlightColorNumber) {
      // Gentle luminous sky tint for hinted target regions
      regionFillR[i] = 224;
      regionFillG[i] = 242;
      regionFillB[i] = 254;
    } else if (hoveredRegionId !== null && reg.id === hoveredRegionId) {
      regionFillR[i] = 241;
      regionFillG[i] = 245;
      regionFillB[i] = 249;
    }
  }

  for (let i = 0; i < total; i++) {
    const rId = regionMap[i];
    const p = i * 4;
    data[p] = regionFillR[rId];
    data[p + 1] = regionFillG[rId];
    data[p + 2] = regionFillB[rId];
    data[p + 3] = 255;
  }

  fillCtx.putImageData(imgData, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fillCanvas, 0, 0, outW, outH);
  ctx.restore();

  // 2. Draw merged crisp outlines across region boundaries
  ctx.save();
  ctx.beginPath();

  // Horizontal boundary runs (between row y and y+1)
  for (let y = 0; y < height - 1; y++) {
    const row = y * width;
    let x = 0;
    while (x < width) {
      if (regionMap[row + x] !== regionMap[row + width + x]) {
        const startX = x;
        while (x < width && regionMap[row + x] !== regionMap[row + width + x]) {
          x++;
        }
        const py = (y + 1) * scale;
        ctx.moveTo(startX * scale, py);
        ctx.lineTo(x * scale, py);
      } else {
        x++;
      }
    }
  }

  // Vertical boundary runs (between col x and x+1)
  for (let x = 0; x < width - 1; x++) {
    let y = 0;
    while (y < height) {
      const idx = y * width + x;
      if (regionMap[idx] !== regionMap[idx + 1]) {
        const startY = y;
        while (y < height) {
          const cur = y * width + x;
          if (regionMap[cur] === regionMap[cur + 1]) break;
          y++;
        }
        const px = (x + 1) * scale;
        ctx.moveTo(px, startY * scale);
        ctx.lineTo(px, y * scale);
      } else {
        y++;
      }
    }
  }

  ctx.strokeStyle = showAllColors ? 'rgba(15, 23, 42, 0.28)' : '#334155';
  ctx.lineWidth = Math.max(1.2, scale * 0.95);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 3. Draw legible numbers inside uncolored regions
  if (showAllColors && !keepNumbersWhenColored) {
    return;
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const reg of regions) {
    if (!reg.showLabel) continue;
    const isColored = filledRegions?.has(reg.id) ?? false;
    if (isColored && !keepNumbersWhenColored) continue;

    const cx = (reg.labelX + 0.5) * scale;
    const cy = (reg.labelY + 0.5) * scale;
    const maxPx = Math.max(8 * scale, Math.min(22 * scale, reg.maxRadius * scale * 0.88));
    const fontPx = Math.round(maxPx);

    ctx.font = `600 ${fontPx}px "Rubik", system-ui, sans-serif`;

    const isHighlighted = highlightColorNumber !== null && reg.colorNumber === highlightColorNumber;
    const labelStr = String(reg.colorNumber);

    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, fontPx * 0.24);
    ctx.strokeStyle = isHighlighted ? 'rgba(224, 242, 254, 0.95)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeText(labelStr, cx, cy);

    ctx.fillStyle = isHighlighted ? '#0369A1' : '#334155';
    ctx.fillText(labelStr, cx, cy);
  }

  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface PrintableSheetOptions {
  title?: string;
  showAllColors?: boolean;
  filledRegions?: Map<number, number>;
}

/**
 * Generates a high-resolution A4 canvas with the Color Legend at the TOP
 * and the numbered coloring artwork centered below, ready for PNG or PDF download.
 */
export async function renderPrintableWorksheetCanvas(
  result: PaintByNumbersResult,
  options: PrintableSheetOptions = {}
): Promise<{canvas: HTMLCanvasElement; orientation: 'portrait' | 'landscape'}> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const isLandscape = result.width > result.height * 1.08;
  const orientation: 'portrait' | 'landscape' = isLandscape ? 'landscape' : 'portrait';

  // ~180 DPI A4 dimensions for crisp print quality & fast browser memory footprint
  const pageW = isLandscape ? 2106 : 1488;
  const pageH = isLandscape ? 1488 : 2106;

  const sheet = document.createElement('canvas');
  sheet.width = pageW;
  sheet.height = pageH;
  const ctx = sheet.getContext('2d');
  if (!ctx) {
    throw new Error('לא ניתן ליצור קנבס להדפסה');
  }

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, pageW, pageH);

  const margin = 64;
  const contentW = pageW - margin * 2;
  let cursorY = margin;

  // Header row (RTL friendly)
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 38px "Rubik", system-ui, sans-serif';
  const titleText =
    options.title || (options.showAllColors ? 'דף פתרון צבעוני' : 'דף צביעה לפי מספרים');
  ctx.fillText(titleText, pageW - margin, cursorY);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 22px "Assistant", system-ui, sans-serif';
  ctx.fillText(`${result.palette.length} צבעים · ${result.regions.length} אזורים`, margin, cursorY + 10);
  ctx.restore();

  cursorY += 62;

  // TOP COLOR LEGEND BOX (requested explicitly at top of the coloring image)
  const palette = result.palette;
  const cols = isLandscape
    ? Math.min(palette.length, 6)
    : palette.length <= 4
      ? 4
      : palette.length <= 6
        ? 3
        : 4;
  const rows = Math.ceil(palette.length / cols);

  const legendPadX = 24;
  const legendPadY = 20;
  const legendHeaderH = 34;
  const rowH = 62;
  const rowGap = 14;
  const colGap = 16;
  const legendH = legendPadY * 2 + legendHeaderH + rows * rowH + (rows - 1) * rowGap;

  // Legend container
  ctx.save();
  drawRoundedRect(ctx, margin, cursorY, contentW, legendH, 16);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();

  // Legend heading
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#334155';
  ctx.font = '600 21px "Rubik", system-ui, sans-serif';
  ctx.fillText('מקרא צבעים לפי מספר:', pageW - margin - legendPadX, cursorY + legendPadY - 2);

  // Legend grid items (RTL order: index 0 on the right)
  const gridW = contentW - legendPadX * 2;
  const cellW = (gridW - colGap * (cols - 1)) / cols;
  const gridTop = cursorY + legendPadY + legendHeaderH;

  palette.forEach((item, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    // RTL column placement from right edge
    const cellX = pageW - margin - legendPadX - (c + 1) * cellW - c * colGap;
    const cellY = gridTop + r * (rowH + rowGap);

    // Item card
    drawRoundedRect(ctx, cellX, cellY, cellW, rowH, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Color swatch on right side of cell
    const swatchSize = 42;
    const swatchX = cellX + cellW - swatchSize - 10;
    const swatchY = cellY + (rowH - swatchSize) / 2;

    drawRoundedRect(ctx, swatchX, swatchY, swatchSize, swatchSize, 8);
    ctx.fillStyle = item.hex;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#334155';
    ctx.stroke();

    // Number inside swatch
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = item.textColor;
    ctx.font = '700 22px "Rubik", system-ui, sans-serif';
    ctx.fillText(String(item.number), swatchX + swatchSize / 2, swatchY + swatchSize / 2 + 1);

    // Hebrew color name to the left of swatch
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 20px "Assistant", system-ui, sans-serif';
    const labelX = swatchX - 12;
    ctx.fillText(item.name, labelX, cellY + rowH / 2 + 1, Math.max(40, cellW - swatchSize - 30));
  });
  ctx.restore();

  cursorY += legendH + 30;

  // Footer reservation
  const footerH = 38;
  const availH = pageH - margin - cursorY - footerH;
  const availW = contentW;

  // Render drawing at crisp 3x scale
  const drawingCanvas = document.createElement('canvas');
  renderColoringDrawing(drawingCanvas, result, {
    scale: 3,
    showAllColors: options.showAllColors ?? false,
    filledRegions: options.filledRegions,
  });

  const imgRatio = drawingCanvas.width / drawingCanvas.height;
  const boxRatio = availW / availH;

  let drawW = availW;
  let drawH = availW / imgRatio;
  if (imgRatio < boxRatio) {
    drawH = availH;
    drawW = availH * imgRatio;
  }

  const drawX = margin + (availW - drawW) / 2;
  const drawY = cursorY + (availH - drawH) / 2;

  // Subtle frame around drawing
  ctx.save();
  ctx.drawImage(drawingCanvas, drawX, drawY, drawW, drawH);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#334155';
  ctx.strokeRect(drawX, drawY, drawW, drawH);
  ctx.restore();

  // Clean footer
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 18px "Assistant", system-ui, sans-serif';
  ctx.fillText('צבע במספר · להדפסה ולצביעה מהנה', pageW / 2, pageH - 22);
  ctx.restore();

  return {canvas: sheet, orientation};
}

/**
 * Exports the generated coloring worksheet (with top legend) as a print-ready A4 PDF.
 */
export async function exportWorksheetToPdf(
  result: PaintByNumbersResult,
  options: {includeSolutionPage?: boolean; filledRegions?: Map<number, number>} = {}
): Promise<void> {
  const {canvas: page1, orientation} = await renderPrintableWorksheetCanvas(result, {
    title: 'דף צביעה לפי מספרים',
    showAllColors: false,
    filledRegions: options.filledRegions,
  });

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();

  const page1Data = page1.toDataURL('image/png');
  doc.addImage(page1Data, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');

  if (options.includeSolutionPage) {
    const {canvas: page2} = await renderPrintableWorksheetCanvas(result, {
      title: 'פתרון צבעוני לעזרה',
      showAllColors: true,
    });
    doc.addPage('a4', orientation);
    const page2Data = page2.toDataURL('image/png');
    doc.addImage(page2Data, 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  }

  doc.save(`coloring-page-${result.colorCount}-colors.pdf`);
}

/**
 * Exports the printable coloring worksheet (with top legend) as a PNG image.
 */
export async function exportWorksheetToPng(
  result: PaintByNumbersResult,
  filledRegions?: Map<number, number>
): Promise<void> {
  const {canvas} = await renderPrintableWorksheetCanvas(result, {
    title: 'דף צביעה לפי מספרים',
    showAllColors: false,
    filledRegions,
  });

  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = `coloring-page-${result.colorCount}-colors.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
