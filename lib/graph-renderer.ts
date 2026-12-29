import type { Viewport } from '@/hooks/use-graph';

export interface GraphStyle {
    /** Device pixels per CSS pixel. */
    dpr: number;
    labels?: boolean;
}

const COLORS = {
    background: '#ffffff',
    minor: '#f1f3f7',
    major: '#dde2eb',
    axis: '#4b5563',
    label: '#4b5563',
};

export function isValidViewport(vp: Viewport): boolean {
    return (
        Number.isFinite(vp.xMin + vp.xMax + vp.yMin + vp.yMax) &&
        vp.xMax > vp.xMin &&
        vp.yMax > vp.yMin
    );
}

/**
 * Gives both axes the same scale, so circles stay round, while keeping the
 * visible area. A graph saved on a wide screen stays readable on a phone, and
 * resizing back and forth returns to exactly the same view.
 */
export function fitAspect(vp: Viewport, width: number, height: number): Viewport {
    if (width <= 0 || height <= 0 || !isValidViewport(vp)) return vp;
    const perPixel = Math.sqrt(((vp.xMax - vp.xMin) * (vp.yMax - vp.yMin)) / (width * height));
    const cx = (vp.xMin + vp.xMax) / 2;
    const cy = (vp.yMin + vp.yMax) / 2;
    const halfX = (perPixel * width) / 2;
    const halfY = (perPixel * height) / 2;
    return { xMin: cx - halfX, xMax: cx + halfX, yMin: cy - halfY, yMax: cy + halfY };
}

/** Gridline spacing in {1, 2, 5} x 10^k, at least `minPx` apart. */
export function gridStep(span: number, pixels: number, minPx: number): { major: number; minor: number } {
    const raw = (span * minPx) / pixels;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    if (norm <= 1) return { major: mag, minor: mag / 5 };
    if (norm <= 2) return { major: 2 * mag, minor: mag / 2 };
    if (norm <= 5) return { major: 5 * mag, minor: mag };
    return { major: 10 * mag, minor: 2 * mag };
}

function tickLabel(value: number, step: number): string {
    const abs = Math.abs(value);
    if (abs >= 1e6 || step < 1e-5) {
        const digits = Math.max(0, Math.min(8, Math.floor(Math.log10(abs)) - Math.floor(Math.log10(step))));
        return value.toExponential(digits).replace('-', '−').replace('e+', 'e').replace('e-', 'e−');
    }
    const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return value.toFixed(decimals).replace('-', '−');
}

export function drawGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    vp: Viewport,
    { dpr, labels = true }: GraphStyle
): void {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, width, height);
    const xSpan = vp.xMax - vp.xMin;
    const ySpan = vp.yMax - vp.yMin;
    const { major, minor } = gridStep(ySpan, height, (labels ? 72 : 36) * dpr);
    const line = Math.max(1, Math.round(dpr));
    const half = (line % 2) / 2;
    const toX = (x: number) => ((x - vp.xMin) / xSpan) * width;
    const toY = (y: number) => height - ((y - vp.yMin) / ySpan) * height;
    const crisp = (v: number) => Math.round(v) + half;

    const lines = (step: number, color: string) => {
        ctx.beginPath();
        for (let k = Math.ceil(vp.xMin / step); k * step <= vp.xMax; k++) {
            ctx.moveTo(crisp(toX(k * step)), 0);
            ctx.lineTo(crisp(toX(k * step)), height);
        }
        for (let k = Math.ceil(vp.yMin / step); k * step <= vp.yMax; k++) {
            ctx.moveTo(0, crisp(toY(k * step)));
            ctx.lineTo(width, crisp(toY(k * step)));
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = line;
        ctx.stroke();
    };
    if (labels) lines(minor, COLORS.minor);
    lines(major, COLORS.major);

    const axisX = toX(0);
    const axisY = toY(0);
    ctx.beginPath();
    if (axisX >= 0 && axisX <= width) {
        ctx.moveTo(crisp(axisX), 0);
        ctx.lineTo(crisp(axisX), height);
    }
    if (axisY >= 0 && axisY <= height) {
        ctx.moveTo(0, crisp(axisY));
        ctx.lineTo(width, crisp(axisY));
    }
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = Math.max(1, 1.25 * dpr);
    ctx.stroke();
    if (!labels) return;

    // Numbers sit next to the axes and stick to the edge when an axis is off screen.
    // The white outline keeps them (and minus signs) readable over gridlines.
    const pad = 5 * dpr;
    ctx.font = `${11.5 * dpr}px ui-sans-serif, system-ui, sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4 * dpr;
    ctx.strokeStyle = COLORS.background;
    ctx.fillStyle = COLORS.label;
    const text = (s: string, x: number, y: number) => {
        ctx.strokeText(s, x, y);
        ctx.fillText(s, x, y);
    };

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const rowY = Math.max(pad, Math.min(height - 18 * dpr, axisY + pad));
    for (let k = Math.ceil(vp.xMin / major); k * major <= vp.xMax; k++) {
        if (k === 0) continue;
        const s = tickLabel(k * major, major);
        const x = toX(k * major);
        const w = ctx.measureText(s).width / 2;
        if (x - w > 2 * dpr && x + w < width - 2 * dpr) text(s, x, rowY);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let k = Math.ceil(vp.yMin / major); k * major <= vp.yMax; k++) {
        if (k === 0) continue;
        const s = tickLabel(k * major, major);
        const y = toY(k * major);
        if (y < 10 * dpr || y > height - 10 * dpr) continue;
        const w = ctx.measureText(s).width;
        text(s, Math.max(w + pad, Math.min(width - pad, axisX - pad)), y);
    }
    if (axisX > 0 && axisX < width && axisY > 0 && axisY < height) {
        ctx.textBaseline = 'top';
        text('0', axisX - pad, axisY + pad);
    }
}

/** Rasterizers slow down sharply on one huge path; many short ones look identical. */
const MAX_PATH_SEGMENTS = 80;

/**
 * Strokes engine segments. Neighbouring segments are joined into one line:
 * far fewer path operations, and no visible seams at the joints.
 */
export function strokeSegments(
    ctx: CanvasRenderingContext2D,
    v: Float32Array,
    color: string,
    lineWidth: number,
    scale = 1
): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let lastX = NaN;
    let lastY = NaN;
    let count = 0;
    for (let i = 0; i + 3 < v.length; i += 4) {
        if (v[i] !== lastX || v[i + 1] !== lastY) {
            if (count > MAX_PATH_SEGMENTS) {
                ctx.stroke();
                ctx.beginPath();
                count = 0;
            }
            ctx.moveTo(v[i] * scale, v[i + 1] * scale);
        }
        lastX = v[i + 2];
        lastY = v[i + 3];
        ctx.lineTo(lastX * scale, lastY * scale);
        count++;
    }
    ctx.stroke();
}
