"""
Synthetic dataset generator for fine-tuning Flan-T5-Small on EigenPlot's 5 math grammars:
  1. Explicit functions: y = f(x)
  2. Implicit curves:    F(x, y) = 0
  3. Polar curves:       r = f(theta)
  4. 1D ODE slope field: dy/dx = f(x, y)
  5. 2D vector field:    vec(P(x, y), Q(x, y))

Usage:
  python ml/train/generate_dataset.py --count 4000 --out ml/train/dataset.jsonl
"""

import argparse
import json
import random
from pathlib import Path

PREFIX = "translate to eigenplot: "

VERBS = [
    "plot",
    "graph",
    "draw",
    "show",
    "build",
    "visualize",
    "sketch",
    "render",
    "create",
    "make",
]


def fmt_num(n: float) -> str:
    if abs(n - round(n)) < 1e-6:
        return str(int(round(n)))
    return f"{n:.2f}".rstrip("0").rstrip(".")


def gen_explicit(rng: random.Random) -> tuple[str, list[str], str]:
    v = rng.choice(VERBS)
    kind = rng.choice([
        "sin",
        "cos",
        "tan",
        "damped",
        "damped_env",
        "log",
        "log10",
        "exp",
        "parabola",
        "cubic",
        "gaussian",
        "sigmoid",
        "abs",
        "sqrt",
        "reciprocal",
        "fourier",
    ])

    if kind == "sin":
        a = rng.choice([1, 2, 3, 4, 0.5])
        w = rng.choice([1, 2, 3, 4, 0.5])
        prompt = f"{v} a sine wave with amplitude {a} and frequency {w}"
        return prompt, [f"y = {a}*sin({w}*x)"], f"Sine wave y = {a}*sin({w}*x)."

    if kind == "cos":
        a = rng.choice([1, 2, 3, 5])
        w = rng.choice([1, 2, 3])
        prompt = f"{v} a cosine wave amplitude {a} frequency {w}"
        return prompt, [f"y = {a}*cos({w}*x)"], f"Cosine wave y = {a}*cos({w}*x)."

    if kind == "tan":
        w = rng.choice([1, 2, 0.5])
        prompt = f"{v} a tangent function with frequency {w}"
        return prompt, [f"y = tan({w}*x)"], f"Tangent curve y = tan({w}*x)."

    if kind == "damped":
        a = rng.choice([2, 3, 4, 5])
        b = rng.choice([0.15, 0.2, 0.25, 0.3])
        w = rng.choice([2, 2.5, 3, 4])
        prompt = f"{v} a damped sine wave decaying at {b}"
        return (
            prompt,
            [f"y = {a}*exp(-{b}*abs(x))*sin({w}*x)"],
            "Damped harmonic oscillation.",
        )

    if kind == "damped_env":
        a = rng.choice([3, 4, 5])
        b = rng.choice([0.2, 0.25, 0.3])
        w = rng.choice([2.5, 3, 4])
        prompt = f"{v} a damped harmonic oscillator with its decay envelopes"
        return (
            prompt,
            [
                f"y = {a}*exp(-{b}*abs(x))*sin({w}*x)",
                f"y = {a}*exp(-{b}*abs(x))",
                f"y = -{a}*exp(-{b}*abs(x))",
            ],
            "Damped harmonic oscillator with upper and lower decay envelopes.",
        )

    if kind == "log":
        shift = rng.choice([0, 1, 2, -1])
        if shift == 0:
            return f"{v} a natural logarithmic graph", ["y = ln(x)"], "Natural logarithm y = ln(x)."
        sign = "+" if shift > 0 else "-"
        return (
            f"{v} a logarithmic curve shifted by {shift}",
            [f"y = ln(x {sign} {abs(shift)})"],
            f"Shifted natural logarithm y = ln(x {sign} {abs(shift)}).",
        )

    if kind == "log10":
        return f"{v} a base 10 logarithm graph", ["y = log10(x)"], "Base-10 logarithm y = log10(x)."

    if kind == "exp":
        k = rng.choice([0.5, 1, 2, -0.5, -1])
        label = "growth" if k > 0 else "decay"
        return f"{v} an exponential {label} curve with rate {k}", [f"y = exp({k}*x)"], f"Exponential {label} y = exp({k}*x)."

    if kind == "parabola":
        a = rng.choice([1, -1, 0.5, 2, -0.5])
        h = rng.choice([-3, -2, 0, 2, 3])
        k = rng.choice([-4, -2, 0, 2, 4])
        prompt = f"{v} a parabola with vertex at ({h}, {k}) and scale {a}"
        h_term = "x" if h == 0 else (f"(x - {h})" if h > 0 else f"(x + {abs(h)})")
        k_term = "" if k == 0 else (f" + {k}" if k > 0 else f" - {abs(k)}")
        return prompt, [f"y = {a}*{h_term}^2{k_term}"], f"Parabola with vertex ({h}, {k})."

    if kind == "cubic":
        c = rng.choice([1, 2, 3, 4])
        return f"{v} a cubic polynomial with roots", [f"y = x^3 - {c}*x"], f"Cubic curve y = x^3 - {c}*x."

    if kind == "gaussian":
        s = rng.choice([0.5, 1, 2])
        a = rng.choice([1, 3, 4])
        prompt = f"{v} a gaussian bell curve with sigma {s}"
        return prompt, [f"y = {a}*exp(-x^2/(2*{s}^2))"], "Gaussian normal distribution curve."

    if kind == "sigmoid":
        k = rng.choice([1, 2, 3])
        return f"{v} a sigmoid logistic curve with steepness {k}", [f"y = 1/(1 + exp(-{k}*x))"], "Logistic sigmoid curve."

    if kind == "abs":
        shift = rng.choice([0, 2, -2])
        if shift == 0:
            return f"{v} an absolute value v-shaped graph", ["y = abs(x)"], "Absolute value y = |x|."
        return f"{v} an absolute value graph shifted by {shift}", [f"y = abs(x - {shift})"], "Shifted absolute value."

    if kind == "sqrt":
        return f"{v} a square root function", ["y = sqrt(x)"], "Square root y = sqrt(x)."

    if kind == "reciprocal":
        a = rng.choice([1, 2, 4])
        return f"{v} a reciprocal hyperbola with vertical asymptote", [f"y = {a}/x"], f"Reciprocal curve y = {a}/x."

    return (
        f"{v} a fourier series square wave approximation",
        ["y = (4/pi)*(sin(x) + sin(3*x)/3 + sin(5*x)/5 + sin(7*x)/7)"],
        "4-term Fourier square wave approximation.",
    )


