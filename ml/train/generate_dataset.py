"""
Training sentences for Eigen.

  python ml/train/generate_dataset.py --count 60000 --out ml/train/dataset.jsonl

Every sentence is put together from meaning first (a circle with this centre and area) and
wording second (one of many ways to say that), so Eigen has to learn what words mean
instead of remembering whole sentences.

Answers copy the numbers of the sentence and leave the sums to eigen_text.tidy:
"circle with circumference 8 pi" is "x**2 + y**2 = (8/2)**2".

The sentences in tests/models.cases.mjs are the exam. Anything close to them is thrown away
here, otherwise the exam would only measure memory.
"""

import argparse
import json
import random
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "render-service"))
from eigen_text import NOTHING, SEPARATOR, tidy, to_model, training_form  # noqa: E402

R = random.Random()
pick = R.choice


def chance(p):
    return R.random() < p


def weighted(options):
    return R.choices([o for o, _ in options], [w for _, w in options])[0]


# ---------------------------------------------------------------- numbers

WORDS = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten"}


def posint(top=12):
    return R.randint(1, top) if chance(0.85) else R.randint(1, 60)


def num(negative=True, top=12):
    """A number as text. Mostly small whole numbers, as people type them."""
    kind = R.random()
    if kind < 0.78:
        s = str(posint(top))
    elif kind < 0.94:
        s = pick(["0.1", "0.2", "0.25", "0.3", "0.4", "0.5", "0.6", "0.75", "0.8", "1.2", "1.5", "1.8", "2.5", "3.5", "4.5", "0.05", "0.15", str(round(R.uniform(0.1, 9), 1))])
    else:
        s = f"{R.randint(1, 5)}/{R.randint(2, 9)}"
    return "-" + s if negative and chance(0.28) else s


def pos(top=12):
    return num(False, top)


def coord():
    return "0" if chance(0.15) else num(True, 9) if chance(0.9) else num(True, 30)


def say(n):
    """Sometimes a number is a word: three instead of 3."""
    if n.isdigit() and int(n) in WORDS and chance(0.12):
        return WORDS[int(n)]
    if n.startswith("-") and chance(0.15):
        return pick(["minus ", "negative "]) + n[1:]
    return n


def point(x, y):
    return weighted([(f"({x}, {y})", 7), (f"({x},{y})", 4), (f"{x}, {y}", 1), (f"x = {x}, y = {y}", 1), (f"the point ({x}, {y})", 3)])


def frac(n):
    """Fractions need brackets inside a product or power."""
    return f"({n})" if "/" in n or n.startswith("-") else n


# ---------------------------------------------------------------- formulas in words

NTH = {2: "second", 3: "third", 4: "fourth", 5: "fifth", 6: "sixth", 7: "seventh"}


def power_words(v, n):
    options = [(f"{v}^{n}", 4), (f"{v} to the power {n}", 1), (f"{v} to the power of {n}", 2), (f"{v} to the {NTH[n]}", 1), (f"{v} to the {NTH[n]} power", 1), (f"{v} raised to {n}", 1)]
    if n == 2:
        options = [(f"{v} squared", 7), (f"{v}^2", 5), (f"the square of {v}", 2), (f"{v}²", 1), (f"{v} to the power of 2", 1)]
    if n == 3:
        options = [(f"{v} cubed", 7), (f"{v}^3", 5), (f"the cube of {v}", 2), (f"{v} to the power of 3", 1), (f"{v} to the third power", 1)]
    return weighted(options)


FUNCTIONS = [
    # formula, names used as "NAME of x", names used as "NAME(x)" or "NAME x"
    ("sin({})", ["sine", "the sine", "sin"], ["sin", "sine"], 8),
    ("cos({})", ["cosine", "the cosine", "cos"], ["cos", "cosine"], 8),
    ("tan({})", ["tangent", "the tangent", "tan"], ["tan"], 4),
    ("sec({})", ["secant"], ["sec"], 1),
    ("csc({})", ["cosecant"], ["csc"], 1),
    ("cot({})", ["cotangent"], ["cot"], 1),
    ("asin({})", ["inverse sine", "arcsine"], ["arcsin", "asin"], 1),
    ("acos({})", ["inverse cosine", "arccosine"], ["arccos", "acos"], 1),
    ("atan({})", ["inverse tangent", "arctangent"], ["arctan", "atan"], 2),
    ("sinh({})", ["hyperbolic sine"], ["sinh"], 1),
    ("cosh({})", ["hyperbolic cosine"], ["cosh"], 1),
    ("tanh({})", ["hyperbolic tangent"], ["tanh"], 1),
    ("ln({})", ["the natural log", "natural logarithm", "natural log", "ln"], ["ln"], 6),
    ("log10({})", ["log base 10", "the common log", "base 10 logarithm"], ["log10"], 2),
    ("log2({})", ["log base 2", "the binary logarithm"], ["log2"], 1),
    ("sqrt({})", ["the square root", "square root", "root"], ["sqrt", "√"], 7),
    ("cbrt({})", ["the cube root", "cube root"], ["cbrt"], 2),
    ("abs({})", ["the absolute value", "absolute value", "the modulus"], ["abs"], 4),
    ("floor({})", ["the floor", "floor"], ["floor"], 1),
    ("ceil({})", ["the ceiling"], ["ceil"], 1),
    ("sign({})", ["the sign"], ["sign"], 1),
]


def atom(v="x"):
    """(words, formula) for something as simple as x, 3x or x squared."""
    kind = R.random()
    if kind < 0.34:
        return v, v
    if kind < 0.62:
        k = pos(9)
        words = weighted([(f"{k}{v}" if "/" not in k else f"{k} {v}", 6), (f"{k} {v}", 2), (f"{k} times {v}", 2), (f"{k}*{v}", 2), (f"{say(k)} {v}", 1)])
        if k == "2":
            words = pick([words, f"twice {v}", f"double {v}"])
        return words, f"{k}*{v}"
    n = R.choices([2, 3, 4, 5, 6, 7], [10, 6, 2, 1, 1, 0.4])[0]
    words = power_words(v, n)
    if chance(0.3):
        k = pos(9)
        return f"{say(k)} {words}" if not words.startswith("the") else f"{k} times {words}", f"{k}*{v}**{n}"
    return words, f"{v}**{n}"


def call(arg=None, v="x"):
    formula, of, direct, _ = R.choices(FUNCTIONS, [f[3] for f in FUNCTIONS])[0]
    words, inner = arg or atom(v)
    simple = re.fullmatch(r"[\w./*^ ]+", words) is not None
    text = weighted([(f"{pick(of)} of {words}", 5), (f"{pick(direct)}({words})", 5), (f"{pick(direct)} {words}", 2 if simple else 0)])
    return text, formula.format(inner)


def special(v="x"):
    words, inner = atom(v)
    k = pos(6)
    return weighted([
        ((pick([f"e to the {words}", f"e^({words})" if words != v else f"e^{v}", f"exp({words})", f"e to the power of {words}", f"the exponential of {words}"]), f"exp({inner})"), 4),
        ((pick([f"e to the minus {words}", f"e^-{v}" if words == v else f"e^(-{words})", f"e to the negative {words}", f"exp(-{words})"]), f"exp(-{inner})"), 3),
        ((pick([f"{k} to the {v}", f"{k}^{v}", f"{k} to the power {v}", f"{k} to the power of {v}", f"{k} raised to the {v}"]), f"{frac(k)}**{v}"), 3),
        ((pick([f"1/{v}", f"one over {v}", f"1 over {v}", f"the reciprocal of {v}", f"1 divided by {v}"]), f"1/{v}"), 3),
        ((pick([f"1/({words})", f"1 over ({words})", f"one over the quantity {words}"]), f"1/({inner})"), 1),
    ])


def term(v="x"):
    return weighted([(atom, 5), (lambda v: call(None, v), 5), (special, 2)])(v)


def formula(depth=2, v="x"):
    """A random formula and how somebody might say it."""
    if depth == 0 or chance(0.16):
        return term(v)
    (aw, a), (bw, b) = formula(depth - 1, v), term(v)
    c = pos(20)
    compound = re.search(r" [-+*/] | plus | minus | times | over | divided | added | sum | product ", f" {aw} ") is not None
    bracket = f"({aw})" if compound and chance(0.8) else f"the quantity {aw}" if compound else aw
    return weighted([
        ((pick([f"{aw} plus {c}", f"{aw} + {c}", f"{c} more than {aw}", f"{aw} increased by {c}"]), f"({a}) + {c}"), 5),
        ((pick([f"{aw} minus {c}", f"{aw} - {c}", f"{c} less than {aw}", f"{aw} decreased by {c}"]), f"({a}) - {c}"), 4),
        ((pick([f"{c} minus {bracket}", f"{c} - {bracket}"]), f"{c} - ({a})"), 2),
        ((pick([f"{aw} plus {bw}", f"{aw} + {bw}", f"the sum of {aw} and {bw}", f"{aw} added to {bw}", f"{aw} and {bw} added together"]), f"({a}) + ({b})"), 7),
        ((pick([f"{aw} minus {bw}", f"{aw} - {bw}", f"the difference of {aw} and {bw}", f"the difference between {aw} and {bw}"]), f"({a}) - ({b})"), 4),
        ((pick([f"{bracket} times {bw}", f"{bracket} * {bw}", f"the product of {aw} and {bw}", f"{bracket} multiplied by {bw}"]), f"({a})*({b})"), 7),
        ((pick([f"{bracket} divided by {bw}", f"{bracket} over {bw}", f"{bracket} / ({bw})", f"the ratio of {aw} to {bw}", f"the quotient of {aw} and {bw}"]), f"({a})/({b})"), 5),
        ((pick([f"half of {bracket}", f"one half of {bracket}", f"half {bracket}"]), f"1/2*({a})"), 1),
        ((pick([f"a third of {bracket}", f"one third of {bracket}"]), f"1/3*({a})"), 1),
        ((pick([f"a quarter of {bracket}", f"one fourth of {bracket}"]), f"1/4*({a})"), 0.6),
        ((pick([f"twice {bracket}", f"double {bracket}", f"two times {bracket}"]), f"2*({a})"), 1),
        ((pick([f"{c} times {bracket}", f"{c} * {bracket}"]), f"{c}*({a})"), 2),
        ((pick([f"negative {bracket}", f"minus {bracket}", f"the opposite of {bracket}"]), f"-({a})"), 1.5),
        ((pick([f"the square of {bracket}", f"{bracket} squared"]), f"({a})**2"), 1.5),
        (call((aw if not compound else pick([f"({aw})", f"the quantity {aw}"]), a)), 3),
    ])


def subject(words):
    """A formula on its own, or dressed up."""
    return weighted([
        (words, 5), (f"y = {words}", 4), (f"y equals {words}", 4), (f"f(x) = {words}", 3), (f"the function {words}", 2),
        (f"y is {words}", 2), (f"the curve y = {words}", 1), (f"the graph of {words}", 2), (f"the equation y = {words}", 1),
        (f"a function where y is {words}", 1), (f"the curve where y equals {words}", 1), (f"f of x equals {words}", 1),
    ])


