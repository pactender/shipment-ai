"""Safe SymPy STEM solver for Physics, Mathematics, and Chemistry.

Uses SymPy's expression parser with an explicit allowlist of symbols and functions
(NO Python eval/exec, NO attribute access, strict input length limit).
"""

from __future__ import annotations

import ast
import re
from typing import Any

import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

MAX_EXPR_LEN = 300
TRANSFORMATIONS = standard_transformations + (implicit_multiplication_application, convert_xor)

# SI physical & chemical constants (CODATA reference values)
CONSTANTS: dict[str, tuple[float, str]] = {
    "c_light": (2.99792458e8, "m/s (speed of light)"),
    "h_planck": (6.62607015e-34, "J*s (Planck constant)"),
    "hbar": (1.054571817e-34, "J*s (reduced Planck constant)"),
    "G_grav": (6.67430e-11, "m^3/(kg*s^2) (gravitational constant)"),
    "k_B": (1.380649e-23, "J/K (Boltzmann constant)"),
    "N_A": (6.02214076e23, "1/mol (Avogadro constant)"),
    "R_gas": (8.314462618, "J/(mol*K) (ideal gas constant)"),
    "e_charge": (1.602176634e-19, "C (elementary charge)"),
    "m_e": (9.1093837015e-31, "kg (electron mass)"),
    "m_p": (1.67262192369e-27, "kg (proton mass)"),
    "g0": (9.80665, "m/s^2 (standard gravity)"),
}

# Standard atomic weights (g/mol) for quick stoichiometry / molar mass checks
ATOMIC_MASS: dict[str, float] = {
    "H": 1.008, "He": 4.0026, "Li": 6.94, "Be": 9.0122, "B": 10.81,
    "C": 12.011, "N": 14.007, "O": 15.999, "F": 18.998, "Ne": 20.180,
    "Na": 22.990, "Mg": 24.305, "Al": 26.982, "Si": 28.085, "P": 30.974,
    "S": 32.06, "Cl": 35.45, "Ar": 39.948, "K": 39.098, "Ca": 40.078,
    "Fe": 55.845, "Cu": 63.546, "Zn": 65.38, "Br": 79.904, "Ag": 107.868,
    "I": 126.904, "Ba": 137.327, "Au": 196.967, "Hg": 200.592, "Pb": 207.2,
}

SAFE_LOCALS: dict[str, Any] = {
    "x": sp.Symbol("x"),
    "y": sp.Symbol("y"),
    "z": sp.Symbol("z"),
    "t": sp.Symbol("t"),
    "n": sp.Symbol("n"),
    "m": sp.Symbol("m"),
    "v": sp.Symbol("v"),
    "a": sp.Symbol("a"),
    "F": sp.Symbol("F"),
    "E": sp.E,
    "e": sp.E,
    "pi": sp.pi,
    "oo": sp.oo,
    "I": sp.I,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "asin": sp.asin,
    "acos": sp.acos,
    "atan": sp.atan,
    "sinh": sp.sinh,
    "cosh": sp.cosh,
    "tanh": sp.tanh,
    "exp": sp.exp,
    "log": sp.log,
    "ln": sp.log,
    "sqrt": sp.sqrt,
    "Abs": sp.Abs,
    "abs": sp.Abs,
    "factorial": sp.factorial,
    "diff": sp.diff,
    "integrate": sp.integrate,
    "limit": sp.limit,
    "solve": sp.solve,
    "simplify": sp.simplify,
    "expand": sp.expand,
    "factor": sp.factor,
    "Eq": sp.Eq,
    **{k: sp.Float(v[0]) for k, v in CONSTANTS.items()},
}

FORMULA_TOKEN_RE = re.compile(r"([A-Z][a-z]?)(\d*)")


def _validate_ast(expr_str: str) -> None:
    """Reject attribute access, imports, comprehensions, lambdas, or unknown calls."""
    cleaned = expr_str.replace("^", "**")
    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError:
        return  # let SymPy handle implicit multiplication syntax (e.g. 2x+1)
    for node in ast.walk(tree):
        if isinstance(node, (ast.Attribute, ast.Subscript, ast.Lambda, ast.ListComp, ast.DictComp, ast.SetComp, ast.GeneratorExp)):
            raise ValueError("Unsupported syntax in expression.")
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in SAFE_LOCALS:
                raise ValueError(f"Disallowed function in expression: {ast.dump(node.func)}")
        if isinstance(node, ast.Name) and node.id.startswith("__"):
            raise ValueError("Dunder names are not allowed.")


