"""
How text goes into Eigen and comes out again. Used for training and by the server, so both
always agree.

Two things a small T5 cannot do by itself are handled here:
  * Its alphabet has no "^", "{" or "²". Powers are written "**" instead, which survives.
  * It is bad at arithmetic but good at copying. So it writes "y = 2**3 + 3*2**2*(x - 2)",
    and `tidy` turns that into "y = 8 + 12*(x - 2)".
"""

import ast
import re
from typing import List

PREFIX = "eigen: "
SEPARATOR = " ; "
NOTHING = "none"

_REPLACE = {
    "^": "**", "²": "**2", "³": "**3", "⁴": "**4", "½": "1/2", "¼": "1/4", "¾": "3/4",
    "π": "pi", "θ": "theta", "Θ": "theta", "τ": "tau", "φ": "phi", "µ": "mu", "μ": "mu", "ω": "omega",
    "√": "sqrt ", "×": "*", "·": "*", "⋅": "*", "÷": "/", "−": "-", "–": "-", "—": "-",
    "’": "'", "‘": "'", "“": '"', "”": '"', "{": "(", "}": ")", "[": "(", "]": ")",
}
_REPLACE_RE = re.compile("|".join(map(re.escape, _REPLACE)))


def to_model(prompt: str) -> str:
    """The sentence as Eigen sees it."""
    s = _REPLACE_RE.sub(lambda m: _REPLACE[m.group(0)], prompt)
    return PREFIX + re.sub(r"\s+", " ", s).strip().lower()


def from_model(raw: str) -> List[str]:
    """The equations in Eigen's answer, in EigenPlot's notation."""
    raw = raw.strip()
    if raw.lower() in ("", NOTHING):
        return []
    return [tidy(part) for part in raw.split(";") if part.strip()]


# ---------------------------------------------------------------------------
# Tidying: work out plain numbers, drop "+ 0" and "1*", turn "x - -3" into "x + 3"
# ---------------------------------------------------------------------------

def _number(value: float) -> str:
    return str(int(value)) if value == int(value) else repr(value)


def _is_num(node, value=None) -> bool:
    return isinstance(node, ast.Constant) and (value is None or node.value == value)


def _nice(value) -> bool:
    return isinstance(value, (int, float)) and abs(value) < 1e9 and round(value, 4) == value


def _num(value) -> ast.Constant:
    return ast.Constant(int(value) if value == int(value) else round(value, 4))


def _simplify(node):
    if isinstance(node, ast.Call):
        node.args = [_simplify(a) for a in node.args]
        return node
    if isinstance(node, ast.UnaryOp):
        inner = _simplify(node.operand)
        if isinstance(node.op, ast.UAdd):
            return inner
        if _is_num(inner):
            return _num(-inner.value)
        if isinstance(inner, ast.UnaryOp):
            return inner.operand
        return ast.UnaryOp(ast.USub(), inner)
    if not isinstance(node, ast.BinOp):
        return node

    a, b, op = _simplify(node.left), _simplify(node.right), node.op
    if _is_num(a) and _is_num(b):
        x, y = a.value, b.value
        try:
            value = (
                x + y if isinstance(op, ast.Add) else x - y if isinstance(op, ast.Sub)
                else x * y if isinstance(op, ast.Mult) else x / y if isinstance(op, ast.Div)
                else x ** y if abs(y) <= 12 else None
            )
        except (ArithmeticError, ValueError):
            value = None
        # 1/3 stays a fraction, because 0.3333 would be a different number
        if value is not None and _nice(round(value, 10) if isinstance(value, float) else value):
            return _num(round(value, 10))
    if isinstance(op, (ast.Add, ast.Sub)):
        plus = isinstance(op, ast.Add)
        if _is_num(b, 0):
            return a
        if _is_num(a, 0):
            return b if plus else _simplify(ast.UnaryOp(ast.USub(), b))
        if _is_num(b) and b.value < 0:
            return ast.BinOp(a, ast.Sub() if plus else ast.Add(), _num(-b.value))
        if isinstance(b, ast.UnaryOp):
            return ast.BinOp(a, ast.Sub() if plus else ast.Add(), b.operand)
        # x + -2*y reads better as x - 2*y
        if isinstance(b, ast.BinOp) and isinstance(b.op, (ast.Mult, ast.Div)) and _is_num(b.left) and b.left.value < 0:
            return ast.BinOp(a, ast.Sub() if plus else ast.Add(), _simplify(ast.BinOp(_num(-b.left.value), b.op, b.right)))
    if isinstance(op, ast.Mult):
        if _is_num(a, 0) or _is_num(b, 0):
            return _num(0)
        if _is_num(a, 1):
            return b
        if _is_num(b, 1):
            return a
        if _is_num(a, -1):
            return ast.UnaryOp(ast.USub(), b)
        # 3*(2*x) and (2*x)*3
        if _is_num(b):
            a, b = b, a
        if _is_num(a) and isinstance(b, ast.BinOp) and isinstance(b.op, ast.Mult) and _is_num(b.left):
            return _simplify(ast.BinOp(_num(a.value * b.left.value), ast.Mult(), b.right)) if _nice(a.value * b.left.value) else ast.BinOp(a, op, b)
    if isinstance(op, ast.Div) and _is_num(b, 1):
        return a
    if isinstance(op, ast.Pow) and _is_num(b, 1):
        return a
    return ast.BinOp(a, op, b)