def gen_formula():
    words, f = formula(R.choices([0, 1, 2], [3, 5, 3])[0])
    return subject(words), [f"y = {f}"]


# ---------------------------------------------------------------- calculus

def basics():
    """(words, f, f', f'', antiderivative): each as text, with the sums left undone."""
    k, n = R.randint(2, 9), R.randint(2, 7)
    c = str(k)
    w = pick([f"{k}x", f"{k} x", f"{k}*x"])
    table = [
        ((power_words("x", n), f"x**{n}", f"{n}*x**{n - 1}" if n > 2 else "2*x", f"{n}*{n - 1}*x**{n - 2}" if n > 3 else "3*2*x" if n == 3 else "2", f"x**{n + 1}/{n + 1}"), 8),
        ((f"{c}{power_words('x', n)}" if chance(0.5) else f"{c} {power_words('x', n)}", f"{c}*x**{n}", f"{c}*{n}*x**{n - 1}" if n > 2 else f"{c}*2*x", f"{c}*{n}*{n - 1}*x**{n - 2}" if n > 3 else f"{c}*3*2*x" if n == 3 else f"{c}*2", f"{c}*x**{n + 1}/{n + 1}"), 5),
        ((w, f"{c}*x", c, "0", f"{c}*x**2/2"), 3),
        (("x", "x", "1", "0", "x**2/2"), 1),
        ((pick(["sin(x)", "sine", "sin x", "the sine of x", "sine of x"]), "sin(x)", "cos(x)", "-sin(x)", "-cos(x)"), 4),
        ((pick(["cos(x)", "cosine", "cos x", "the cosine of x", "cosine of x"]), "cos(x)", "-sin(x)", "-cos(x)", "sin(x)"), 4),
        ((pick([f"sin({w})", f"the sine of {w}", f"sin {w}"]), f"sin({c}*x)", f"{c}*cos({c}*x)", f"-{c}**2*sin({c}*x)", f"-cos({c}*x)/{c}"), 4),
        ((pick([f"cos({w})", f"the cosine of {w}", f"cos {w}"]), f"cos({c}*x)", f"-{c}*sin({c}*x)", f"-{c}**2*cos({c}*x)", f"sin({c}*x)/{c}"), 4),
        ((pick(["e^x", "e to the x", "exp(x)", "the exponential function"]), "exp(x)", "exp(x)", "exp(x)", "exp(x)"), 3),
        ((pick([f"e^({w})", f"e to the {w}", f"exp({w})"]), f"exp({c}*x)", f"{c}*exp({c}*x)", f"{c}**2*exp({c}*x)", f"exp({c}*x)/{c}"), 3),
        ((pick(["e^-x", "e to the minus x", "exp(-x)"]), "exp(-x)", "-exp(-x)", "exp(-x)", "-exp(-x)"), 2),
        ((pick(["ln(x)", "ln x", "the natural logarithm of x", "log x"]), "ln(x)", "1/x", "-1/x**2", "x*ln(x) - x"), 3),
        ((pick(["sqrt(x)", "the square root of x", "root x"]), "sqrt(x)", "1/(2*sqrt(x))", "-1/(4*x**(3/2))", "2/3*x**(3/2)"), 2),
        ((pick(["1/x", "one over x", "1 over x"]), "1/x", "-1/x**2", "2/x**3", "ln(abs(x))"), 2),
        ((pick(["tan(x)", "tan x", "the tangent function"]), "tan(x)", "1/cos(x)**2", "2*tan(x)/cos(x)**2", "-ln(abs(cos(x)))"), 1.5),
        ((pick(["sinh(x)", "hyperbolic sine"]), "sinh(x)", "cosh(x)", "sinh(x)", "cosh(x)"), 0.5),
    ]
    return weighted(table)


def combined():
    """A sum, product or chain of basics, as (words, f, f'). None for what is not needed."""
    a, b = basics(), basics()
    kind = R.random()
    if kind < 0.5 or a[1] == b[1]:
        return a
    c = str(R.randint(1, 9))
    if kind < 0.68:
        sign, word = pick([("+", "plus"), ("-", "minus")])
        words = pick([f"{a[0]} {sign} {b[0]}", f"{a[0]} {word} {b[0]}"])
        return words, *(f"({a[i]}) {sign} ({b[i]})" for i in range(1, 5))
    if kind < 0.76:
        sign = pick("+-")
        return f"{a[0]} {sign} {c}", f"({a[1]}) {sign} {c}", a[2], a[3], f"({a[4]}) {sign} {c}*x"
    if kind < 0.92:
        words = pick([f"{a[0]} times {b[0]}", f"{a[0]} * {b[0]}", f"the product of {a[0]} and {b[0]}"])
        return words, f"({a[1]})*({b[1]})", f"({a[2]})*({b[1]}) + ({a[1]})*({b[2]})", None, None
    inner, d, w = pick([("x**2", "2*x", "x^2"), ("x**3", "3*x**2", "x^3"), ("x**2", "2*x", "x squared")])
    outer, words = pick([(("sin({})", "cos({})"), "sin({})"), (("cos({})", "-sin({})"), "cos({})"), (("exp({})", "exp({})"), "e^({})"), (("ln({})", "1/({})"), "ln({})")])
    return words.format(w), outer[0].format(inner), f"({outer[1].format(inner)})*{d}", None, None


def called(words):
    """How a sentence mentions the function it works on."""
    return weighted([(words, 5), (f"y = {words}", 3), (f"f(x) = {words}", 2), (f"y equals {words}", 1), (f"the function {words}", 1)])


def gen_calculus():
    words, f, d1, d2, integral = combined()
    of = called(words)
    kind = weighted([("d1", 7), ("d2", 2), ("int", 4), ("both", 2), ("tangent", 4), ("normal", 2), ("both_int", 1)])
    if kind == "d2" and d2:
        return pick([f"second derivative of {of}", f"the second derivative of {of}", f"differentiate {of} twice", f"2nd derivative of {of}", f"f'' when f(x) = {words}", f"concavity function (second derivative) of {of}"]), [f"y = {d2}"]
    if kind in ("int", "both_int") and integral:
        if kind == "both_int":
            return pick([f"{words} and its integral", f"{words} together with its antiderivative"]), [f"y = {f}", f"y = {integral}"]
        return pick([f"integral of {of}", f"the antiderivative of {of}", f"integrate {of}", f"an antiderivative of {of}", f"indefinite integral of {of}", f"the integral of {of} dx", f"area function of {of}"]), [f"y = {integral}"]
    if kind in ("tangent", "normal"):
        a = str(R.choice([0, 1, 1, 2, 2, 3, 4, 5, -1, -2, -3]))
        if re.search(r"ln|sqrt|log|/x", f) and int(a) < 1:
            a = "1"
        put = lambda e: re.sub(r"\bx\b", frac(a), e)  # noqa: E731
        where = pick([f"at x = {a}", f"at x={a}", f"where x = {a}", f"at x equals {a}", f"when x is {a}", f"at the point where x is {a}"])
        slope = put(d1)
        if kind == "normal":
            if slope in ("0", "-sin(0)"):
                return gen_calculus()
            return pick([f"normal line to {of} {where}", f"the normal to {of} {where}", f"line perpendicular to {of} {where}", f"normal of {of} {where}"]), [f"y = {put(f)} - 1/({slope})*(x - {a})"]
        text = pick([f"tangent line to {of} {where}", f"tangent to {of} {where}", f"the tangent of the curve {of} {where}", f"line tangent to {of} {where}", f"line that touches {of} {where}", f"tangent line of {of} {where}"])
        line = f"y = {put(f)} + ({slope})*(x - {a})"
        if chance(0.25):
            return pick([f"{called(words)} and its tangent line {where}", f"{words} with the tangent {where}", f"{called(words)} together with its tangent {where}"]), [f"y = {f}", line]
        return text, [line]
    if kind == "both":
        return pick([f"{words} and its derivative", f"{of} together with its derivative", f"{words} with its slope function", f"compare {words} with its derivative", f"both {words} and the derivative of it"]), [f"y = {f}", f"y = {d1}"]
    return pick([f"derivative of {of}", f"the derivative of {of}", f"differentiate {of}", f"d/dx of {words}", f"d/dx {words}", f"slope function of {of}", f"rate of change of {of}", f"first derivative of {of}", f"f' when f(x) = {words}", f"gradient function of {of}", f"derivative graph of {of}", f"how fast {words} changes"]), [f"y = {d1}"]


# ---------------------------------------------------------------- changing known functions

BASES = [
    (["x^2", "x squared", "the parabola y = x^2", "the basic parabola", "the squaring function"], lambda u: f"({u})**2", 6),
    (["x^3", "x cubed", "the cubic function", "the cubic y = x^3"], lambda u: f"({u})**3", 4),
    (["sqrt(x)", "the square root of x", "the square root function"], lambda u: f"sqrt({u})", 5),
    (["|x|", "the absolute value of x", "the absolute value function", "abs(x)"], lambda u: f"abs({u})", 5),
    (["sin(x)", "sine", "the sine curve", "a sine wave", "sin x"], lambda u: f"sin({u})", 6),
    (["cos(x)", "cosine", "the cosine curve", "cos x"], lambda u: f"cos({u})", 5),
    (["tan(x)", "the tangent function"], lambda u: f"tan({u})", 2),
    (["e^x", "the exponential function", "e to the x"], lambda u: f"exp({u})", 5),
    (["2^x", "two to the x"], lambda u: f"2**({u})", 3),
    (["ln(x)", "the natural log", "ln x", "the natural logarithm function"], lambda u: f"ln({u})", 5),
    (["1/x", "the reciprocal function", "one over x"], lambda u: f"1/({u})", 4),
    (["1/x^2", "one over x squared"], lambda u: f"1/({u})**2", 2),
    (["the cube root of x", "cbrt(x)", "the cube root function"], lambda u: f"cbrt({u})", 2),
    (["floor(x)", "the floor function"], lambda u: f"floor({u})", 1),
    (["x^4", "x to the fourth"], lambda u: f"({u})**4", 1),
]


