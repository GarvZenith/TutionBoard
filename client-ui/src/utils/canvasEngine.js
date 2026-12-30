export const DEFAULT_CLOUD_URL = 'https://server-production-deed11e6.up.railway.app';

export function detectDefaultServerUrl() {
  if (typeof window !== 'undefined') {
    if (window.NativeBridge && typeof window.NativeBridge.getServerUrl === 'function') {
      const nativeUrl = (window.NativeBridge.getServerUrl() || '').trim();
      if (nativeUrl && !nativeUrl.includes('192.168.') && !nativeUrl.includes('localhost')) {
        return nativeUrl;
      }
      return DEFAULT_CLOUD_URL;
    }
    const { protocol, host } = window.location;
    if ((protocol === 'http:' || protocol === 'https:') && host && !host.includes('androidplatform.net')) {
      if (host.includes('localhost:517')) return DEFAULT_CLOUD_URL;
      return `${protocol}//${host}`;
    }
  }
  return DEFAULT_CLOUD_URL;
}

export const SHAPE_KINDS = new Set([
  'line', 'curve', 'circle', 'rect', 'roundrect', 'right_triangle', 'triangle',
  'diamond', 'pentagon', 'hexagon', 'arrow', 'arrow_left', 'arrow_up', 'arrow_down',
  'star4', 'star5', 'star6', 'bubble',
]);

export const BRUSH_LIST = [
  { id: 'brush', label: 'Brush', previewClass: 'b-round' },
  { id: 'calligraphy_brush', label: 'Calligraphy brush', previewClass: 'b-calli' },
  { id: 'calligraphy_pen', label: 'Calligraphy pen', previewClass: 'b-chisel' },
  { id: 'airbrush', label: 'Airbrush', previewClass: 'b-air' },
  { id: 'oil', label: 'Oil brush', previewClass: 'b-oil' },
  { id: 'crayon', label: 'Crayon', previewClass: 'b-crayon' },
  { id: 'marker', label: 'Marker', previewClass: 'b-marker' },
  { id: 'pencil', label: 'Natural pencil', previewClass: 'b-pencil' },
  { id: 'watercolor', label: 'Watercolor brush', previewClass: 'b-water' },
];

export const SHAPE_LIST = [
  { id: 'line', label: 'Line', glyph: '╱' },
  { id: 'curve', label: 'Curve', glyph: '∿' },
  { id: 'circle', label: 'Circle / Oval', glyph: '◯' },
  { id: 'rect', label: 'Rectangle', glyph: '▭' },
  { id: 'roundrect', label: 'Rounded Rectangle', glyph: '▢' },
  { id: 'right_triangle', label: 'Right Triangle', glyph: '⊿' },
  { id: 'triangle', label: 'Triangle', glyph: '△' },
  { id: 'diamond', label: 'Diamond', glyph: '◇' },
  { id: 'pentagon', label: 'Pentagon', glyph: '⬠' },
  { id: 'hexagon', label: 'Hexagon', glyph: '⬡' },
  { id: 'arrow', label: 'Arrow Right', glyph: '→' },
  { id: 'arrow_left', label: 'Arrow Left', glyph: '←' },
  { id: 'arrow_up', label: 'Arrow Up', glyph: '↑' },
  { id: 'arrow_down', label: 'Arrow Down', glyph: '↓' },
  { id: 'star4', label: '4-Point Star', glyph: '✦' },
  { id: 'star5', label: '5-Point Star', glyph: '☆' },
  { id: 'star6', label: 'Burst / 6-Point Star', glyph: '✳' },
  { id: 'bubble', label: 'Speech Bubble', glyph: '💬' },
];

export const PAINT_COLORS_ROW1 = [
  '#000000', '#7f7f7f', '#880015', '#ed1c24', '#ff7f27',
  '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4',
];

export const PAINT_COLORS_ROW2 = [
  '#f8fafc', '#c3c3c3', '#b97a57', '#ffaec9', '#ffc90e',
  '#efe4b0', '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7',
];

export const BOARD_TEMPLATES = ['dots', 'ruled', 'grid', 'blank', 'blackboard'];

export const TEMPLATE_LABELS = {
  dots: 'Dotted',
  ruled: 'Ruled',
  grid: 'Grid',
  blank: 'Blank',
  blackboard: 'Chalkboard',
};