def gen_implicit(rng: random.Random) -> tuple[str, list[str], str]:
    v = rng.choice(VERBS)
    kind = rng.choice(["circle", "circle_shifted", "ellipse", "hyperbola", "heart", "lemniscate"])

    if kind == "circle":
        r = rng.choice([1, 2, 3, 4, 5, 6])
        return f"{v} a circle of radius {r}", [f"x^2 + y^2 = {r*r}"], f"Circle centered at origin with radius {r}."

    if kind == "circle_shifted":
        r = rng.choice([2, 3, 4])
        h = rng.choice([-3, -2, 2, 3])
        k = rng.choice([-3, -2, 2, 3])
        hx = f"(x - {h})" if h > 0 else f"(x + {abs(h)})"
        ky = f"(y - {k})" if k > 0 else f"(y + {abs(k)})"
        return (
            f"{v} a circle of radius {r} centered at ({h}, {k})",
            [f"{hx}^2 + {ky}^2 = {r*r}"],
            f"Circle radius {r} centered at ({h}, {k}).",
        )

    if kind == "ellipse":
        a = rng.choice([3, 4, 5, 6])
        b = rng.choice([2, 3, 4])
        return (
            f"{v} an ellipse with semi-axes {a} and {b}",
            [f"x^2/{a*a} + y^2/{b*b} = 1"],
            f"Ellipse with semi-axes {a} and {b}.",
        )

    if kind == "hyperbola":
        a = rng.choice([2, 3, 4])
        b = rng.choice([2, 3])
        return (
            f"{v} a hyperbola with semi-axes {a} and {b}",
            [f"x^2/{a*a} - y^2/{b*b} = 1"],
            "Implicit hyperbola.",
        )

    if kind == "heart":
        scale = rng.choice([1, 4])
        if scale == 1:
            return f"{v} an implicit heart curve", ["(x^2 + y^2 - 1)^3 = x^2*y^3"], "Implicit algebraic heart curve."
        return f"{v} a large heart shaped graph", ["(x^2 + y^2 - 4)^3 = 4*x^2*y^3"], "Scaled algebraic heart curve."

    a = rng.choice([3, 4, 5])
    return (
        f"{v} a lemniscate infinity curve",
        [f"(x^2 + y^2)^2 = {2*a*a}*(x^2 - y^2)"],
        "Lemniscate of Bernoulli.",
    )