def gen_transform():
    names, f, _ = R.choices(BASES, [b[2] for b in BASES])[0]
    words = pick(names)
    if not words.startswith(("the ", "a ")) and chance(0.35):
        words = pick([f"y = {words}", f"f(x) = {words}", f"the graph of {words}"])
    u, wrap, steps, used = "x", "{}", [], set()
    for _ in range(R.choices([1, 2, 3], [6, 4, 1])[0]):
        n, op = pos(9), weighted([("side", 5), ("height", 5), ("flip_x", 2), ("flip_y", 2), ("tall", 2.5), ("wide", 1.5), ("origin", 0.6)])
        group = {"flip_x": "flip", "flip_y": "flip", "origin": "flip"}.get(op, op)
        if group in used:
            continue
        used.add(group)
        unit = pick(["", "", " units", f" unit{'s' if n != '1' else ''}"])
        if op == "side":
            way, sign = pick([("right", "-"), ("left", "+")])
            steps.append(pick([f"shifted {way} by {n}", f"shifted {n}{unit} {way}", f"moved {n}{unit} to the {way}", f"translated {way} {n}{unit}", f"moved {way} {n}", f"shifted {n}{unit} to the {way}"]))
            u = u.replace("x", f"(x {sign} {n})")
        elif op == "height":
            way, sign = pick([("up", "+"), ("down", "-")])
            steps.append(pick([f"shifted {way} by {n}", f"moved {way} {n}{unit}", f"shifted {n}{unit} {way}", f"{'raised' if sign == '+' else 'lowered'} by {n}", f"translated {way} {n}{unit}", f"moved {n}{unit} {way}"]))
            wrap = f"({wrap}) {sign} {n}"
        elif op == "flip_x":
            steps.append(pick(["reflected in the x axis", "flipped upside down", "reflected across the x-axis", "flipped over the x axis", "mirrored in the x axis", "turned upside down"]))
            wrap = f"-({wrap})"
        elif op == "flip_y":
            steps.append(pick(["reflected in the y axis", "flipped left to right", "reflected across the y-axis", "flipped over the y axis", "mirrored in the y axis"]))
            u = u.replace("x", "(-x)")
        elif op == "origin":
            steps.append(pick(["rotated 180 degrees about the origin", "reflected through the origin"]))
            u, wrap = u.replace("x", "(-x)"), f"-({wrap})"
        elif op == "tall":
            if chance(0.65):
                steps.append(pick([f"stretched vertically by {n}", f"scaled vertically by {n}", f"made {n} times taller", f"stretched {n} times vertically", f"with its height multiplied by {n}", f"vertically stretched by a factor of {n}"]))
                wrap = f"{frac(n)}*({wrap})"
            else:
                steps.append(pick([f"compressed vertically by a factor of {n}", f"squashed vertically by {n}", f"made {n} times shorter"]))
                wrap = f"({wrap})/{frac(n)}"
        else:
            if chance(0.5):
                steps.append(pick([f"stretched horizontally by {n}", f"made {n} times wider", f"stretched horizontally by a factor of {n}"]))
                u = u.replace("x", f"(x/{frac(n)})")
            else:
                steps.append(pick([f"compressed horizontally by {n}", f"squeezed horizontally by a factor of {n}", f"made {n} times narrower"]))
                u = u.replace("x", f"({frac(n)}*x)")
    how = steps[0] if len(steps) == 1 else pick([", ", " and ", " then ", ", then "]).join(steps) if len(steps) == 2 else f"{steps[0]}, {steps[1]} and {steps[2]}"
    text = pick([f"{words} {how}", f"{words} {how}", f"{words}, {how}", f"take {words}, {how}"])
    mirror = re.fullmatch(r"(?:reflected|mirrored|flipped) (.*axis)", how)
    if mirror and chance(0.35):
        axis = mirror.group(1).split(" ", 1)[1]
        text = pick([f"mirror image of {words} in {axis}", f"{words} after a flip over {axis}"])
    return text, [f"y = {wrap.format(f(u))}"]


def gen_inverse():
    a, b = str(R.randint(2, 12)), str(R.randint(1, 15))
    words, f = weighted([
        ((pick([f"{a}x + {b}", f"{a}x plus {b}", f"{a} x + {b}"]), f"(x - {b})/{a}"), 5),
        ((pick([f"{a}x - {b}", f"{a}x minus {b}"]), f"(x + {b})/{a}"), 4),
        ((f"{a}x", f"x/{a}"), 1),
        ((pick([f"x/{a}", f"x over {a}"]), f"{a}*x"), 1),
        ((pick([f"x/{a} + {b}"]), f"{a}*(x - {b})"), 1.5),
        ((pick([f"x + {b}", f"x plus {b}"]), f"x - {b}"), 1),
        ((pick(["exp(x)", "the exponential function", "e to the power x"]), "ln(x)"), 2),
        ((pick(["ln(x)", "ln x", "the natural log", "the natural logarithm"]), "exp(x)"), 3),
        ((pick([f"{a}^x", f"{a} to the x", f"{a} to the power x"]), f"ln(x)/ln({a})"), 2.5),
        ((pick([f"log base {a} of x"]), f"{a}**x"), 1.5),
        ((pick(["x^3", "x cubed"]), "cbrt(x)"), 2),
        ((pick([f"x^3 + {b}", f"x cubed plus {b}"]), f"cbrt(x - {b})"), 1.5),
        ((pick([f"x^2", "x squared"]), "sqrt(x)"), 2),
        ((pick([f"x^2 + {b}", f"x squared plus {b}"]), f"sqrt(x - {b})"), 1.5),
        ((pick(["sqrt(x)", "the square root of x"]), "x**2"), 1.5),
        ((pick([f"e^({a}x)", f"e to the {a}x"]), f"ln(x)/{a}"), 1.5),
        ((pick(["sin(x)", "sine", "sin x"]), "asin(x)"), 1.5),
        ((pick(["cos(x)", "cosine"]), "acos(x)"), 1),
        ((pick(["tan(x)", "tangent"]), "atan(x)"), 1),
        ((pick([f"{a}/x", f"{a} over x"]), f"{a}/x"), 1),
    ])
    of = called(words)
    return pick([f"inverse of {of}", f"the inverse function of {of}", f"inverse function of {of}", f"the function that undoes {words}", f"{words} inverted as a function", f"f inverse when f(x) = {words}", f"swap x and y in y = {words}", f"what undoes {words}"]), [f"y = {f}"]


# ---------------------------------------------------------------- circles and conics

def centre_words(h, k):
    return pick([f"center {point(h, k)}", f"centered at {point(h, k)}", f"centred at {point(h, k)}", f"centre at {point(h, k)}", f"around {point(h, k)}", f"with its center at {point(h, k)}", f"with midpoint {point(h, k)}"])


def circle(h, k, r2):
    left = "x**2" if h == "0" else f"(x - {h})**2"
    right = "y**2" if k == "0" else f"(y - {k})**2"
    return f"{left} + {right} = {r2}"


def gen_circle():
    h, k, r = (coord(), coord(), pos(10))
    at_origin = chance(0.5)
    if at_origin:
        h = k = "0"
    where = "" if at_origin and chance(0.7) else pick([" at the origin", " centered at the origin", " around the origin"]) if at_origin else " " + centre_words(h, k)
    R2 = f"{frac(r)}**2"
    name = pick(["circle", "circle", "circle", "round circle", "ring"])
    kind = weighted([("radius", 4), ("size", 5), ("through", 3), ("ends", 3), ("touch", 3), ("half", 4), ("locus", 4), ("two", 2), ("corner", 1.5), ("square", 1)])
    if kind == "radius":
        return pick([f"{name}{where} with radius {r}", f"{name} of radius {r}{where}", f"{name} radius {r}{where}", f"{name}{where} whose radius is {r}", f"radius {r} {name}{where}", f"{name}{where} that is {r} units in radius"]), [circle(h, k, R2)]
    if kind == "size":
        n = pos(40)
        return weighted([
            ((pick([f"{name}{where} with diameter {n}", f"{name} {n} units across{where}", f"{name} of diameter {n}{where}", f"{name}{where} that is {n} wide"]), [circle(h, k, f"({n}/2)**2")]), 3),
            ((pick([f"{name}{where} with area {n} pi", f"{name}{where} whose area is {n}π", f"{name} of area {n}pi{where}", f"{name}{where} covering an area of {n} pi"]), [circle(h, k, n)]), 3),
            ((pick([f"{name}{where} with area {n}", f"{name}{where} whose area is {n}", f"{name}{where} that has an area of {n} square units"]), [circle(h, k, f"{n}/pi")]), 2),
            ((pick([f"{name}{where} with circumference {n} pi", f"{name} of circumference {n}π{where}", f"{name}{where} with a perimeter of {n} pi"]), [circle(h, k, f"({n}/2)**2")]), 3),
            ((pick([f"{name}{where} with circumference {n}", f"{name}{where} that is {n} around"]), [circle(h, k, f"({n}/(2*pi))**2")]), 2),
        ])
    if kind == "through":
        p, q = num(), num()
        return pick([f"{name}{where} through {point(p, q)}", f"{name}{where} that passes through {point(p, q)}", f"{name}{where} going through {point(p, q)}", f"{name}{where} with {point(p, q)} on it"]), [circle(h, k, f"({p} - {h})**2 + ({q} - {k})**2")]
    if kind == "ends":
        a, b, c, d = coord(), coord(), coord(), coord()
        h2, k2 = f"({a} + {c})/2", f"({b} + {d})/2"
        left, right = f"(x - ({h2}))**2", f"(y - ({k2}))**2"
        return pick([f"{name} whose diameter goes from ({a}, {b}) to ({c}, {d})", f"{name} with diameter endpoints ({a}, {b}) and ({c}, {d})", f"{name} where ({a}, {b}) and ({c}, {d}) are opposite points", f"{name} with the segment from ({a}, {b}) to ({c}, {d}) as its diameter"]), [f"{left} + {right} = (({c} - {a})**2 + ({d} - {b})**2)/4"]
    if kind == "touch":
        h, k = num(), num()
        axis, r2 = pick([("x", f"{frac(k)}**2"), ("y", f"{frac(h)}**2")])
        return pick([f"{name} centered at ({h}, {k}) that touches the {axis} axis", f"{name} with centre ({h}, {k}) just touching the {axis}-axis", f"{name} tangent to the {axis}-axis centered at ({h}, {k})", f"{name} around ({h}, {k}) which is tangent to the {axis} axis"]), [circle(h, k, r2)]
    if kind == "corner":
        where, sx, sy = pick([("first", "", ""), ("second", "-", ""), ("third", "-", "-"), ("fourth", "", "-")])
        return pick([f"{name} of radius {r} touching both axes in the {where} quadrant", f"{name} tangent to both axes with radius {r} in the {where} quadrant", f"{name} with radius {r} that fits into the corner of the {where} quadrant"]), [circle(sx + r, sy + r, R2)]
    if kind == "half":
        side = pick(["upper", "lower", "right", "left"])
        names = {"upper": ["top half", "upper half", "upper semicircle"], "lower": ["bottom half", "lower half", "lower semicircle"], "right": ["right half"], "left": ["left half"]}[side]
        sign = "" if side in ("upper", "right") else "-"
        n = pick(names)
        size = pick([f"radius {r}", f"radius {r}", f"diameter {r}"])
        r2 = R2 if size.startswith("rad") else f"({r}/2)**2"
        text = pick([f"{n} of radius {r}" if "circle" in n else f"{n} of a circle of {size}", f"{n} of a {size} circle" if "circle" not in n else f"{n} with {size}", f"the {n} of a circle with {size}{where}" if "circle" not in n else f"{n}{where} with {size}"])
        if f"with {size}{where}" not in text and f"{n}{where} with" not in text:
            h = k = "0"
        if text.startswith(n) and f"{n} of radius" in text:
            r2 = R2
        if side in ("upper", "lower"):
            return text, [f"y = {k} {'+' if not sign else '-'} sqrt({r2} - (x - {h})**2)" if (h, k) != ("0", "0") else f"y = {sign}sqrt({r2} - x**2)"]
        return text, [f"x = {h} {'+' if not sign else '-'} sqrt({r2} - (y - {k})**2)" if (h, k) != ("0", "0") else f"x = {sign}sqrt({r2} - y**2)"]
    if kind == "locus":
        h, k = num(), num()
        target = pick([f"({h}, {k})", f"({h}, {k})", "the origin"])
        if target == "the origin":
            h = k = "0"
        return pick([f"all points {r} away from {target}", f"every point at a distance of {r} from {target}", f"points whose distance to {target} is {r}", f"set of points {r} units from {target}", f"the locus of points that are {r} from {target}", f"everything exactly {r} units away from {target}"]), [circle(h, k, R2)]
    if kind == "square":
        return pick([f"x squared plus y squared equals {r}", f"the curve where x^2 and y^2 add up to {r}", f"sum of the squares of x and y is {r}", f"x² + y² = {r}"]), [f"x**2 + y**2 = {r}"]
    radii = sorted({pos(9) for _ in range(R.choice([2, 2, 3]))}, key=lambda s: eval(s))
    if len(radii) < 2:
        radii = ["2", "5"]
    listing = ", ".join(radii[:-1]) + " and " + radii[-1]
    return pick([f"concentric circles with radii {listing}{where}", f"circles of radius {listing}{where}", f"{WORDS[len(radii)]} circles{where} with radius {listing}", f"rings of radius {listing} with the same center{where}"]), [circle(h, k, f"{frac(q)}**2") for q in radii]