function mulberry32(seed) {
  let a = Number(seed) || 123456;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveStrokeColor(rawColor, template, theme) {
  const isDarkBg =
    template === 'blackboard' ||
    template === 'dark' ||
    (theme === 'dark' && (template === 'dots' || template === 'ruled'));
  if (isDarkBg && (rawColor === '#1e293b' || rawColor === '#000000')) return '#f8fafc';
  if (!isDarkBg && rawColor === '#f8fafc') return '#0f172a';
  return rawColor || (isDarkBg ? '#f8fafc' : '#0f172a');
}

export function drawBoardTemplate(ctx, w, h, template, theme) {
  const isDarkTheme = theme === 'dark';
  const effective = template === 'ruled' && isDarkTheme ? 'dots' : template;

  if (effective === 'blackboard') {
    ctx.fillStyle = '#14332b';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (effective === 'dark' || (effective === 'dots' && isDarkTheme)) {
    ctx.fillStyle = '#141721';
    ctx.fillRect(0, 0, w, h);
    if (effective === 'dots') {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      const step = 28;
      for (let x = step; x < w; x += step) {
        for (let y = step; y < h; y += step) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }
    }
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  if (effective === 'dots') {
    ctx.fillStyle = '#cbd5e1';
    const step = 28;
    for (let x = step; x < w; x += step) {
      for (let y = step; y < h; y += step) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  } else if (effective === 'ruled') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    const step = Math.max(28, Math.round(h / 18));
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fecaca';
    ctx.beginPath();
    ctx.moveTo(Math.min(56, w * 0.08), 0);
    ctx.lineTo(Math.min(56, w * 0.08), h);
    ctx.stroke();
  } else if (effective === 'grid') {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
}

function drawPolygonPoints(ctx, ptsPx, fill) {
  if (!ptsPx.length) return;
  ctx.beginPath();
  ctx.moveTo(ptsPx[0][0], ptsPx[0][1]);
  for (let i = 1; i < ptsPx.length; i += 1) {
    ctx.lineTo(ptsPx[i][0], ptsPx[i][1]);
  }
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.stroke();
}

function drawArrowHead(ctx, x1, y1, x2, y2, head) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function drawStar(ctx, cx, cy, outerR, innerR, pointsCount, fill) {
  const pts = [];
  for (let i = 0; i < pointsCount * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / pointsCount;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  drawPolygonPoints(ctx, pts, fill);
}

function drawRegularPoly(ctx, cx, cy, rx, ry, sides, fill) {
  const pts = [];
  for (let i = 0; i < sides; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / sides;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  drawPolygonPoints(ctx, pts, fill);
}

function drawSmoothPath(ctx, pts, w, h) {
  ctx.beginPath();
  const p0x = pts[0][0] * w;
  const p0y = pts[0][1] * h;
  ctx.moveTo(p0x, p0y);
  if (pts.length === 1) {
    ctx.lineTo(p0x + 0.1, p0y + 0.1);
  } else {
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
      const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
      ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0] * w, last[1] * h);
  }
  ctx.stroke();
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const imageElementCache = new Map();

export function preloadStrokeImages(strokes, canvas, onReady) {
  let pending = false;
  for (const s of strokes || []) {
    if (s.kind === 'image' && s.imageDataUrl && !imageElementCache.has(s.imageDataUrl)) {
      const img = new Image();
      img.onload = () => {
        if (canvas) boardBitmapCache.delete(canvas);
        onReady?.();
      };
      img.src = s.imageDataUrl;
      imageElementCache.set(s.imageDataUrl, img);
      pending = true;
    }
  }
  return pending;
}

export function invalidateBoardCache(canvas) {
  if (canvas) boardBitmapCache.delete(canvas);
}

export function drawStrokeItem(ctx, w, h, item, template, theme, zoom = 1) {
  const pts = item.points;
  if (!pts || pts.length === 0) return;

  const kind = item.kind || item.tool || 'stroke';
  const baseScale = Math.max(0.7, Math.min(1.6, w / 900)) * zoom;
  const inkColor = resolveStrokeColor(item.color, template, theme);
  const alpha = item.opacity !== undefined ? Number(item.opacity) : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'image' && item.imageDataUrl && pts.length >= 2) {
    let img = imageElementCache.get(item.imageDataUrl);
    if (!img) {
      img = new Image();
      img.src = item.imageDataUrl;
      imageElementCache.set(item.imageDataUrl, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      const x1 = Math.min(pts[0][0], pts[pts.length - 1][0]) * w;
      const y1 = Math.min(pts[0][1], pts[pts.length - 1][1]) * h;
      const bw = Math.max(24, Math.abs(pts[pts.length - 1][0] - pts[0][0]) * w);
      const bh = Math.max(24, Math.abs(pts[pts.length - 1][1] - pts[0][1]) * h);
      ctx.drawImage(img, x1, y1, bw, bh);
    }
    ctx.restore();
    return;
  }

  if (kind === 'fill_bg' && item.fill) {
    ctx.fillStyle = item.fill;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }

  if (kind === 'text' && item.text) {
    const px = pts[0][0] * w;
    const py = pts[0][1] * h;
    const fSize = Math.round((item.fontSize || 28) * baseScale);
    ctx.fillStyle = inkColor;
    ctx.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
    ctx.textBaseline = 'top';
    const rawLines = String(item.text).split('\n');
    const outLines = [];
    if (item.maxWidth && item.maxWidth > 0.04) {
      const maxPx = item.maxWidth * w;
      for (const rl of rawLines) {
        const wrapped = wrapTextLines(ctx, rl, maxPx);
        if (wrapped.length) outLines.push(...wrapped);
        else outLines.push('');
      }
    } else {
      outLines.push(...rawLines);
    }
    outLines.forEach((line, idx) => ctx.fillText(line, px, py + idx * (fSize * 1.25)));
    ctx.restore();
    return;
  }

  if (kind === 'sticky' && item.text) {
    const px = pts[0][0] * w;
    const py = pts[0][1] * h;
    const boxW = Math.max(150, 200 * baseScale);
    const fSize = Math.round(18 * baseScale);
    ctx.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
    const lines = wrapTextLines(ctx, item.text, boxW - 24);
    const boxH = Math.max(96, lines.length * (fSize * 1.3) + 28);

    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = item.fill || '#fef08a';
    ctx.fillRect(px, py, boxW, boxH);
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = '#1e293b';
    ctx.textBaseline = 'top';
    lines.forEach((ln, idx) => ctx.fillText(ln, px + 12, py + 12 + idx * (fSize * 1.3)));
    ctx.restore();
    return;
  }

  if (SHAPE_KINDS.has(kind) && pts.length >= 2) {
    const x1 = pts[0][0] * w;
    const y1 = pts[0][1] * h;
    const x2 = pts[pts.length - 1][0] * w;
    const y2 = pts[pts.length - 1][1] * h;
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const bw = Math.max(4, maxX - minX);
    const bh = Math.max(4, maxY - minY);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = (item.width || 4) * baseScale;
    const fill = item.fill || null;

    if (kind === 'rect') {
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(minX, minY, bw, bh); }
      ctx.strokeRect(minX, minY, bw, bh);
    } else if (kind === 'roundrect') {
      const r = Math.min(18, bw * 0.2, bh * 0.2);
      ctx.beginPath();
      ctx.roundRect(minX, minY, bw, bh, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.stroke();
    } else if (kind === 'circle') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.stroke();
    } else if (kind === 'triangle') {
      if (pts.length >= 3) {
        drawPolygonPoints(ctx, pts.slice(0, 3).map((p) => [p[0] * w, p[1] * h]), fill);
      } else {
        drawPolygonPoints(ctx, [[cx, minY], [minX, maxY], [maxX, maxY]], fill);
      }
    } else if (kind === 'right_triangle') {
      drawPolygonPoints(ctx, [[minX, minY], [minX, maxY], [maxX, maxY]], fill);
    } else if (kind === 'diamond') {
      drawPolygonPoints(ctx, [[cx, minY], [maxX, cy], [cx, maxY], [minX, cy]], fill);
    } else if (kind === 'pentagon') {
      drawRegularPoly(ctx, cx, cy, bw / 2, bh / 2, 5, fill);
    } else if (kind === 'hexagon') {
      drawRegularPoly(ctx, cx, cy, bw / 2, bh / 2, 6, fill);
    } else if (kind === 'star4') {
      const r = Math.min(bw, bh) / 2;
      drawStar(ctx, cx, cy, r, r * 0.38, 4, fill);
    } else if (kind === 'star5') {
      const r = Math.min(bw, bh) / 2;
      drawStar(ctx, cx, cy, r, r * 0.42, 5, fill);
    } else if (kind === 'star6') {
      const r = Math.min(bw, bh) / 2;
      drawStar(ctx, cx, cy, r, r * 0.5, 6, fill);
    } else if (kind === 'bubble') {
      const r = Math.min(14, bw * 0.18, bh * 0.18);
      const bodyH = bh * 0.78;
      ctx.beginPath();
      ctx.roundRect(minX, minY, bw, bodyH, r);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(minX + bw * 0.25, minY + bodyH);
      ctx.lineTo(minX + bw * 0.18, maxY);
      ctx.lineTo(minX + bw * 0.42, minY + bodyH);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.stroke();
    } else if (kind === 'curve') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(x1, y2, x2, y2);
      ctx.stroke();
    } else if (kind === 'line') {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (kind === 'arrow') {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      drawArrowHead(ctx, x1, y1, x2, y2, 14 * baseScale);
    } else if (kind === 'arrow_left') {
      ctx.beginPath(); ctx.moveTo(maxX, cy); ctx.lineTo(minX, cy); ctx.stroke();
      drawArrowHead(ctx, maxX, cy, minX, cy, 14 * baseScale);
    } else if (kind === 'arrow_up') {
      ctx.beginPath(); ctx.moveTo(cx, maxY); ctx.lineTo(cx, minY); ctx.stroke();
      drawArrowHead(ctx, cx, maxY, cx, minY, 14 * baseScale);
    } else if (kind === 'arrow_down') {
      ctx.beginPath(); ctx.moveTo(cx, minY); ctx.lineTo(cx, maxY); ctx.stroke();
      drawArrowHead(ctx, cx, minY, cx, maxY, 14 * baseScale);
    }
    ctx.restore();
    return;
  }

  const strokeWidth = (item.width || 4) * baseScale;
  if (item.tool === 'eraser') {
    const isDarkBg =
      template === 'blackboard' ||
      template === 'dark' ||
      (theme === 'dark' && (template === 'dots' || template === 'ruled'));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = template === 'blackboard' ? '#14332b' : isDarkBg ? '#141721' : '#ffffff';
    ctx.lineWidth = strokeWidth * 3.8;
    drawSmoothPath(ctx, pts, w, h);
    ctx.restore();
    return;
  }

  const bType = item.brushType || 'brush';
  const rand = mulberry32(item.seed || 777);

  if (bType === 'airbrush') {
    ctx.fillStyle = inkColor;
    const radius = Math.max(6, strokeWidth * 2.4);
    const density = Math.max(10, Math.round(strokeWidth * 2.5));
    for (let i = 0; i < pts.length; i += 1) {
      const px = pts[i][0] * w;
      const py = pts[i][1] * h;
      for (let k = 0; k < density; k += 1) {
        const ang = rand() * Math.PI * 2;
        const dist = rand() * radius;
        ctx.globalAlpha = alpha * (0.18 + rand() * 0.3);
        ctx.fillRect(px + Math.cos(ang) * dist, py + Math.sin(ang) * dist, 1.8, 1.8);
      }
    }
    ctx.restore();
    return;
  }

  if (bType === 'crayon' || bType === 'pencil') {
    ctx.fillStyle = inkColor;
    const rad = bType === 'pencil' ? Math.max(1.5, strokeWidth * 0.55) : Math.max(3, strokeWidth * 1.15);
    const dotsPerPt = bType === 'pencil' ? 4 : 9;
    for (let i = 1; i < pts.length; i += 1) {
      const x0 = pts[i - 1][0] * w, y0 = pts[i - 1][1] * h;
      const x1 = pts[i][0] * w, y1 = pts[i][1] * h;
      const steps = Math.max(1, Math.min(8, Math.round(Math.hypot(x1 - x0, y1 - y0) / 3)));
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const bx = x0 + (x1 - x0) * t;
        const by = y0 + (y1 - y0) * t;
        for (let d = 0; d < dotsPerPt; d += 1) {
          ctx.globalAlpha = alpha * (bType === 'pencil' ? 0.35 + rand() * 0.45 : 0.3 + rand() * 0.55);
          ctx.fillRect(
            bx + (rand() - 0.5) * rad * 2,
            by + (rand() - 0.5) * rad * 2,
            bType === 'pencil' ? 1.4 : 2.3,
            bType === 'pencil' ? 1.4 : 2.3
          );
        }
      }
    }
    ctx.restore();
    return;
  }

  if (bType === 'calligraphy_brush' || bType === 'calligraphy_pen') {
    ctx.strokeStyle = inkColor;
    ctx.lineCap = bType === 'calligraphy_pen' ? 'square' : 'round';
    for (let i = 1; i < pts.length; i += 1) {
      const x0 = pts[i - 1][0] * w, y0 = pts[i - 1][1] * h;
      const x1 = pts[i][0] * w, y1 = pts[i][1] * h;
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const factor = Math.abs(Math.sin(ang - Math.PI / 4));
      ctx.lineWidth = Math.max(1.5, strokeWidth * (0.35 + factor * 1.45));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (bType === 'oil') {
    ctx.strokeStyle = inkColor;
    for (let b = -2; b <= 2; b += 1) {
      ctx.globalAlpha = alpha * (0.28 + (2 - Math.abs(b)) * 0.18);
      ctx.lineWidth = Math.max(1.5, strokeWidth * 0.42);
      const off = b * strokeWidth * 0.28;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * w + off, pts[0][1] * h + off);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i][0] * w + off, pts[i][1] * h + off);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (bType === 'watercolor') {
    ctx.strokeStyle = inkColor;
    ctx.globalAlpha = alpha * 0.22;
    ctx.lineWidth = strokeWidth * 2.4;
    drawSmoothPath(ctx, pts, w, h);
    ctx.globalAlpha = alpha * 0.34;
    ctx.lineWidth = strokeWidth * 1.3;
    drawSmoothPath(ctx, pts, w, h);
    ctx.restore();
    return;
  }

  if (bType === 'marker') {
    ctx.strokeStyle = inkColor;
    ctx.lineCap = 'butt';
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = strokeWidth * 2.2;
    drawSmoothPath(ctx, pts, w, h);
    ctx.restore();
    return;
  }

  ctx.strokeStyle = inkColor;
  ctx.lineWidth = strokeWidth;
  drawSmoothPath(ctx, pts, w, h);
  ctx.restore();
}

const boardBitmapCache = new WeakMap();

export function renderCanvasBoard(canvas, strokes, liveStroke, template, theme, zoom = 1) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const strokeList = strokes || [];
  const lastId = strokeList.length ? strokeList[strokeList.length - 1].id : '';
  const cacheKey = `${targetW}x${targetH}|${template || 'dots'}|${theme}|${zoom}|${strokeList.length}|${lastId}`;

  let cached = boardBitmapCache.get(canvas);
  if (!cached || cached.key !== cacheKey) {
    if (!cached) {
      const off = document.createElement('canvas');
      cached = { off, key: '' };
      boardBitmapCache.set(canvas, cached);
    }
    const off = cached.off;
    off.width = targetW;
    off.height = targetH;
    const octx = off.getContext('2d');
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBoardTemplate(octx, rect.width, rect.height, template || 'dots', theme);
    for (let i = 0; i < strokeList.length; i += 1) {
      drawStrokeItem(octx, rect.width, rect.height, strokeList[i], template, theme, zoom);
    }
    cached.key = cacheKey;
  }

  // Blit cached static board + strokes in <0.1ms (zero flicker, 120fps)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cached.off, 0, 0);

  if (liveStroke) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStrokeItem(ctx, rect.width, rect.height, liveStroke, template, theme, zoom);
  }
}

function rdpSimplify(pts, eps) {
  if (!pts || pts.length <= 2) return pts || [];
  let maxDist = 0;
  let idx = 0;
  const [x1, y1] = pts[0];
  const [x2, y2] = pts[pts.length - 1];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < pts.length - 1; i += 1) {
    const [px, py] = pts[i];
    let dist;
    if (lenSq < 1e-10) {
      dist = Math.hypot(px - x1, py - y1);
    } else {
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      dist = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }
    if (dist > maxDist) {
      maxDist = dist;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = rdpSimplify(pts.slice(0, idx + 1), eps);
    const right = rdpSimplify(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [pts[0], pts[pts.length - 1]];
}

function polygonAreaNorm(poly) {
  if (!poly || poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function detectSimpleShape(points) {
  if (!points || points.length < 6) return null;
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  let pathLen = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x, y] = points[i];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (i > 0) pathLen += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const diag = Math.hypot(bw, bh);
  if (diag < 0.045) return null;

  const startEndDist = Math.hypot(
    points[points.length - 1][0] - points[0][0],
    points[points.length - 1][1] - points[0][1]
  );

  // Straight line check
  if (startEndDist > pathLen * 0.87 && pathLen > 0.04) {
    return { kind: 'line', points: [points[0], points[points.length - 1]] };
  }

  // Open shape arrow / V check if ends are apart
  if (startEndDist > diag * 0.42) {
    const simpOpen = rdpSimplify(points, diag * 0.075);
    if (simpOpen.length >= 3 && simpOpen.length <= 5) {
      const seg1 = Math.hypot(simpOpen[1][0] - simpOpen[0][0], simpOpen[1][1] - simpOpen[0][1]);
      const last = simpOpen[simpOpen.length - 1];
      const prev = simpOpen[simpOpen.length - 2];
      const segEnd = Math.hypot(last[0] - prev[0], last[1] - prev[1]);
      if (seg1 > diag * 0.45 && segEnd < seg1 * 0.65) {
        return { kind: 'arrow', points: [simpOpen[0], prev] };
      }
    }
    return null;
  }

  if (bw < 0.035 || bh < 0.035) return null;

  // Closed shape simplification (drop closing duplicate vertex)
  const closedPolyRaw = rdpSimplify(points, Math.max(0.012, diag * 0.075));
  const verts = closedPolyRaw.slice();
  if (verts.length > 2) {
    const dClose = Math.hypot(verts[0][0] - verts[verts.length - 1][0], verts[0][1] - verts[verts.length - 1][1]);
    if (dClose < diag * 0.22) verts.pop();
  }

  const area = polygonAreaNorm(verts);
  const rectArea = bw * bh;
  const fillRatio = area / Math.max(1e-6, rectArea);

  // Check vertex-based polygons BEFORE ellipse fallback!
  if (verts.length === 3) {
    // Check if right triangle (two perpendicular edges aligned near box axes)
    const hasCornerNearBox = verts.some((v) => {
      const nearLeft = Math.abs(v[0] - minX) < bw * 0.22;
      const nearRight = Math.abs(v[0] - maxX) < bw * 0.22;
      const nearTop = Math.abs(v[1] - minY) < bh * 0.22;
      const nearBot = Math.abs(v[1] - maxY) < bh * 0.22;
      return (nearLeft || nearRight) && (nearTop || nearBot);
    });
    if (hasCornerNearBox && fillRatio > 0.32 && fillRatio < 0.65) {
      return { kind: 'triangle', points: verts };
    }
    return { kind: 'triangle', points: verts };
  }

  if (verts.length === 4) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    // Diamond vertices sit near top/bottom/left/right midpoints
    const diamondHits = verts.filter((v) => {
      const topMid = Math.abs(v[0] - cx) < bw * 0.24 && Math.abs(v[1] - minY) < bh * 0.24;
      const botMid = Math.abs(v[0] - cx) < bw * 0.24 && Math.abs(v[1] - maxY) < bh * 0.24;
      const leftMid = Math.abs(v[0] - minX) < bw * 0.24 && Math.abs(v[1] - cy) < bh * 0.24;
      const rightMid = Math.abs(v[0] - maxX) < bw * 0.24 && Math.abs(v[1] - cy) < bh * 0.24;
      return topMid || botMid || leftMid || rightMid;
    }).length;
    if (diamondHits >= 3 && fillRatio < 0.72) {
      return { kind: 'diamond', points: [[minX, minY], [maxX, maxY]] };
    }
    return { kind: 'rect', points: [[minX, minY], [maxX, maxY]] };
  }

  if (verts.length === 5 && fillRatio > 0.45 && fillRatio < 0.85) {
    return { kind: 'pentagon', points: [[minX, minY], [maxX, maxY]] };
  }
  if (verts.length === 6 && fillRatio > 0.5 && fillRatio < 0.88) {
    return { kind: 'hexagon', points: [[minX, minY], [maxX, maxY]] };
  }

  // Fallback rectangle edge alignment check (rounded rects with 5-7 RDP points)
  let rectBorderHits = 0;
  for (const [x, y] of points) {
    const dx = Math.min(Math.abs(x - minX), Math.abs(x - maxX)) / bw;
    const dy = Math.min(Math.abs(y - minY), Math.abs(y - maxY)) / bh;
    if (Math.min(dx, dy) < 0.13) rectBorderHits += 1;
  }
  if (rectBorderHits / points.length > 0.76 && fillRatio > 0.75) {
    return { kind: 'rect', points: [[minX, minY], [maxX, maxY]] };
  }

  // Strict circle / ellipse radial error check
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const radii = points.map((p) => Math.hypot((p[0] - cx) / (bw / 2 || 0.01), (p[1] - cy) / (bh / 2 || 0.01)));
  const avgR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const devR = radii.reduce((a, b) => a + Math.abs(b - avgR), 0) / radii.length;
  if (devR < 0.16 && avgR > 0.76 && verts.length >= 6) {
    return { kind: 'circle', points: [[minX, minY], [maxX, maxY]] };
  }
  return null;
}

export function getStrokeBounds(points, item = null, canvasW = 900, canvasH = 520, zoom = 1) {
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const p of points || []) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }

  if (item && (item.kind === 'text' || item.kind === 'sticky') && item.text && points?.length) {
    const baseScale = Math.max(0.7, Math.min(1.6, canvasW / 900)) * zoom;
    if (item.kind === 'sticky') {
      const boxW = Math.max(150, 200 * baseScale) / Math.max(1, canvasW);
      const lineCount = Math.max(1, String(item.text).split('\n').length + 1);
      const boxH = Math.max(96, lineCount * 24 * baseScale + 28) / Math.max(1, canvasH);
      minX = points[0][0];
      minY = points[0][1];
      maxX = Math.min(1, minX + boxW);
      maxY = Math.min(1, minY + boxH);
    } else {
      const fSize = Math.round((item.fontSize || 28) * baseScale);
      const probe = document.createElement('canvas').getContext('2d');
      probe.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
      const lines = String(item.text).split('\n');
      let maxLineW = 0;
      for (const ln of lines) {
        const wPx = probe.measureText(ln).width;
        if (wPx > maxLineW) maxLineW = wPx;
      }
      const normW = item.maxWidth ? Math.min(Math.max(0.06, item.maxWidth), Math.max(0.05, maxLineW / Math.max(1, canvasW) + 0.02)) : Math.max(0.04, maxLineW / Math.max(1, canvasW));
      const normH = Math.max(0.035, (lines.length * fSize * 1.28) / Math.max(1, canvasH));
      minX = points[0][0];
      minY = points[0][1];
      maxX = Math.min(1, minX + normW);
      maxY = Math.min(1, minY + normH);
    }
  }

  return { minX, maxX, minY, maxY, bw: maxX - minX, bh: maxY - minY };
}

export function getItemsUnionBounds(items, canvasW = 900, canvasH = 520, zoom = 1) {
  if (!items || !items.length) return null;
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const it of items) {
    if (it.kind === 'fill_bg') continue;
    const b = getStrokeBounds(it.points, it, canvasW, canvasH, zoom);
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (minX > maxX) return null;
  const pad = 0.008;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(1, maxX + pad);
  maxY = Math.min(1, maxY + pad);
  return { minX, maxX, minY, maxY, bw: Math.max(0.02, maxX - minX), bh: Math.max(0.02, maxY - minY) };
}

function pointInPolygonNorm(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > pt[1]) !== (yj > pt[1]) &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / ((yj - yi) || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function selectStrokesInRect(strokes, rect, canvasW, canvasH, zoom) {
  const [rx1, ry1, rx2, ry2] = rect;
  const minRX = Math.min(rx1, rx2);
  const maxRX = Math.max(rx1, rx2);
  const minRY = Math.min(ry1, ry2);
  const maxRY = Math.max(ry1, ry2);

  return (strokes || [])
    .filter((it) => it.kind !== 'fill_bg' && it.tool !== 'eraser')
    .filter((it) => {
      const b = getStrokeBounds(it.points, it, canvasW, canvasH, zoom);
      const overlaps = b.maxX >= minRX && b.minX <= maxRX && b.maxY >= minRY && b.minY <= maxRY;
      if (!overlaps) return false;
      if (it.points && it.points.length > 2 && it.kind === 'stroke') {
        return it.points.some((p) => p[0] >= minRX && p[0] <= maxRX && p[1] >= minRY && p[1] <= maxRY);
      }
      return true;
    })
    .map((it) => it.id);
}

export function selectStrokesInLasso(strokes, lassoPts, canvasW, canvasH, zoom) {
  if (!lassoPts || lassoPts.length < 3) return [];
  return (strokes || [])
    .filter((it) => it.kind !== 'fill_bg' && it.tool !== 'eraser')
    .filter((it) => {
      if (it.points && it.points.length > 2 && it.kind === 'stroke') {
        return it.points.some((p) => pointInPolygonNorm(p, lassoPts));
      }
      const b = getStrokeBounds(it.points, it, canvasW, canvasH, zoom);
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      return pointInPolygonNorm([cx, cy], lassoPts) ||
        pointInPolygonNorm([b.minX, b.minY], lassoPts) ||
        pointInPolygonNorm([b.maxX, b.maxY], lassoPts);
    })
    .map((it) => it.id);
}

export function transformSelectedItems(items, oldBox, newBox) {
  const ow = Math.max(0.01, oldBox.bw);
  const oh = Math.max(0.01, oldBox.bh);
  const nw = Math.max(0.015, newBox.maxX - newBox.minX);
  const nh = Math.max(0.015, newBox.maxY - newBox.minY);
  const scaleAvg = (nw / ow + nh / oh) / 2;

  return items.map((it) => {
    const newPts = (it.points || []).map((p) => [
      Number(Math.max(0, Math.min(1, newBox.minX + ((p[0] - oldBox.minX) / ow) * nw)).toFixed(4)),
      Number(Math.max(0, Math.min(1, newBox.minY + ((p[1] - oldBox.minY) / oh) * nh)).toFixed(4)),
    ]);
    const next = { ...it, points: newPts };
    if (it.fontSize) {
      next.fontSize = Math.max(10, Math.min(120, Math.round(it.fontSize * scaleAvg)));
    }
    if (it.maxWidth) {
      next.maxWidth = Number((it.maxWidth * (nw / ow)).toFixed(4));
    }
    if (it.width) {
      next.width = Math.max(1, Math.min(36, Number((it.width * scaleAvg).toFixed(1))));
    }
    return next;
  });
}

export function rotateItemsAroundBox(items, box, degrees = 90) {
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return items.map((it) => ({
    ...it,
    points: (it.points || []).map(([x, y]) => {
      const dx = x - cx;
      const dy = y - cy;
      return [
        Number(Math.max(0, Math.min(1, cx + dx * cos - dy * sin)).toFixed(4)),
        Number(Math.max(0, Math.min(1, cy + dx * sin + dy * cos)).toFixed(4)),
      ];
    }),
  }));
}

export function flipItemsInBox(items, box, axis = 'h') {
  return items.map((it) => ({
    ...it,
    points: (it.points || []).map(([x, y]) => [
      axis === 'h' ? Number((box.minX + box.maxX - x).toFixed(4)) : x,
      axis === 'v' ? Number((box.minY + box.maxY - y).toFixed(4)) : y,
    ]),
  }));
}

export function isHorizontalBarStroke(points) {
  if (!points || points.length < 3) return false;
  const { bw, bh } = getStrokeBounds(points);
  return bw > 0.065 && bh < 0.038 && bw / Math.max(0.004, bh) > 3.6;
}

export function groupStrokesByRow(strokes) {
  const withBounds = strokes.map((s) => ({ s, ...getStrokeBounds(s.points) })).sort((a, b) => a.minY - b.minY);
  const rows = [];
  for (const item of withBounds) {
    let placed = false;
    for (const row of rows) {
      const overlap = Math.min(row.maxY, item.maxY) - Math.max(row.minY, item.minY);
      const minH = Math.max(0.01, Math.min(row.maxY - row.minY, item.maxY - item.minY));
      if (
        overlap > -0.012 ||
        Math.abs((row.minY + row.maxY) / 2 - (item.minY + item.maxY) / 2) < Math.max(0.03, minH * 0.6)
      ) {
        row.items.push(item.s);
        row.minY = Math.min(row.minY, item.minY);
        row.maxY = Math.max(row.maxY, item.maxY);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push({ minY: item.minY, maxY: item.maxY, items: [item.s] });
  }
  return rows.map((r) => r.items);
}

function isStraightStroke(pts) {
  if (!pts || pts.length < 2) return false;
  let pathLen = 0;
  for (let i = 1; i < pts.length; i += 1) {
    pathLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  const endDist = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
  return endDist > 0.01 && pathLen < endDist * 1.18;
}

function detectSingleSymbolPair(a, b) {
  const ba = getStrokeBounds(a.points);
  const bb = getStrokeBounds(b.points);
  const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX);
  if (overlapX < -0.005) return null;
  if (!isStraightStroke(a.points) || !isStraightStroke(b.points)) return null;

  const aHoriz = ba.bw > ba.bh * 2.0 && ba.bh < 0.025;
  const bHoriz = bb.bw > bb.bh * 2.0 && bb.bh < 0.025;
  const aVert = ba.bh > ba.bw * 2.0 && ba.bw < 0.025;
  const bVert = bb.bh > bb.bw * 2.0 && bb.bw < 0.025;

  if ((aHoriz && bVert) || (aVert && bHoriz)) {
    const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY);
    if (overlapY > -0.005) return '+';
  }
  if (aHoriz && bHoriz && ba.bw < 0.07 && bb.bw < 0.07) {
    const dy = Math.abs((ba.minY + ba.maxY) / 2 - (bb.minY + bb.maxY) / 2);
    if (dy > 0.004 && dy < 0.04) return '=';
  }
  const daX = a.points[a.points.length - 1][0] - a.points[0][0];
  const daY = a.points[a.points.length - 1][1] - a.points[0][1];
  const dbX = b.points[b.points.length - 1][0] - b.points[0][0];
  const dbY = b.points[b.points.length - 1][1] - b.points[0][1];
  if (Math.abs(daX) > 0.008 && Math.abs(daY) > 0.01 && Math.abs(dbX) > 0.008 && Math.abs(dbY) > 0.01) {
    const sA = daY / daX;
    const sB = dbY / dbX;
    if (sA * sB < -0.25 && Math.abs(sA) < 4 && Math.abs(sB) < 4) return '×';
  }
  return null;
}

export function splitRowIntoTokensWithSymbols(rowStrokes) {
  const sorted = rowStrokes.map((s) => ({ s, ...getStrokeBounds(s.points) })).sort((a, b) => a.minX - b.minX);
  const tokens = [];
  let currentInk = [];

  const flushInk = () => {
    if (currentInk.length > 0) {
      tokens.push({ type: 'ocr', strokes: currentInk.slice() });
      currentInk = [];
    }
  };

  for (let i = 0; i < sorted.length; i += 1) {
    const cur = sorted[i];
    const next = sorted[i + 1];

    if (next) {
      const afterNext = sorted[i + 2];
      const overlapsThird = afterNext && afterNext.minX < Math.max(cur.maxX, next.maxX) - 0.002;
      if (!overlapsThird) {
        const sym2 = detectSingleSymbolPair(cur.s, next.s);
        if (sym2) {
          flushInk();
          tokens.push({ type: 'symbol', text: sym2, strokes: [cur.s, next.s] });
          i += 1;
          continue;
        }
      }
    }

    const prev = sorted[i - 1];
    const overlapsPrev = prev && prev.maxX > cur.minX + 0.002;
    const overlapsNext = next && next.minX < cur.maxX - 0.002;
    if (!overlapsPrev && !overlapsNext && isStraightStroke(cur.s.points)) {
      const pts = cur.s.points;
      const dx = pts[pts.length - 1][0] - pts[0][0];
      const dy = pts[pts.length - 1][1] - pts[0][1];
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx > 0.008 && ady > 0.022 && dx * dy < 0 && ady / adx >= 0.55 && ady / adx <= 4.2) {
        flushInk();
        tokens.push({ type: 'symbol', text: '/', strokes: [cur.s] });
        continue;
      }
      if (cur.bw > 0.012 && cur.bw < 0.065 && cur.bh < 0.015 && cur.bw > cur.bh * 2.5) {
        flushInk();
        tokens.push({ type: 'symbol', text: '-', strokes: [cur.s] });
        continue;
      }
    }
    currentInk.push(cur.s);
  }
  flushInk();
  return tokens;
}

export function renderStrokesCropDataUrl(strokes) {
  let minX = 1, maxX = 0, minY = 1, maxY = 0;
  for (const s of strokes) {
    for (const p of s.points || []) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
  }
  const pad = 0.04;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(1, maxX + pad);
  maxY = Math.min(1, maxY + pad);

  const bw = Math.max(0.12, maxX - minX);
  const bh = Math.max(0.08, maxY - minY);
  const off = document.createElement('canvas');
  off.width = 480;
  off.height = Math.max(180, Math.round(480 * (bh / bw)));
  const octx = off.getContext('2d');
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, off.width, off.height);
  octx.strokeStyle = '#0f172a';
  octx.lineWidth = Math.max(6, off.height * 0.045);
  octx.lineCap = 'round';
  octx.lineJoin = 'round';

  for (const s of strokes) {
    const pts = (s.points || []).map((p) => [
      ((p[0] - minX) / bw) * off.width,
      ((p[1] - minY) / bh) * off.height,
    ]);
    if (pts.length === 0) continue;
    octx.beginPath();
    octx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      octx.lineTo(pts[i][0], pts[i][1]);
    }
    if (pts.length === 1) octx.lineTo(pts[0][0] + 1, pts[0][1] + 1);
    octx.stroke();
  }
  return { dataUrl: off.toDataURL('image/png'), minX, minY };
}

export function measureHandwrittenNormalizedWidth(canvas, text, fontSize, zoom = 1) {
  const rect = canvas ? canvas.getBoundingClientRect() : null;
  const w = Math.max(360, rect?.width || 900);
  const h = Math.max(240, rect?.height || 520);
  const baseScale = Math.max(0.7, Math.min(1.6, w / 900)) * zoom;
  const fSize = Math.round((fontSize || 32) * baseScale);

  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `600 ${fSize}px "Segoe Script", "Bradley Hand", "Comic Sans MS", cursive`;
  return {
    wordW: probe.measureText(text).width / w,
    spaceW: probe.measureText(' ').width / w,
    lineStepY: Math.max(0.068, (fSize * 1.42) / h),
  };
}

export async function recognizeStrokesNativeOrCloud(strokes, { cssW, cssH, aspect, captionTarget, serverUrl, geminiApiKey }) {
  const { dataUrl } = renderStrokesCropDataUrl(strokes);
  let recognized = '';

  if (window.NativeBridge && typeof window.NativeBridge.recognizeInk === 'function') {
    try {
      const inkPayload = JSON.stringify(
        strokes.map((s) => ({
          points: (s.points || []).map((p, idx) => ({
            x: Math.round(p[0] * cssW),
            y: Math.round(p[1] * cssH),
            t: (s.createdAt || Date.now()) + idx * 12,
          })),
        }))
      );
      const lang = captionTarget === 'hi' ? 'hi' : 'en-US';
      recognized = await new Promise((resolve) => {
        window._onInkRecognized = (res) => resolve(res || '');
        window.NativeBridge.recognizeInk(inkPayload, lang);
        setTimeout(() => resolve(''), 3500);
      });
    } catch {
      recognized = '';
    }
  }

  if (!recognized && window.WindowsApp && typeof window.WindowsApp.recognizeInk === 'function') {
    try {
      recognized = (await window.WindowsApp.recognizeInk(
        strokes.map((s) => s.points || []),
        captionTarget === 'hi' ? 'hi-IN' : 'en-US',
        aspect
      )) || '';
    } catch {
      recognized = '';
    }
  }

  if (!recognized && serverUrl) {
    try {
      const resp = await fetch(`${serverUrl}/api/ocr-handwriting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strokes: strokes.map((s) => s.points || []),
          imageDataUrl: dataUrl,
          aspect,
          lang: captionTarget === 'hi' ? 'hi-IN' : 'en-US',
          apiKey: geminiApiKey || '',
        }),
      });
      const data = await resp.json();
      if (data.ok && data.text) recognized = data.text.trim();
    } catch {}
  }

  return recognized;
}