def gen_polar(rng: random.Random) -> tuple[str, list[str], str]:
    v = rng.choice(VERBS)
    kind = rng.choice(["rose", "cardioid", "spiral", "limacon"])

    if kind == "rose":
        petals = rng.choice([3, 4, 5, 7, 8, 9])
        r = rng.choice([3, 4, 5])
        # cos(k*theta) has k petals when k is odd, but 2k when k is even
        k = petals if petals % 2 else petals // 2
        return f"{v} a {petals}-petal polar rose curve", [f"r = {r}*cos({k}*theta)"], f"{petals}-petal polar rose."

    if kind == "cardioid":
        a = rng.choice([2, 3, 4])
        return f"{v} a polar cardioid curve", [f"r = {a}*(1 - cos(theta))"], "Polar cardioid."

    if kind == "spiral":
        a = rng.choice([0.3, 0.5, 0.8])
        return f"{v} an archimedean polar spiral", [f"r = {a}*theta"], "Archimedean spiral."

    return f"{v} a polar limacon curve", ["r = 2 + 3*cos(theta)"], "Polar limacon."


def gen_vector_or_ode(rng: random.Random) -> tuple[str, list[str], str]:
    v = rng.choice(VERBS)
    kind = rng.choice(["pendulum", "vanderpol", "lotka", "rotation", "saddle", "slope"])

    if kind == "pendulum":
        damping = rng.choice([0.15, 0.2, 0.25, 0.3])
        return (
            f"{v} a damped pendulum phase portrait with damping {damping}",
            [f"vec(y, -sin(x) - {damping}*y)"],
            "Damped nonlinear pendulum phase portrait.",
        )

    if kind == "vanderpol":
        mu = rng.choice([0.5, 1, 1.5, 2])
        return (
            f"{v} a van der pol oscillator phase portrait with mu {mu}",
            [f"vec(y, {mu}*(1 - x^2)*y - x)"],
            "Van der Pol limit-cycle phase portrait.",
        )

    if kind == "lotka":
        return (
            f"{v} a lotka volterra predator prey vector field",
            ["vec(x*(1.5 - 0.5*y), y*(-1 + 0.5*x))"],
            "Lotka-Volterra predator-prey system.",
        )

    if kind == "rotation":
        return f"{v} a circular rotational vector field", ["vec(-y, x)"], "Rotational vector field."

    if kind == "saddle":
        return f"{v} a saddle point vector field", ["vec(x, -y)"], "Hyperbolic saddle vector field."

    slope_expr = rng.choice(["x - y", "sin(x) - 0.4*y", "x*y", "-x/y"])
    return (
        f"{v} a differential equation slope field for dy/dx = {slope_expr}",
        [f"dy/dx = {slope_expr}"],
        f"1D ODE slope field dy/dx = {slope_expr}.",
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=4000)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out", type=str, default="ml/train/dataset.jsonl")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    generators = [gen_explicit, gen_explicit, gen_implicit, gen_polar, gen_vector_or_ode]
    seen = set()
    rows = []

    attempts = 0
    while len(rows) < args.count and attempts < args.count * 10:
        attempts += 1
        gen = rng.choice(generators)
        prompt, equations, summary = gen(rng)
        key = prompt.lower()
        if key in seen:
            continue
        seen.add(key)
        rows.append(
            {
                "input": PREFIX + prompt,
                "target": json.dumps({"equations": equations, "summary": summary}, separators=(",", ":")),
            }
        )

    with out_path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row) + "\n")

    print(f"Wrote {len(rows)} unique training examples to {out_path}")


if __name__ == "__main__":
    main()