def gen_conic():
    h, k = ("0", "0") if chance(0.6) else (coord(), coord())
    where = "" if (h, k) == ("0", "0") else " " + centre_words(h, k)
    X = "x**2" if h == "0" else f"(x - {h})**2"
    Y = "y**2" if k == "0" else f"(y - {k})**2"
    a, b = pos(9), pos(9)
    A, B = f"{frac(a)}**2", f"{frac(b)}**2"
    kind = weighted([("ellipse", 8), ("hyperbola", 4), ("product", 3), ("focus", 3), ("vertex", 4), ("roots", 4), ("side", 2), ("through3", 2), ("foci", 1.5)])
    if kind == "ellipse":
        ratio, rw = pick([("2", "twice"), ("3", "three times"), ("4", "four times")])
        return weighted([
            ((pick([f"ellipse{where} with semi-axes {a} and {b}", f"ellipse{where} with a = {a} and b = {b}", f"ellipse{where} reaching {a} sideways and {b} up", f"oval{where} with horizontal radius {a} and vertical radius {b}"]), [f"{X}/{A} + {Y}/{B} = 1"]), 4),
            ((pick([f"ellipse{where} that is {a} wide and {b} tall", f"ellipse{where} with width {a} and height {b}", f"oval {a} across and {b} high{where}", f"ellipse{where} with major axis {a} and minor axis {b}"]), [f"{X}/({a}/2)**2 + {Y}/({b}/2)**2 = 1"]), 4),
            ((pick([f"ellipse{where} {a} tall and {rw} as wide", f"oval with height {a} that is {rw} as wide as it is tall{where}"]), [f"{X}/({a}*{ratio}/2)**2 + {Y}/({a}/2)**2 = 1"]), 1.5),
            ((pick([f"ellipse{where} {rw} as high as wide with a width of {a}", f"oval of width {a}{where}, {rw} as tall"]), [f"{X}/({a}/2)**2 + {Y}/({a}*{ratio}/2)**2 = 1"]), 1.2),
            ((pick([f"ellipse crossing the x axis at ±{a} and the y axis at ±{b}".replace("±", "plus or minus "), f"ellipse through ({a}, 0) and (0, {b})"]), [f"x**2/{A} + y**2/{B} = 1"]), 2),
        ])
    if kind == "foci":
        c, extra = R.randint(1, 5), R.randint(1, 5)
        a = str(c + extra)
        return pick([f"ellipse with foci at (-{c}, 0) and ({c}, 0) and semi-major axis {a}", f"ellipse with foci (-{c}, 0), ({c}, 0) going through ({a}, 0)"]), [f"x**2/{a}**2 + y**2/({a}**2 - {c}**2) = 1"]
    if kind == "hyperbola":
        if chance(0.7):
            return pick([f"hyperbola{where} with a = {a} and b = {b}", f"hyperbola{where} opening left and right with semi-axes {a} and {b}", f"horizontal hyperbola{where} with a={a}, b={b}"]), [f"{X}/{A} - {Y}/{B} = 1"]
        return pick([f"hyperbola{where} opening up and down with a = {a} and b = {b}", f"vertical hyperbola{where} with a={a}, b={b}"]), [f"{Y}/{A} - {X}/{B} = 1"]
    if kind == "product":
        c = num()
        return pick([f"x times y equals {c}", f"xy = {c}", f"curve where the product of x and y is {c}", f"points where x multiplied by y gives {c}", f"hyperbola xy = {c}", f"all pairs of numbers whose product is {c}", f"rectangular hyperbola with constant {c}"]), [f"x*y = {c}"]
    if kind == "focus":
        h, k, d = coord(), num(), num()
        if k.startswith("-") and eval(k) == eval(d) or eval(k) == eval(d):
            d = str(eval(k) - 2) if "/" not in k else "0"
        line = pick([f"y = {d}", f"y={d}", f"the line y = {d}"])
        return pick([f"parabola with focus ({h}, {k}) and directrix {line}", f"points with the same distance to ({h}, {k}) and {line}", f"parabola whose focus is ({h}, {k}) and whose directrix is {line}", f"locus of points equidistant from ({h}, {k}) and {line}", f"all points as close to ({h}, {k}) as to {line}"]), [f"y = (x - {h})**2/(2*({k} - {d})) + ({k} + {d})/2"]
    if kind == "vertex":
        h, k, p, q, s = num(), num(), num(), num(), num()
        if eval(p) == eval(h):
            p = str(eval(h) + 2) if "/" not in h else "7"
        u = f"(x - {h})**2"
        return weighted([
            ((pick([f"parabola with vertex ({h}, {k}) through ({p}, {q})", f"parabola that has its vertex at ({h}, {k}) and passes through ({p}, {q})", f"quadratic with turning point ({h}, {k}) going through ({p}, {q})"]), [f"y = ({q} - {k})/({p} - {h})**2*{u} + {k}"]), 3),
            ((pick([f"parabola with vertex ({h}, {k})", f"quadratic with its turning point at ({h}, {k})", f"parabola whose lowest point is ({h}, {k})", f"parabola with minimum at ({h}, {k})", f"parabola opening up from ({h}, {k})"]), [f"y = {u} + {k}"]), 3),
            ((pick([f"parabola opening down with vertex ({h}, {k})", f"parabola whose highest point is ({h}, {k})", f"upside down parabola with its top at ({h}, {k})", f"parabola with maximum at ({h}, {k})"]), [f"y = -{u} + {k}"]), 3),
            ((pick([f"parabola with vertex ({h}, {k}) and a = {s}", f"parabola with vertex at ({h}, {k}) and scale {s}", f"parabola with leading coefficient {s} and vertex ({h}, {k})"]), [f"y = {s}*{u} + {k}"]), 2),
        ])
    if kind == "roots":
        n = R.choice([2, 2, 3, 3, 4])
        roots = [str(v) for v in R.sample(range(-7, 9), n)]
        listing = ", ".join(roots[:-1]) + pick([" and ", " and ", ", "]) + roots[-1]
        product = "*".join(f"(x - {v})" if v != "0" else "x" for v in roots)
        name = {2: ["quadratic", "parabola"], 3: ["cubic", "cubic polynomial"], 4: ["quartic", "fourth degree polynomial"]}[n] + ["polynomial", "function"]
        s = num()
        if chance(0.3):
            return pick([f"{pick(name)} with roots {listing} and leading coefficient {s}", f"{pick(name)} that is zero at {listing} scaled by {s}"]), [f"y = {s}*{product}"]
        return pick([f"{pick(name)} with roots {listing}", f"{pick(name)} that is zero at {listing}", f"{pick(name)} crossing the x axis at {listing}", f"{pick(name)} with x intercepts {listing}", f"{pick(name)} with zeros at x = {listing}", f"{pick(name)} whose solutions are {listing}"]), [f"y = {product}"]
    if kind == "through3":
        p, q = R.sample([v for v in range(-6, 8) if v], 2)
        c = num()
        return pick([f"parabola through ({p}, 0), ({q}, 0) and (0, {c})", f"quadratic with roots {p} and {q} and y intercept {c}", f"parabola crossing x at {p} and {q} and y at {c}"]), [f"y = {c}/({p}*{q})*(x - {p})*(x - {q})"]
    way, sign = pick([("right", ""), ("left", "-")])
    h, k = (coord(), coord()) if chance(0.5) else ("0", "0")
    at = "" if (h, k) == ("0", "0") else f" with vertex ({h}, {k})"
    return pick([f"parabola opening to the {way}{at}", f"sideways parabola opening {way}{at}", f"parabola lying on its side facing {way}{at}"]), [f"x = {sign}(y - {k})**2 + {h}" if at else f"x = {sign}y**2"]


# ---------------------------------------------------------------- lines and plain relations

CONVERT = [("fahrenheit", "celsius", "(x - 32)*5/9"), ("celsius", "kelvin", "x + 273.15"), ("kelvin", "celsius", "x - 273.15"), ("miles", "kilometers", "1.609*x"), ("kilometers", "miles", "x/1.609"), ("feet", "inches", "12*x"), ("inches", "centimeters", "2.54*x"), ("centimeters", "inches", "x/2.54"), ("meters", "feet", "3.281*x"), ("kilograms", "pounds", "2.205*x"), ("pounds", "kilograms", "x/2.205"), ("hours", "minutes", "60*x"), ("minutes", "seconds", "60*x"), ("weeks", "days", "7*x"), ("degrees", "radians", "pi/180*x"), ("radians", "degrees", "180/pi*x"), ("years", "months", "12*x")]