def compute_molar_mass(formula: str) -> dict | None:
    """Compute molar mass for simple chemical formulas like H2O, CaCO3, C6H12O6 (no nested parens)."""
    formula = formula.strip()
    if not re.fullmatch(r"([A-Z][a-z]?\d*)+", formula):
        return None
    parts = FORMULA_TOKEN_RE.findall(formula)
    total = 0.0
    breakdown = []
    for sym, count_s in parts:
        if sym not in ATOMIC_MASS:
            return None
        cnt = int(count_s) if count_s else 1
        sub = ATOMIC_MASS[sym] * cnt
        total += sub
        breakdown.append(f"{sym}×{cnt} ({ATOMIC_MASS[sym]:.3f} × {cnt} = {sub:.3f})")
    return {
        "ok": True,
        "kind": "chemistry_molar_mass",
        "input": formula,
        "exact": f"{total:.4f} g/mol",
        "numeric": round(total, 6),
        "steps": " + ".join(breakdown),
    }


def solve_expression(raw_expr: str) -> dict:
    """Safely solve an equation, simplify/evaluate an expression, or compute molar mass."""
    expr = raw_expr.strip()
    if not expr or len(expr) > MAX_EXPR_LEN:
        return {"ok": False, "error": f"Expression must be 1..{MAX_EXPR_LEN} characters."}

    # Direct molar mass query: "molar mass H2SO4" or "M(H2O)"
    mm = re.match(r"^(?:molar\s+mass\s+(?:of\s+)?|M\()([A-Za-z0-9]+)\)?$", expr, re.I)
    if mm:
        res = compute_molar_mass(mm.group(1))
        if res:
            return res

    # Disallow dangerous substrings early
    if any(bad in expr for bad in ("__", "import", "exec", "eval", "open(", "os.", "sys.", "lambda")):
        return {"ok": False, "error": "Unsafe expression rejected."}

    # Guard giant exponentiation bombs
    for exp_m in re.finditer(r"(?:\*\*|\^)\s*\(?(\d+)\)?", expr):
        if int(exp_m.group(1)) > 200:
            return {"ok": False, "error": "Exponent exceeds safe limit (200)."}

    try:
        _validate_ast(expr)
        # Equation mode: LHS = RHS (single '=' not inside '==' or 'Eq(')
        if "=" in expr and "==" not in expr and not expr.startswith("Eq(") and expr.count("=") == 1:
            lhs_s, rhs_s = expr.split("=", 1)
            lhs = parse_expr(lhs_s.strip(), local_dict=SAFE_LOCALS, transformations=TRANSFORMATIONS, evaluate=True)
            rhs = parse_expr(rhs_s.strip(), local_dict=SAFE_LOCALS, transformations=TRANSFORMATIONS, evaluate=True)
            eq = sp.Eq(lhs, rhs)
            syms = sorted(eq.free_symbols, key=lambda s: s.name)
            target = syms[0] if syms else sp.Symbol("x")
            sols = sp.solve(eq, target)
            return {
                "ok": True,
                "kind": "equation",
                "input": expr,
                "variable": str(target),
                "exact": ", ".join(str(s) for s in sols) if sols else "no solution found",
                "numeric": [str(sp.N(s, 8)) for s in sols[:6]],
                "latex": [sp.latex(s) for s in sols[:6]],
                "engine": "SymPy",
            }

        parsed = parse_expr(expr, local_dict=SAFE_LOCALS, transformations=TRANSFORMATIONS, evaluate=True)
        simplified = sp.simplify(parsed)
        numeric = None
        if not simplified.free_symbols:
            try:
                numeric = str(sp.N(simplified, 10))
            except Exception:
                numeric = None
        return {
            "ok": True,
            "kind": "expression",
            "input": expr,
            "exact": str(simplified),
            "numeric": numeric,
            "latex": sp.latex(simplified),
            "engine": "SymPy",
        }
    except Exception as exc:
        return {"ok": False, "error": f"Could not parse/solve safely: {exc}"}


def detect_and_solve(prompt: str) -> dict | None:
    """Heuristically extract a math/chemistry expression from natural-language questions."""
    p = prompt.strip()
    mm = re.search(r"molar\s+mass\s+(?:of\s+)?([A-Z][A-Za-z0-9]{0,20})", p, re.I)
    if mm:
        return compute_molar_mass(mm.group(1))
    # Explicit solve / derivative / integral / compute prefixes
    m = re.search(
        r"\b(?:solve|calculate|compute|evaluate|simplify|factor|derivative\s+of|differentiate|integrate)\s+([^?\n]{2,120})",
        p,
        re.I,
    )
    if m:
        cand = m.group(1).strip().rstrip(".,;")
        # Strip trailing words like "for x"
        cand = re.sub(r"\s+for\s+[a-zA-Z]$", "", cand)
        res = solve_expression(cand)
        if res.get("ok"):
            return res
    # Pure expression/equation prompt
    if re.fullmatch(r"[0-9a-zA-Z\s\+\-\*/\^\(\)\.=,]{2,120}", p) and any(ch in p for ch in "+-*/^="):
        res = solve_expression(p)
        if res.get("ok"):
            return res
    return None
