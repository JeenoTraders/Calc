"""Simple, safe Python calculator with a small REPL.

Usage:
  python3 calculator.py

Supported: +, -, *, /, **, parentheses, unary +/-, and a few math functions
like sqrt, sin, cos, tan, log. Evaluates expressions safely using ast.
"""
import ast
import operator
import math

_BIN_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_MATH_FUNCS = {
    'sqrt': math.sqrt,
    'sin': math.sin,
    'cos': math.cos,
    'tan': math.tan,
    'log': math.log,
    'log10': math.log10,
    'exp': math.exp,
    'abs': abs,
}

_MATH_CONSTS = {
    'pi': math.pi,
    'e': math.e,
}


def _eval(node):
    if isinstance(node, ast.Expression):
        return _eval(node.body)
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)):
            return node.value
        raise ValueError('Only numeric constants are allowed')
    if isinstance(node, ast.Num):
        return node.n
    if isinstance(node, ast.BinOp):
        op_type = type(node.op)
        if op_type in _BIN_OPS:
            left = _eval(node.left)
            right = _eval(node.right)
            return _BIN_OPS[op_type](left, right)
        raise ValueError(f'Unsupported binary operator: {op_type}')
    if isinstance(node, ast.UnaryOp):
        op_type = type(node.op)
        if op_type in _UNARY_OPS:
            return _UNARY_OPS[op_type](_eval(node.operand))
        raise ValueError(f'Unsupported unary operator: {op_type}')
    if isinstance(node, ast.Call):
        if isinstance(node.func, ast.Name):
            fname = node.func.id
            if fname in _MATH_FUNCS:
                args = [_eval(a) for a in node.args]
                return _MATH_FUNCS[fname](*args)
        raise ValueError('Only safe math function calls are allowed')
    if isinstance(node, ast.Name):
        if node.id in _MATH_CONSTS:
            return _MATH_CONSTS[node.id]
        raise ValueError(f'Unknown identifier: {node.id}')
    raise ValueError(f'Unsupported expression: {type(node)}')


def evaluate(expr: str):
    """Evaluate an expression string and return a numeric result.

    Raises ValueError on invalid or unsafe expressions.
    """
    try:
        parsed = ast.parse(expr, mode='eval')
    except SyntaxError as e:
        raise ValueError('Invalid syntax') from e
    # Walk AST and reject nodes we don't expect
    for node in ast.walk(parsed):
        if isinstance(node, (ast.Assign, ast.Import, ast.ImportFrom, ast.Attribute, ast.Subscript, ast.Lambda, ast.IfExp, ast.Dict, ast.List, ast.Set, ast.Tuple)):
            raise ValueError('Disallowed expression element')
    return _eval(parsed)


def _repl():
    print('Simple Python calculator. Type "exit" or Ctrl-D to quit.')
    while True:
        try:
            s = input('> ').strip()
        except (EOFError, KeyboardInterrupt):
            print('\nBye')
            break
        if not s:
            continue
        if s.lower() in ('exit', 'quit'):
            print('Bye')
            break
        try:
            result = evaluate(s)
            print(result)
        except Exception as e:
            print('Error:', e)


if __name__ == '__main__':
    _repl()