def gen_line():
    m, c, p, q, s, t = num(), num(), coord(), coord(), coord(), coord()
    if eval(p) == eval(s):
        s = str(R.choice([10, -10, 11]))
    a, b = num(), num()
    name = pick(["line", "line", "straight line", "linear function", "linear graph"])
    old = pick([f"y = {m}x + {c.lstrip('-')}", f"y = {m}x", f"y={m}x-{c.lstrip('-')}"])
    return weighted([
        ((pick([f"{name} with slope {m} and y intercept {c}", f"{name} with gradient {m} crossing the y axis at {c}", f"{name} that starts at {c} on the y axis and has slope {m}", f"{name} with slope {m} through (0, {c})", f"slope {m} {name} with intercept {c}", f"{name} that rises {m} for every step right and crosses y at {c}"]), [f"y = {m}*x + {c}"]), 4),
        ((pick([f"{name} through ({p}, {q}) with slope {m}", f"{name} with gradient {m} passing through ({p}, {q})", f"{name} of slope {m} going through ({p}, {q})", f"{name} that contains ({p}, {q}) and has slope {m}"]), [f"y = {m}*(x - {p}) + {q}"]), 4),
        ((pick([f"{name} through ({p}, {q}) and ({s}, {t})", f"{name} connecting ({p}, {q}) and ({s}, {t})", f"{name} from ({p}, {q}) to ({s}, {t})", f"{name} that passes through the points ({p}, {q}) and ({s}, {t})", f"{name} joining ({p},{q}) with ({s},{t})"]), [f"y = ({t} - {q})/({s} - {p})*(x - {p}) + {q}"]), 4),
        ((pick([f"{name} crossing the x axis at {a} and the y axis at {b}", f"{name} that cuts x at {a} and y at {b}", f"{name} with intercepts x = {a} and y = {b}", f"{name} with x-intercept {a} and y-intercept {b}", f"{name} hitting the axes at ({a}, 0) and (0, {b})"]), [f"y = {b} - {b}/{frac(a)}*x"]), 4),
        ((pick([f"{name} parallel to {old} through ({p}, {q})", f"{name} through ({p}, {q}) parallel to {old}"]), [f"y = {m}*(x - {p}) + {q}"]), 2),
        ((pick([f"{name} perpendicular to {old} through ({p}, {q})", f"{name} at a right angle to {old} passing through ({p}, {q})"]), [f"y = -1/{frac(m)}*(x - {p}) + {q}"]), 2),
        ((pick([f"horizontal line at height {c}", f"flat line at y = {c}", f"horizontal line through (0, {c})", f"constant function {c}"]), [f"y = {c}"]), 1.5),
        ((pick([f"vertical line at {c}", f"vertical line through x = {c}", f"line straight up at x = {c}"]), [f"x = {c}"]), 1.5),
        ((pick([f"points where x plus y is {c}", f"x and y add to {c}", f"pairs of numbers whose sum is {c}", f"everywhere x + y equals {c}", f"the line where x and y sum to {c}"]), [f"x + y = {c}"]), 2),
        ((pick([f"points where x minus y is {c}", f"x is {c} more than y", f"the difference between x and y is {c}"]), [f"x - y = {c}"]), 1),
        ((pick([f"{a}x + {b}y = {c}".replace("+ -", "- "), f"{a} x plus {b} y equals {c}", f"line with equation {a}x + {b}y = {c}".replace("+ -", "- ")]), [f"{a}*x + {b}*y = {c}"]), 2),
        (conversion(), 1.6),
    ])


def conversion():
    a, b, f = pick(CONVERT)
    return pick([f"graph for converting {a} to {b}", f"line that turns {a} into {b}", f"{a} to {b} conversion line", f"{b} as a function of {a}", f"formula for {b} from {a}"]), [f"y = {f}"]


def gen_abs():
    n, a, b = pos(9), pos(6), pos(6)
    return weighted([
        ((pick([f"|x| + |y| = {n}", f"absolute value of x plus absolute value of y equals {n}", f"diamond with corners {n} from the origin", f"diamond shape where |x| and |y| sum to {n}", f"rotated square reaching {n} on each axis", f"rhombus |x| + |y| = {n}"]), [f"abs(x) + abs(y) = {n}"]), 4),
        ((pick([f"diamond {a} wide and {b} tall in each direction", f"rhombus |x|/{a} + |y|/{b} = 1", f"diamond reaching {a} along x and {b} along y"]), [f"abs(x)/{frac(a)} + abs(y)/{frac(b)} = 1"]), 1.5),
        ((pick([f"v shape with its corner at ({a}, {b})", f"absolute value graph with vertex ({a}, {b})", f"v-shaped graph with lowest point ({a}, {b})"]), [f"y = abs(x - {a}) + {b}"]), 2),
        ((pick([f"upside down v with its tip at ({a}, {b})", f"tent shape with peak ({a}, {b})"]), [f"y = -abs(x - {a}) + {b}"]), 1),
    ])


# ---------------------------------------------------------------- waves

def gen_wave():
    f, name = pick([("sin", pick(["sine wave", "sine curve", "sine function", "sinusoid", "sin wave"])), ("sin", "wave"), ("cos", pick(["cosine wave", "cosine", "cosine curve", "cos function"]))])
    A, k, c, T = pos(9), pos(9), pos(9), pos(12)
    lo = R.randint(-6, 6)
    hi = lo + R.randint(1, 10)
    lohi = f"({hi} - {lo})/2*{f}"
    mid = f"({hi} + {lo})/2"
    period = pick([(T, f"2*pi/{frac(T)}*x"), (T, f"2*pi/{frac(T)}*x"), ("pi", "2*x"), ("2 pi", "x"), ("4π", "x/2"), (f"{T} pi", f"2/{frac(T)}*x"), ("pi/2", "4*x")])
    n1, n2 = R.randint(2, 15), R.randint(2, 15)
    return weighted([
        ((pick([f"{name} with amplitude {A} and period {period[0]}", f"{name} of height {A} repeating every {period[0]}", f"{name} {A} high with a period of {period[0]}", f"{name} with period {period[0]} and amplitude {A}"]), [f"y = {A}*{f}({period[1]})"]), 4),
        ((pick([f"{name} with period {period[0]}", f"{name} that repeats every {period[0]} units", f"{name} with wavelength {period[0]}"]), [f"y = {f}({period[1]})"]), 3),
        ((pick([f"{name} going from {lo} to {hi}", f"{name} oscillating between {lo} and {hi}", f"{name} with minimum {lo} and maximum {hi}", f"{name} that ranges from {lo} to {hi}", f"{name} with a low of {lo} and a high of {hi}", f"{name} moving up and down between {lo} and {hi}"]), [f"y = {lohi}(x) + {mid}"]), 4),
        ((pick([f"{name} oscillating between {lo} and {hi} with period {period[0]}", f"{name} with minimum {lo}, maximum {hi} and period {period[0]}", f"{name} from {lo} up to {hi} repeating every {period[0]}"]), [f"y = {lohi}({period[1]}) + {mid}"]), 3),
        ((pick([f"{name} with {k} cycles from 0 to 2 pi", f"{name} with {k} full waves between 0 and 2π", f"{name} that repeats {k} times in 2 pi", f"{name} that does {k} complete cycles every 2 pi"]), [f"y = {f}({k}*x)"]), 3),
        ((pick([f"{k} hz {name}", f"{name} with a frequency of {k} hertz", f"{name} at {k} cycles per second", f"{k} hertz {name} with time on the x axis", f"{name} with {k} cycles per unit"]), [f"y = {f}(2*pi*{k}*x)"]), 3),
        ((pick([f"{k} hz {name} with amplitude {A}", f"{name} of amplitude {A} at {k} hertz"]), [f"y = {A}*{f}(2*pi*{k}*x)"]), 1.5),
        ((pick([f"{name} with amplitude {A} and angular frequency {k}", f"{name} with amplitude {A} and frequency {k}", f"{A} sin {k}x wave" if f == "sin" else f"{A} cos {k}x wave"]), [f"y = {A}*{f}({k}*x)"]), 3),
        ((pick([f"{name} with amplitude {A}, frequency {k} and vertical shift {c}", f"{name} with amplitude {A} and frequency {k} raised by {c}"]), [f"y = {A}*{f}({k}*x) + {c}"]), 2),
        ((pick([f"sum of sin({n1}x) and sin({n2}x)", f"two sine waves added, sin {n1}x and sin {n2}x", f"interference of sin({n1}x) and sin({n2}x)", f"sin({n1}x) combined with sin({n2}x)", f"beat pattern of sin({n1}x) plus sin({n2}x)"]), [f"y = sin({n1}*x) + sin({n2}*x)"]), 3),
        (harmonic(), 2.5),
        ((pick([f"square wave with period {T}", f"square wave repeating every {T}"]), [f"y = sign(sin(2*pi/{frac(T)}*x))"]), 1.5),
        ((pick([f"square wave using sign of {f}({k}x)", f"the sign of {f}({k}x)", f"{f}({k}x) turned into a square wave with sign"]), [f"y = sign({f}({k}*x))"]), 2),
        ((pick([f"square wave of height {A}", f"square wave switching between -{A} and {A}"]), [f"y = {A}*sign(sin(x))"]), 1),
        ((pick([f"triangle wave", f"triangle wave from arcsine of sine", "zigzag triangle wave"]), ["y = 2/pi*asin(sin(x))"]), 0.5),
        ((pick([f"triangle wave with amplitude {A}", f"triangle wave of height {A}"]), [f"y = {A}*2/pi*asin(sin(x))"]), 1),
        ((pick([f"sawtooth wave with period {T}", f"sawtooth repeating every {T}", f"ramp wave with period {T}"]), [f"y = x/{frac(T)} - floor(x/{frac(T)})"]), 1.5),
        ((pick(["fractional part of x", "the decimal part of x", "a sawtooth wave", "x without its whole number part"]), ["y = x - floor(x)"]), 0.8),
        ((pick([f"fractional part of {k}x", f"{k}x minus its floor"]), [f"y = {k}*x - floor({k}*x)"]), 1),
        (damped(f, name), 3),
        ((pick([f"absolute value of a {name}", f"rectified {name}", f"{name} with the negative parts flipped up"]), [f"y = abs({f}(x))"]), 1),
        ((pick([f"{name} whose amplitude grows like x", f"{name} getting taller as x grows", f"x times a {name}"]), [f"y = x*{f}(x)"]), 1),
        ((pick([f"amplitude modulated wave with carrier {n1 + 8} and signal {k}", f"am signal with carrier frequency {n1 + 8} and message frequency {k}"]), [f"y = (1 + 0.5*cos({k}*x))*cos({n1 + 8}*x)"]), 0.8),
    ])


def harmonic():
    k, j = R.choice([2, 3, 4, 5, 7]), R.choice([2, 3, 4, 5, 6])
    f = pick(["sin", "cos"])
    part = {2: ["half", "one half"], 3: ["one third", "a third"], 4: ["a quarter", "one fourth"], 5: ["a fifth", "one fifth"], 6: ["a sixth", "one sixth"]}[j]
    return pick([f"{f}(x) plus {pick(part)} of {f}({k}x)", f"{f} x and {pick(part)} of {f} {k}x added together", f"the sum of {f}(x) and {f}({k}x)/{j}", f"{f}(x) + {f}({k}x)/{j}", f"fundamental {f}(x) with a harmonic {f}({k}x) at {pick(part)} strength"]), [f"y = {f}(x) + {f}({k}*x)/{j}"]


def damped(f, name):
    A, w, b = pos(9), pos(9), pick(["0.1", "0.15", "0.2", "0.25", "0.3", "0.4", "0.5", "1"])
    return weighted([
        ((pick([f"damped {name} with amplitude {A}, frequency {w} and decay {b}", f"decaying {name} starting at {A} with frequency {w} and decay rate {b}", f"{name} with amplitude {A} and frequency {w} fading at rate {b}"]), [f"y = {A}*exp(-{b}*x)*{f}({w}*x)"]), 4),
        ((pick([f"damped {name} with frequency {w} and decay {b}", f"{name} of frequency {w} dying out at rate {b}", f"exponentially decaying {name}, rate {b}, frequency {w}"]), [f"y = exp(-{b}*x)*{f}({w}*x)"]), 3),
        ((pick([f"damped {name} with amplitude {A}, frequency {w}, decay {b} and its envelope", f"damped {name}, amplitude {A}, frequency {w}, decay {b}, with both envelopes"]), [f"y = {A}*exp(-{b}*x)*{f}({w}*x)", f"y = {A}*exp(-{b}*x)", f"y = -{A}*exp(-{b}*x)"]), 1.5),
    ])


