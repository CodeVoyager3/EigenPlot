/**
 * Curve colours. Every one has at least 4.5:1 contrast on white and the order
 * alternates light/dark and warm/cool so neighbours stay distinct for
 * colour-blind readers.
 */
export const CURVE_COLORS = [
    { value: '#2f5fb3', name: 'Blue' },
    { value: '#c2405f', name: 'Rose' },
    { value: '#0b7a6f', name: 'Teal' },
    { value: '#a8560b', name: 'Amber' },
    { value: '#7338c9', name: 'Violet' },
    { value: '#1f2937', name: 'Ink' },
] as const;

export const INTERSECTION_COLOR = '#0a0a0a';

export function colorForIndex(index: number): string {
    return CURVE_COLORS[index % CURVE_COLORS.length].value;
}

export function colorName(value: string): string {
    return CURVE_COLORS.find((c) => c.value === value.toLowerCase())?.name ?? 'Custom color';
}
