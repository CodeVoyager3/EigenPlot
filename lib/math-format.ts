/**
 * Sample utility added for verifying Cortex PR Guard automated review.
 * Formats math coordinates and equation labels consistently for UI tooltips.
 */
export function formatCoordinatePair(x: number, y: number, precision = 4): string {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return '(undefined, undefined)';
    }

    const clean = (value: number): string => {
        if (Math.abs(value) < 1e-9) return '0';
        return Number(value.toFixed(precision)).toString();
    };

    return `(${clean(x)}, ${clean(y)})`;
}

export function normalizeWhitespace(expression: string): string {
    return expression.trim().replace(/\s+/g, ' ');
}
