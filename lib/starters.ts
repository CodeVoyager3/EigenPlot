import type { Viewport } from '@/hooks/use-graph';
import { colorForIndex } from '@/lib/graph-colors';

export interface Starter {
    name: string;
    hint: string;
    expressions: string[];
    viewport: Viewport;
    params?: Record<string, number>;
}

const square = (r: number): Viewport => ({ xMin: -r, xMax: r, yMin: -r, yMax: r });

export const STARTERS: Starter[] = [
    {
        name: 'Circle and line',
        hint: 'See where they cross',
        expressions: ['x^2 + y^2 = 16', 'y = x/2 + 1'],
        viewport: square(6),
    },
    {
        name: 'Sine wave with sliders',
        hint: 'Change a and b',
        expressions: ['y = a*sin(b*x)'],
        viewport: square(6),
        params: { a: 2, b: 1.5 },
    },
    {
        name: 'Parabola',
        hint: 'Roots and vertex',
        expressions: ['y = x^2 - 2*x - 3'],
        viewport: square(6),
    },
    {
        name: 'Rose curve',
        hint: 'Polar coordinates',
        expressions: ['r = 4*cos(5*theta)'],
        viewport: square(5),
    },
    {
        name: 'Pendulum',
        hint: 'Phase portrait',
        expressions: ['vec(y, -sin(x) - 0.25*y)'],
        viewport: square(6),
    },
];

export const starterEquations = (s: Starter) =>
    s.expressions.map((expression, i) => ({ expression, color: colorForIndex(i), visible: true }));