# ---------------------------------------------------------------- growth, decay, real life

THINGS = ["population", "bacteria colony", "town", "investment", "bank account", "virus", "fan base", "forest", "debt", "herd", "colony", "savings account", "channel's subscribers"]
SHRINK = ["car value", "medicine in the blood", "radioactive sample", "population", "battery charge", "substance", "laptop's value", "amount of caffeine"]
UNIT = ["year", "month", "day", "hour", "week", "minute"]


def gen_growth():
    A = str(R.choice([R.randint(1, 20), R.choice([20, 25, 30, 40, 50, 60, 75, 80, 100, 120, 150, 200, 250, 300, 400, 500, 800, 1000, 1500, 2000, 5000, 10000])]))
    p, T, u = str(R.choice([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 50])), str(R.randint(1, 20)), pick(UNIT)
    b, c, K = str(R.randint(2, 9)), str(R.randint(1, 30)), str(R.choice([5, 8, 10, 20, 50, 100, 200, 500, 1000]))
    k, v, h = pick(["0.1", "0.2", "0.3", "0.5", "0.8", "1", "1.5", "2"]), str(R.randint(5, 60)), str(R.randint(1, 100))
    g = pick([("9.8", ""), ("9.8", ""), ("9.81", " using g = 9.81"), ("10", " with g = 10"), ("10", " taking g as 10"), ("1.6", " on the moon where g = 1.6")])
    thing, loss = pick(THINGS), pick(SHRINK)
    pct = pick(["%", " percent", " per cent"])
    times = pick([("doubles", "2"), ("triples", "3"), ("quadruples", "4")])
    ball = pick(["ball", "rock", "stone", "rocket", "arrow"])
    up = pick(["thrown up", "launched upward", "shot straight up", "tossed upwards"])
    return weighted([
        ((pick([f"{thing} of {A} growing {p}{pct} every {u}", f"{thing} starting at {A} that grows by {p}{pct} a {u}", f"{A} growing at {p}{pct} per {u}", f"{thing} that begins at {A} and increases {p}{pct} each {u}", f"exponential growth from {A} at {p}{pct} a {u}"]), [f"y = {A}*(1 + {p}/100)**x"]), 5),
        ((pick([f"{loss} of {A} losing {p}{pct} every {u}", f"{loss} that starts at {A} and drops {p}{pct} per {u}", f"{A} shrinking by {p}{pct} each {u}", f"{loss} beginning at {A}, decreasing {p}{pct} a {u}"]), [f"y = {A}*(1 - {p}/100)**x"]), 4),
        ((pick([f"{thing} starting at {A} that {times[0]} every {T} {u}s", f"{thing} of {A} which {times[0]} each {T} {u}s", f"{A} that {times[0]} every {T} {u}s", f"something that starts with {A} and {times[0]} every {T} units"]), [f"y = {A}*{times[1]}**(x/{T})"]), 4),
        ((pick([f"curve that {times[0]} every unit and starts at {A}", f"exponential with value {A} at 0 that {times[0]} each step", f"exponential going through (0, {A}) which {times[0]} each time x goes up by 1"]), [f"y = {A}*{times[1]}**x"]), 2.5),
        ((pick([f"{loss} of {A} with a half-life of {T} {u}s", f"{loss} starting at {A} that halves every {T} {u}s", f"half life {T}, starting amount {A}", f"{A} grams decaying with half-life {T}", f"radioactive decay from {A} with half life {T}"]), [f"y = {A}*(1/2)**(x/{T})"]), 4),
        ((pick([f"{A} dollars at {p}{pct} compounded yearly", f"compound interest on {A} at {p}{pct} a year", f"investment of {A} earning {p}{pct} annual interest", f"{A} in a bank at {p}{pct} interest compounded annually"]), [f"y = {A}*(1 + {p}/100)**x"]), 3),
        ((pick([f"{A} dollars at {p}{pct} compounded monthly", f"{A} invested at {p}{pct} with monthly compounding"]), [f"y = {A}*(1 + {p}/100/12)**(12*x)"]), 1.5),
        ((pick([f"{A} growing continuously at rate {k}", f"continuous growth from {A} with rate {k}", f"exponential growth starting at {A} with rate {k}"]), [f"y = {A}*exp({k}*x)"]), 2),
        ((pick([f"{A} decaying exponentially at rate {k}", f"exponential decay from {A} with constant {k}", f"exponential decay starting at {A} with rate {k}"]), [f"y = {A}*exp(-{k}*x)"]), 2),
        ((pick([f"exponential through (0, {c}) and (1, {int(c) * int(b)})", f"exponential curve passing through (0, {c}) and (1, {int(c) * int(b)})"]), [f"y = {c}*({int(c) * int(b)}/{c})**x"]), 1),
        ((pick([f"logistic curve with limit {K}, steepness {k} and midpoint {c}", f"s curve levelling off at {K} with growth rate {k} centered at {c}", f"logistic growth up to {K} with rate {k} and midpoint x = {c}"]), [f"y = {K}/(1 + exp(-{k}*(x - {c})))"]), 2),
        ((pick([f"sigmoid with steepness {k}", f"logistic function with slope {k}", f"s-shaped curve with steepness {k}"]), [f"y = 1/(1 + exp(-{k}*x))"]), 1.5),
        ((pick([f"height of a {ball} {up} at {v} m/s{g[1]}", f"path of a {ball} {up} with speed {v}{g[1]}", f"{ball} {up} at {v} meters per second{g[1]}, height over time"]), [f"y = {v}*x - {g[0]}/2*x**2"]), 4),
        ((pick([f"{ball} {up} at {v} m/s from a height of {h} m{g[1]}", f"height of a {ball} {up} at {v} m/s from {h} meters{g[1]}"]), [f"y = {h} + {v}*x - {g[0]}/2*x**2"]), 3),
        ((pick([f"{ball} dropped from {h} meters{g[1]}", f"height of a {ball} falling from {h} m{g[1]}", f"free fall from {h} m{g[1]}"]), [f"y = {h} - {g[0]}/2*x**2"]), 2.5),
        ((pick([f"coffee cooling from {70 + int(c)} to a room at {c} degrees with rate {k}", f"temperature of soup starting at {70 + int(c)} cooling to {c} at rate {k}"]), [f"y = {c} + ({70 + int(c)} - {c})*exp(-{k}*x)"]), 1.5),
        ((pick([f"cost of {c} dollars plus {b} per {u}", f"price that starts at {c} and adds {b} every {u}", f"taxi fare of {c} plus {b} per mile", f"saving {b} dollars a {u} starting with {c}", f"plant that is {c} cm tall and grows {b} cm a {u}"]), [f"y = {c} + {b}*x"]), 3),
        ((pick([f"tank with {h} liters losing {b} liters a {u}", f"candle {h} cm tall burning {b} cm per {u}", f"{h} dollars spent at {b} a {u}"]), [f"y = {h} - {b}*x"]), 2),
        ((pick([f"distance of a car driving {v} km per hour", f"distance travelled at {v} miles per hour", f"how far you get at {v} meters per second"]), [f"y = {v}*x"]), 1.5),
        (bell(), 4),
    ])


def bell():
    m, s, a = num(), pos(6), pos(9)
    name = pick(["bell curve", "normal distribution", "gaussian", "gaussian bell curve", "gaussian curve"])
    f = f"exp(-(x - {m})**2/(2*{frac(s)}**2))"
    return weighted([
        ((pick([f"{name} with mean {m} and standard deviation {s}", f"{name} centered at {m} with sigma {s}", f"{name}, mean {m}, sd {s}", f"{name} around {m} with spread {s}"]), [f"y = {f}"]), 4),
        ((pick([f"probability density of a normal distribution with mean {m} and standard deviation {s}", f"normalized gaussian with mean {m} and sigma {s}", f"normal pdf mean {m} sd {s}"]), [f"y = {f}/({frac(s)}*sqrt(2*pi))"]), 2),
        ((pick([f"{name} of height {a} centered at {m} with sigma {s}", f"{name} with peak {a} at x = {m} and width {s}"]), [f"y = {a}*{f}"]), 2),
        ((pick([f"{name} with sigma {s}", f"{name} with standard deviation {s}"]), [f"y = exp(-x**2/(2*{frac(s)}**2))"]), 1.5),
    ])


# ---------------------------------------------------------------- famous curves

def gen_famous():
    a, b, n = pos(8), pos(6), R.choice([3, 4, 5, 6, 8, 10])
    w = pick([f"with a = {a}", f"with a={a}", f"with parameter {a}", f"where a is {a}", f"of size {a}"])
    s, t = num(), num()
    even = n % 2 == 0
    return weighted([
        ((pick([f"witch of agnesi {w}", f"agnesi curve {w}"]), [f"y = 8*{frac(a)}**3/(x**2 + 4*{frac(a)}**2)"]), 2),
        ((pick([f"folium of descartes {w}", f"descartes leaf {w}"]), [f"x**3 + y**3 = 3*{a}*x*y"]), 2),
        ((pick([f"catenary {w}", f"hanging chain curve {w}", f"shape of a hanging cable {w}"]), [f"y = {a}*cosh(x/{frac(a)})"]), 2),
        ((pick([f"astroid {w}", f"four pointed star curve {w}", f"astroid of radius {a}", f"star shaped astroid reaching {a}"]), [f"abs(x)**(2/3) + abs(y)**(2/3) = {frac(a)}**(2/3)"]), 2.5),
        ((pick([f"superellipse of degree {n} with radius {a}", f"squircle with exponent {n} and radius {a}", f"lame curve with exponent {n} and size {a}", f"rounded square x^{n} + y^{n} = {a}^{n}"]), [f"x**{n} + y**{n} = {frac(a)}**{n}" if even else f"abs(x)**{n} + abs(y)**{n} = {frac(a)}**{n}"]), 2.5),
        ((pick([f"superellipse with a = {a}, b = {b} and n = {n}"]), [f"abs(x/{frac(a)})**{n} + abs(y/{frac(b)})**{n} = 1"]), 1),
        ((pick([f"elliptic curve y^2 = x^3 + {s}x + {t}".replace("+ -", "- "), f"elliptic curve with a = {s} and b = {t}", f"y squared equals x cubed plus {s} x plus {t}", f"elliptic curve where y^2 equals x^3 + {s}x + {t}".replace("+ -", "- ")]), [f"y**2 = x**3 + {s}*x + {t}"]), 3),
        ((pick([f"curve where y squared equals {power_words('x', 3)}", "semicubical parabola", "cuspidal cubic"]), ["y**2 = x**3"]), 0.8),
        ((pick([f"lemniscate {w}", f"bernoulli lemniscate {w}", f"figure eight curve {w}", f"infinity sign {w}"]), [f"(x**2 + y**2)**2 = 2*{frac(a)}**2*(x**2 - y**2)"]), 2),
        ((pick([f"cassini oval with a = {a} and b = {b}", f"cassini curve a={a} b={b}"]), [f"((x - {a})**2 + y**2)*((x + {a})**2 + y**2) = {frac(b)}**4"]), 1),
        ((pick([f"heart curve of size {a}", f"heart scaled by {a}", f"heart shaped curve {w}"]), [f"(x**2 + y**2 - {frac(a)}**2)**3 = {a}*x**2*y**3"]), 0.7),
        ((pick([f"serpentine curve with a = {a} and b = {b}"]), [f"y = {a}*{b}*x/(x**2 + {frac(a)}**2)"]), 0.6),
        ((pick(["egg crate pattern", f"curve where sin x equals sin y", "sin(x) = sin(y)"]), ["sin(x) = sin(y)"]), 0.5),
        (relation(), 5),
    ])