_SYMBOL = {ast.Add: (" + ", 1), ast.Sub: (" - ", 1), ast.Mult: ("*", 2), ast.Div: ("/", 2), ast.Pow: ("^", 4)}


def _write(node, power: str = "^") -> tuple:
    """Text and how tightly it binds: 1 sum, 2 product, 3 sign, 4 power, 5 anything closed."""
    if isinstance(node, ast.Constant):
        return _number(node.value), 5 if node.value >= 0 else 3
    if isinstance(node, ast.Name):
        return node.id, 5
    if isinstance(node, ast.Call):
        return f"{node.func.id}({', '.join(_write(a, power)[0] for a in node.args)})", 5
    if isinstance(node, ast.UnaryOp):
        text, level = _write(node.operand, power)
        return f"-{text if level >= 2 and not text.startswith('-') else f'({text})'}", 3
    symbol, level = _SYMBOL[type(node.op)]
    (left, l), (right, r) = _write(node.left, power), _write(node.right, power)
    if isinstance(node.op, ast.Pow):
        symbol = power
        left = left if l == 5 else f"({left})"
        right = right if r == 5 else f"({right})"
        return left + symbol + right, 4
    left = left if l >= level else f"({left})"
    tight = isinstance(node.op, (ast.Sub, ast.Div))
    # Eigen copies "-3" into "x - -3" as it is; people get brackets, or no double sign at all
    signed = right.startswith("-") and power == "^"
    negative = power == "**" and isinstance(node.right, ast.UnaryOp) and isinstance(node.right.operand, ast.Constant)
    right = f"({right})" if (r < level and not negative) or (tight and r == level) or signed else right
    return left + symbol + right, level


_ALLOWED = (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Call, ast.Name, ast.Constant, ast.Load,
            ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.USub, ast.UAdd)


def _parse(side: str):
    tree = ast.parse(side.strip().replace("^", "**"), mode="eval")
    for node in ast.walk(tree):
        if not isinstance(node, _ALLOWED) or (isinstance(node, ast.Constant) and not isinstance(node.value, (int, float))):
            raise ValueError("not plain maths")
        if isinstance(node, ast.Call) and (not isinstance(node.func, ast.Name) or node.keywords):
            raise ValueError("not plain maths")
    return tree.body


def tidy(equation: str) -> str:
    """Nothing is evaluated as code: the text is only parsed, and only plain maths is accepted."""
    try:
        return " = ".join(_write(_simplify(_parse(side)))[0] for side in equation.split("="))
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return equation.strip().replace("**", "^")


def training_form(equation: str) -> str:
    """One fixed way of writing an equation, numbers left as they are. Used for training targets."""
    return " = ".join(_write(_parse(side), "**")[0] for side in equation.split("="))