def relation():
    (aw, a), (bw, b) = term("x"), term("y")
    c = pos(20)
    return weighted([
        ((pick([f"{aw} plus {bw} equals {c}", f"{aw} + {bw} = {c}", f"curve where {aw} and {bw} add up to {c}", f"points where the sum of {aw} and {bw} is {c}"]), [f"({a}) + ({b}) = {c}"]), 3),
        ((pick([f"{bw} equals {aw}", f"{bw} = {aw}", f"curve where {bw} is {aw}", f"points where {bw} is the same as {aw}"]), [f"({b}) = ({a})"]), 3),
        ((pick([f"{aw} minus {bw} equals {c}", f"{aw} - {bw} = {c}"]), [f"({a}) - ({b}) = {c}"]), 1.5),
        ((pick([f"x equals {bw}", f"x = {bw}", f"x as a function of y: {bw}"]), [f"x = {b}"]), 2),
    ])


# ---------------------------------------------------------------- polar

def gen_polar():
    a, b, n = pos(8), pos(8), R.randint(3, 16)
    f = pick(["cos", "sin"])
    k = n if n % 2 else n // 2
    wave = f"abs(cos({k}*theta))" if n % 4 == 2 else f"cos({k}*theta)"
    nw = WORDS.get(n, str(n)) if chance(0.35) else str(n)
    leaf = pick(["petal", "petals", "leaf", "leaves", "petaled", "leaved"])
    noun = pick(["rose", "flower", "rose curve", "polar rose", "polar flower", "rhodonea"])
    size = pick([f"of size {a}", f"with radius {a}", f"with petals of length {a}", f"reaching out to {a}"])
    words, e = formula(1, "theta")
    return weighted([
        ((pick([f"{noun} with {nw} {pick(['petals', 'leaves'])} {size}", f"{nw} {leaf} {noun} {size}", f"{nw}-petal {noun} {size}"]), [f"r = {a}*{wave}"]), 5),
        ((pick([f"{noun} with {nw} petals", f"{nw} {leaf} {noun}", f"{noun} having {nw} leaves"]), [f"r = 4*{wave}"]), 2),
        ((pick([f"cardioid with a = {a}", f"cardioid of size {a}", f"polar heart curve (cardioid) with a = {a}"]), [f"r = {a}*(1 - cos(theta))"]), 2),
        ((pick([f"cardioid r = {a}(1 + {f} theta)", f"r equals {a} times (1 plus {f} theta)"]), [f"r = {a}*(1 + {f}(theta))"]), 1.5),
        ((pick([f"limacon with a = {a} and b = {b}", f"limacon {a} + {b} cos theta", f"polar curve {a} plus {b} cos theta"]), [f"r = {a} + {b}*cos(theta)"]), 2.5),
        ((pick([f"spiral whose radius grows {a} each turn", f"spiral that gets {a} bigger every revolution", f"archimedean spiral with {a} between the turns", f"spiral moving out by {a} per full rotation", f"spiral with gap {a} between loops"]), [f"r = {a}*theta/(2*pi)"]), 3),
        ((pick([f"archimedean spiral r = {a} theta", f"spiral where r is {a} times theta", f"spiral with r = {a}θ"]), [f"r = {a}*theta"]), 2),
        ((pick([f"archimedean spiral starting at {a} with growth {b}", f"spiral r = {a} + {b} theta"]), [f"r = {a} + {b}*theta"]), 1.5),
        (logspiral(), 2.5),
        ((pick([f"hyperbolic spiral with a = {a}", f"spiral where r is {a} divided by theta"]), [f"r = {a}/theta"]), 1),
        ((pick([f"fermat spiral with a = {a}", f"spiral where r is {a} times the square root of theta"]), [f"r = {a}*sqrt(theta)"]), 1),
        ((pick([f"polar circle r = {a}", f"r equals {a} in polar coordinates", f"polar curve with constant radius {a}"]), [f"r = {a}"]), 1),
        ((pick([f"polar curve r = {a} {f} theta", f"r equals {a} times {f} theta", f"polar circle r = {a}{f}(θ)"]), [f"r = {a}*{f}(theta)"]), 1.5),
        ((pick([f"polar curve r = {words}", f"r equals {words}", f"polar graph of {words}", f"in polar coordinates r is {words}"]), [f"r = {e}"]), 5),
        ((pick(["butterfly curve", "polar butterfly curve", "the butterfly curve in polar form"]), ["r = exp(sin(theta)) - 2*cos(4*theta)"]), 0.8),
    ])


def logspiral():
    a, b = pos(5), pick(["0.05", "0.1", "0.15", "0.2", "0.25", "0.3"])
    return pick([
        (pick([f"logarithmic spiral with a = {a} and b = {b}", f"growth spiral r = {a} e^({b}θ)", f"snail shell spiral with size {a} and growth {b}"]), [f"r = {a}*exp({b}*theta)"]),
        (pick([f"logarithmic spiral with growth {b}", f"equiangular spiral with rate {b}", f"spiral r = e^({b} theta)"]), [f"r = exp({b}*theta)"]),
    ])


# ---------------------------------------------------------------- slope fields and vector fields

def xy_formula():
    (aw, a), (bw, b) = atom("x") if chance(0.7) else call(None, "x"), atom("y") if chance(0.7) else call(None, "y")
    c = pos(9)
    return weighted([
        ((pick([f"{aw} plus {bw}", f"{aw} + {bw}", f"the sum of {aw} and {bw}"]), f"({a}) + ({b})"), 3),
        ((pick([f"{aw} minus {bw}", f"{aw} - {bw}"]), f"({a}) - ({b})"), 3),
        ((pick([f"{aw} times {bw}", f"{aw} * {bw}", f"{aw} multiplied by {bw}"]), f"({a})*({b})"), 3),
        ((pick([f"{aw} over {bw}", f"{aw} divided by {bw}", f"{aw}/({bw})"]), f"({a})/({b})"), 2),
        ((aw, a), 2.5), ((bw, b), 2.5),
        ((f"{c} minus {bw}", f"{c} - ({b})"), 1),
        ((pick([f"negative {bw}", f"minus {bw}"]), f"-({b})"), 1),
        ((pick(["minus x over y", "-x/y", "negative x divided by y"]), "-x/y"), 0.7),
    ])


def gen_slope():
    name = pick(["slope field", "direction field", "slope field", "gradient field"])
    words, f = xy_formula()
    k, T, K = pos(4), str(R.choice([R.randint(0, 40), 70, 100, -5])), str(R.choice([R.randint(1, 12), 20, 50, 100]))
    return weighted([
        ((pick([f"{name} of dy/dx = {words}", f"{name} for dy/dx = {words}", f"{name} of y' = {words}", f"differential equation dy/dx = {words}", f"solutions of y prime equals {words}", f"{name} where dy/dx is {words}", f"{name} with slope {words}", f"{name} whose slope at each point is {words}", f"{name} for the equation y' equals {words}", f"ode where the slope equals {words}", f"{name} where the derivative of y is {words}"]), [f"dy/dx = {f}"]), 9),
        ((pick([f"logistic equation with growth rate {k} and capacity {K}", f"{name} of the logistic equation with r = {k} and K = {K}", f"{name} of population growth limited to {K} with rate {k}", f"logistic differential equation, rate {k}, limit {K}"]), [f"dy/dx = {k}*y*(1 - y/{K})"]), 3),
        ((pick([f"{name} of newton's law of cooling with room temperature {T} and k = {k}", f"{name} for cooling to {T} degrees at rate {k}", f"{name} where y approaches {T} with constant {k}", f"differential equation for something cooling to {T} with k = {k}"]), [f"dy/dx = -{k}*(y - {T})"]), 3),
        ((pick([f"{name} of exponential growth with rate {k}", f"{name} where the slope is {k} times y", f"{name} of y' = {k}y"]), [f"dy/dx = {k}*y"]), 2),
        ((pick([f"{name} of exponential decay with rate {k}", f"{name} of radioactive decay with constant {k}"]), [f"dy/dx = -{k}*y"]), 1.5),
    ])


def gen_field():
    c, w, a, b = pos(4), pos(5), num(), num()
    p, q, s, t = pos(4), pos(4), pos(4), pos(4)
    (pw, P), (qw, Q) = xy_formula(), xy_formula()
    field = pick(["vector field", "field", "flow", "vector field"])
    spin = pick([("counterclockwise", "-y", "x"), ("anticlockwise", "-y", "x"), ("clockwise", "y", "-x")])
    way = pick([("to the right", "{0}", "0"), ("to the left", "-{0}", "0"), ("up", "0", "{0}"), ("down", "0", "-{0}"), ("upwards", "0", "{0}"), ("downwards", "0", "-{0}"), ("leftwards", "-{0}", "0")])
    plot = pick(["phase portrait", "phase plane", "phase portrait", "phase diagram"])
    return weighted([
        ((pick([f"{field} ({pw}, {qw})", f"{field} <{pw}, {qw}>".replace("<", "(").replace(">", ")"), f"{field} with components {pw} and {qw}", f"{field} F(x, y) = ({pw}, {qw})", f"{field} with x part {pw} and y part {qw}", f"{field} where the horizontal part is {pw} and the vertical part is {qw}"]), [f"vec({P}, {Q})"]), 7),
        ((pick([f"system x' = {pw}, y' = {qw}", f"{plot} of x' = {pw} and y' = {qw}", f"{plot} of dx/dt = {pw}, dy/dt = {qw}"]), [f"vec({P}, {Q})"]), 4),
        ((pick([f"{field} rotating {spin[0]}", f"{field} spinning {spin[0]} around the origin", f"{spin[0]} whirlpool {field}", f"{field} that circles {spin[0]}"]), [f"vec({spin[1]}, {spin[2]})"]), 2.5),
        ((pick([f"{field} flowing out of the origin", f"{field} of a source at the origin", f"{field} where arrows leave the center", f"radial {field} pointing outward", f"{field} exploding outwards"]), ["vec(x, y)"]), 2),
        ((pick([f"{field} flowing into the origin", f"{field} of a sink at the origin", f"{field} where all arrows go to the center", f"radial {field} pointing inward", f"{field} that pulls everything to the middle"]), ["vec(-x, -y)"]), 2),
        ((pick([f"{field} of a source at ({a}, {b})", f"{field} with arrows leaving ({a}, {b})"]), [f"vec(x - {a}, y - {b})"]), 1.2),
        ((pick([f"{field} of a sink at ({a}, {b})", f"{field} with every arrow pointing at ({a}, {b})"]), [f"vec({a} - x, {b} - y)"]), 1.2),
        ((pick([f"constant {field} pointing {way[0]}", f"{field} where every arrow points {way[0]}", f"parallel arrows going {way[0]}", f"steady flow {way[0]}"]), [f"vec({way[1].format(1)}, {way[2].format(1)})"]), 2.5),
        ((pick([f"uniform {field} ({a}, {b})", f"constant {field} with components {a} and {b}", f"wind blowing with velocity ({a}, {b})"]), [f"vec({a}, {b})"]), 2),
        ((pick([f"{field} of a saddle", f"saddle {field}", f"{plot} with a saddle at the origin"]), ["vec(x, -y)"]), 0.8),
        ((pick([f"spiral sink {field} with rate {c}", f"{field} spiraling inward with strength {c}"]), [f"vec(-{c}*x - y, x - {c}*y)"]), 1),
        ((pick([f"spiral source {field} with rate {c}", f"{field} spiraling outward with strength {c}"]), [f"vec({c}*x - y, x + {c}*y)"]), 1),
        ((pick([f"shear {field} with rate {c}", f"shear flow of strength {c}"]), [f"vec({c}*y, 0)"]), 1),
        ((pick([f"pendulum {plot} with damping {c}", f"{plot} of a pendulum with friction {c}", f"swinging pendulum with friction {c}, {plot}"]), [f"vec(y, -sin(x) - {c}*y)"]), 2),
        ((pick([f"{plot} of a pendulum without friction", f"frictionless pendulum {plot}", f"ideal pendulum {plot}"]), ["vec(y, -sin(x))"]), 0.8),
        ((pick([f"{plot} of a damped oscillator with damping {c}", f"{plot} of a spring with friction {c}", f"mass on a spring with damping {c}, {plot}", f"damped spring {plot}, damping {c}"]), [f"vec(y, -x - {c}*y)"]), 2.5),
        ((pick([f"{plot} of an oscillator with frequency {w} and damping {c}", f"spring with natural frequency {w} and damping {c}, {plot}"]), [f"vec(y, -{frac(w)}**2*x - {c}*y)"]), 2),
        ((pick([f"{plot} of a simple harmonic oscillator with frequency {w}", f"undamped spring with frequency {w} in the {plot}"]), [f"vec(y, -{frac(w)}**2*x)"]), 1.5),
        ((pick([f"van der pol oscillator with mu = {c}", f"{plot} of van der pol with mu {c}", f"van der pol equation mu={c}"]), [f"vec(y, {c}*(1 - x**2)*y - x)"]), 2),
        ((pick([f"predator prey model with a = {p}, b = {q}, c = {s}, d = {t}", f"lotka volterra with alpha {p}, beta {q}, gamma {s} and delta {t}"]), [f"vec(x*({p} - {q}*y), y*(-{s} + {t}*x))"]), 1.5),
        ((pick(["rabbits and foxes model", "predator and prey vector field", "lotka volterra phase portrait"]), ["vec(x*(1.5 - 0.5*y), y*(-1 + 0.5*x))"]), 0.5),
        ((pick([f"duffing oscillator with damping {c}", f"double well oscillator {plot} with damping {c}"]), [f"vec(y, x - x**3 - {c}*y)"]), 1.2),
    ])


# ---------------------------------------------------------------- several at once, and not maths

def gen_several():
    parts = [pick([gen_formula, gen_circle, gen_line, gen_wave, gen_transform, gen_growth])() for _ in range(R.choices([2, 3], [5, 1])[0])]
    if sum(len(p[1]) for p in parts) > 4:
        return gen_formula()
    words = [p[0] for p in parts]
    joined = ", ".join(words[:-1]) + pick([" and ", " and also ", " together with ", " plus the graph of "]) + words[-1]
    return pick(["", "", "compare ", "both ", "on the same axes: "]) + joined, [e for p in parts for e in p[1]]


TOPICS = ["the stock market", "rainfall in london", "my weight", "football goals", "covid cases", "sales", "unemployment", "the price of gold", "my sleep", "website visitors", "the population of india", "inflation", "exam results", "a heartbeat", "votes", "bitcoin", "the temperature in paris", "phone sales", "calories", "bus passengers", "the company's profit"]
NON_MATHS = [
    lambda: f"{pick(['graph', 'chart', 'plot', 'line graph', 'bar graph', 'curve'])} of {pick(TOPICS)} {pick(['since 2010', 'this year', 'last month', 'over the last decade', 'in 2023', 'by country', 'by region', 'per month', ''])}",
    lambda: f"{pick(['the plot of', 'explain the plot of', 'summary of the plot of'])} {pick(['hamlet', 'the titanic movie', 'harry potter', 'star wars', 'a book i like', 'the matrix'])}",
    lambda: f"{pick(['what is the', 'tell me the'])} {pick(['radius of the earth', 'frequency of my wifi', 'root cause of the crash', 'period between world wars', 'bus line to the airport', 'maximum speed of a cheetah', 'minimum wage in france', 'phase of a project', 'function of the liver', 'direction to the station', 'frequency of buses', 'vertex of a mountain'])}",
    lambda: f"{pick(['draw', 'sketch', 'show me', 'make'])} {pick(['a cat', 'a family tree', 'a rose in a vase', 'a house by the sea', 'the field behind my house', 'a football field', 'a heart for my girlfriend', 'the line at the supermarket', 'a wave in the ocean', 'a logo for my cafe', 'a map of europe', 'an org chart', 'a portrait of my dog', 'a bell on a door'])}",
    lambda: f"{pick(['who is', 'when was', 'where is'])} {pick(['gauss born', 'the inventor of calculus', 'the longest metro line', 'the rose garden', 'the best wave for surfing', 'the magnetic field strongest'])}",
    lambda: f"{pick(['write', 'give me'])} {pick(['a poem about a circle', 'a story about a pendulum clock', 'an essay on exponential growth', 'a song about a rose', 'a joke about the letter x', 'homework tips for geometry', 'a recipe for 4 people'])}",
    lambda: f"{pick(['my', 'the'])} {pick(['heart rate', 'period', 'internet line', 'career curve', 'family roots', 'body function', 'radio frequency', 'learning curve', 'dental root'])} {pick(['is too high', 'is late', 'is broken', 'in 2020', 'problem', 'explained', 'today'])}",
]


def gen_none():
    return pick(NON_MATHS)().strip(), []


# ---------------------------------------------------------------- wording and output

OPEN = [("", 30), ("plot ", 7), ("graph ", 7), ("draw ", 7), ("show ", 3), ("show me ", 4), ("sketch ", 3), ("can you draw ", 1.5), ("can you graph ", 1), ("please plot ", 1.5), ("i want to see ", 1), ("i need ", 1), ("how do i graph ", 1), ("give me ", 1.5), ("make ", 1), ("create ", 1), ("visualize ", 1), ("display ", 0.7), ("could you sketch ", 0.7), ("help me draw ", 0.5), ("lets see ", 0.4), ("find and plot ", 0.5), ("graph the following: ", 0.4)]
CLOSE = [("", 40), (" please", 2), ("?", 1), (".", 2), (" on a graph", 1), (" for me", 0.7), (" in the plane", 0.4), (" thanks", 0.4)]
ARTICLE = re.compile(r"^(circle|ring|line|straight|linear|ellipse|oval|parabola|quadratic|cubic|quartic|polynomial|hyperbola|sine (?:wave|curve|function)|cosine (?:wave|curve)|sinusoid|sin wave|wave|square wave|triangle wave|sawtooth|damped|bell|gaussian|normal dist|logistic|sigmoid|spiral|rose|flower|cardioid|limacon|slope field|direction field|vector field|phase|astroid|catenary|lemniscate|superellipse|diamond|tangent line|semicircle|horizontal|vertical)")


def typo(s):
    """Two neighbouring letters swapped in a long word. Numbers and formulas stay intact."""
    words = s.split(" ")
    long = [i for i, w in enumerate(words) if re.fullmatch(r"[a-z]{6,}", w)]
    if not long:
        return s
    i = pick(long)
    j = R.randint(1, len(words[i]) - 3)
    words[i] = words[i][:j] + words[i][j + 1] + words[i][j] + words[i][j + 2:]
    return " ".join(words)


def dress(text):
    if ARTICLE.match(text) and chance(0.35):
        text = ("an " if text[0] in "aeo" else "a ") + text
    text = weighted(OPEN) + text + weighted(CLOSE)
    if chance(0.03):
        text = typo(text)
    return text


GENERATORS = [
    (gen_formula, 20), (gen_calculus, 15), (gen_transform, 11), (gen_inverse, 4), (gen_circle, 12), (gen_conic, 9), (gen_line, 8), (gen_abs, 2),
    (gen_wave, 9), (gen_growth, 10), (gen_famous, 7), (gen_polar, 7), (gen_slope, 7), (gen_field, 9), (gen_several, 4), (gen_none, 4),
]

FILLER = set("a an the of to in on at is are it its that which with and for from by as plot graph draw show me sketch please can you i curve line function where whose how do make create".split())


def key_words(sentence):
    return frozenset(w for w in re.findall(r"[a-z]+|\d+(?:\.\d+)?", sentence.lower()) if w not in FILLER)


def exam_sentences():
    """The test sentences, read from the JavaScript file that holds them."""
    source = (HERE.parent.parent / "tests" / "models.cases.mjs").read_text(encoding="utf-8")
    source = source[source.index("UNSEEN"):source.index("FAMILIAR")]
    found = [key_words(m) for m in re.findall(r"^  \['((?:[^'\\]|\\.)*)'", source, re.M)]
    if len(found) < 50:
        raise SystemExit("Could not read the test sentences; refusing to build data that might contain them")
    return found


def too_close(words, exam):
    return any(len(words & e) > 0.74 * len(words | e) for e in exam)


def rows(count, seed):
    R.seed(seed)
    exam, seen, skipped = exam_sentences(), set(), 0
    while len(seen) < count:
        make = weighted(GENERATORS)
        text, equations = make()
        target = SEPARATOR.join(training_form(e) for e in equations) or NOTHING
        prompt = dress(text)
        key = to_model(prompt)
        if key in seen or len(key) > 220 or len(target) > 150:
            continue
        if too_close(key_words(text), exam):
            skipped += 1
            continue
        seen.add(key)
        yield {"kind": make.__name__[4:], "prompt": prompt, "input": key, "target": target, "equations": [tidy(training_form(e)) for e in equations]}
    print(f"Left out {skipped} sentences that were too close to the test", file=sys.stderr)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--count", type=int, default=60000)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--out", type=Path, default=HERE / "dataset.jsonl")
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", encoding="utf-8") as f:
        for row in rows(args.count, args.seed):
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
    print(f"Wrote {args.count} sentences to {args.out}", file=sys.stderr)


if __name__ == "__main__":
    main()
