import ast
import difflib
import io
import re
import traceback
from contextlib import redirect_stdout


def _safe_friendly_explanation(exc: BaseException, tb) -> str:
    try:
        import friendly_traceback
        friendly_traceback.set_lang("en")
        buf = io.StringIO()
        with redirect_stdout(buf):
            friendly_traceback.explain_traceback(redirect="stdout")
        txt = buf.getvalue().strip()
        if txt:
            return txt[:1200]
    except Exception:
        pass
    return ""


def _extract_executing_span(tb):
    if tb is None:
        return None
    last_tb = tb
    while last_tb.tb_next is not None:
        last_tb = last_tb.tb_next
    frame = last_tb.tb_frame
    try:
        import executing
        ex = executing.Source.executing(last_tb)
        node = ex.node
        if node is not None and hasattr(node, "lineno"):
            expr_src = ast.get_source_segment(ex.source.text, node) or ""
            return {
                "line": getattr(node, "lineno", frame.f_lineno),
                "col_start": getattr(node, "col_offset", 0),
                "col_end": getattr(node, "end_col_offset", None),
                "expr": expr_src[:240],
            }
    except Exception:
        pass
    return {
        "line": frame.f_lineno,
        "col_start": None,
        "col_end": None,
        "expr": None,
    }


def _did_you_mean_name(bad_name: str, frame_locals: dict, frame_globals: dict) -> str | None:
    candidates = set(frame_locals.keys()) | set(frame_globals.keys()) | set(dir(__builtins__))
    candidates = {c for c in candidates if not c.startswith("_")}
    matches = difflib.get_close_matches(bad_name, list(candidates), n=1, cutoff=0.65)
    return matches[0] if matches else None


def _strip_comment_preserve_strings(line: str) -> str:
    """Return code portion of a single line before any unquoted `#` comment."""
    in_quote: str | None = None
    escaped = False
    for i, ch in enumerate(line):
        if escaped:
            escaped = False
            continue
        if ch == "\\":
            escaped = True
            continue
        if in_quote:
            if ch == in_quote:
                in_quote = None
            continue
        if ch in ("'", '"'):
            in_quote = ch
        elif ch == "#":
            return line[:i]
    return line


def _strip_code_comments_and_strings(line: str) -> str:
    """Replace string literal interiors and strip unquoted `#` comments for regex inspection."""
    out: list[str] = []
    in_quote: str | None = None
    escaped = False
    for ch in line:
        if escaped:
            escaped = False
            continue
        if ch == "\\":
            escaped = True
            continue
        if in_quote:
            if ch == in_quote:
                in_quote = None
                out.append(ch)
            continue
        if ch in ("'", '"'):
            in_quote = ch
            out.append(ch)
        elif ch == "#":
            break
        else:
            out.append(ch)
    return "".join(out)


def _has_open_paren_before_colon(code_str: str, header_line: int) -> bool:
    """Return True if a multi-line header like `def foo(\\n    a):` closes on a later line with `:`."""
    lines = code_str.splitlines()
    if header_line < 1 or header_line > len(lines):
        return False
    depth = 0
    for idx in range(header_line - 1, min(len(lines), header_line + 12)):
        cleaned = _strip_code_comments_and_strings(lines[idx])
        for ch in cleaned:
            if ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth = max(0, depth - 1)
        if depth == 0:
            return cleaned.rstrip().endswith(":")
    return False


def _has_top_level_assign_in_cond(code_line: str) -> bool:
    """Return True only when an unparenthesized `=` assignment (not `==`, `!=`, `<=`, `>=`, `:=`, `=>`) appears."""
    cleaned = _strip_code_comments_and_strings(code_line)
    depth = 0
    n = len(cleaned)
    for i, ch in enumerate(cleaned):
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth = max(0, depth - 1)
        elif ch == "=" and depth == 0:
            prev = cleaned[i - 1] if i > 0 else ""
            nxt = cleaned[i + 1] if i + 1 < n else ""
            if prev not in ("=", "!", "<", ">", ":") and nxt not in ("=", ">"):
                return True
    return False


def _scan_snippet_multi_issues(code_str: str) -> tuple[list[dict], list[str], list[str]]:
    """Scan all lines cleanly even when SyntaxError halted Python on line 1, returning (issues, assigned_vars, missing_vars)."""
    issues: list[dict] = []
    assigned_vars: list[str] = []
    used_names: list[str] = []
    lines = code_str.splitlines()
    has_def = any(re.match(r"^\s*(async\s+)?def\s+", ln) for ln in lines)
    block_open = False
    bracket_depth = 0
    triple_quote: str | None = None
    keywords_and_builtins = {
        "let", "const", "var", "return", "print", "def", "if", "elif", "else", "for", "while",
        "in", "and", "or", "not", "is", "pass", "break", "continue", "True", "False", "None",
        "true", "false", "null", "import", "from", "as", "len", "range", "int", "str", "float",
        "bool", "list", "dict", "set", "tuple", "sum", "min", "max", "abs", "enumerate", "zip",
        "sorted", "reversed", "any", "all", "console", "log", "function", "func", "fn",
    }

    for idx, raw_ln in enumerate(lines, start=1):
        stripped = raw_ln.strip()
        if not stripped or stripped.startswith("#"):
            continue

        code_no_comment = _strip_comment_preserve_strings(raw_ln).strip()
        # Track multi-line triple-quoted docstrings/strings cleanly outside # comments
        if triple_quote:
            if triple_quote in code_no_comment:
                triple_quote = None
            continue
        for tq in ('"""', "'''"):
            if code_no_comment.count(tq) % 2 == 1:
                triple_quote = tq
                break

        code_only = _strip_code_comments_and_strings(raw_ln)

        # Register `def fn(a, b=1):` parameter names into assigned_vars cleanly
        m_def_params = re.match(r"^\s*(?:async\s+)?def\s+([a-zA-Z_]\w*)\s*\(([^)]*)", code_only)
        if m_def_params:
            fn_id = m_def_params.group(1)
            if fn_id not in assigned_vars:
                assigned_vars.append(fn_id)
            for p_chunk in m_def_params.group(2).split(","):
                p_name = p_chunk.split("=")[0].split(":")[0].strip().lstrip("*")
                if p_name and re.match(r"^[a-zA-Z_]\w*$", p_name) and p_name not in assigned_vars:
                    assigned_vars.append(p_name)

        # Track JS variable declarations
        m_js = re.match(r"^\s*(let|const|var)\s+([a-zA-Z_]\w*)\s*=", code_no_comment)
        if m_js:
            kw, var_name = m_js.group(1), m_js.group(2)
            if var_name not in assigned_vars:
                assigned_vars.append(var_name)
            issues.append({
                "line": idx,
                "issue": f"Used JavaScript keyword `{kw}` before `{var_name}`.",
                "fix": f"Delete `{kw} ` — in Python just write `{code_no_comment[len(kw):].lstrip()}`.",
            })

        # Detect JS / Rust / Go function keywords or arrow functions
        if re.match(r"^\s*(function|func|fn)\s+[a-zA-Z_]\w*\s*\(", code_only) or "=>" in code_only:
            issues.append({
                "line": idx,
                "issue": "Used JavaScript/Rust/Go function syntax (`function` / `=>` / `fn`) instead of Python `def`.",
                "fix": "Write `def name(args):` (or `lambda args: expr` for short anonymous functions).",
            })

        # Detect `else if` instead of `elif`
        if re.match(r"^\s*else\s+if\b", code_only):
            issues.append({
                "line": idx,
                "issue": "Wrote `else if` — Python combines them into a single keyword `elif`.",
                "fix": "Change `else if` to `elif`.",
            })

        # Track unexpected leading indentation ONLY when outside open blocks & open multi-line ()[]{} expressions
        indent_len = len(raw_ln) - len(raw_ln.lstrip(" \t"))
        if indent_len > 0 and not block_open and bracket_depth == 0:
            issues.append({
                "line": idx,
                "issue": f"Line starts with {indent_len} unexpected space(s) while no `:` block or bracket expression is open above it.",
                "fix": "Remove leading spaces so it lines up flush at the left margin (0 spaces).",
            })

        # Check assignments (`x = ...`) and `for x in ...` targets to build symbol list
        m_assign = re.match(r"^\s*(?:let\s+|const\s+|var\s+)?([a-zA-Z_]\w*)\s*(?:\+|-|\*|/|%|//|\*\*)?=(?!=)\s*(.+)$", code_only)
        if m_assign:
            lhs = m_assign.group(1)
            rhs = m_assign.group(2)
            if lhs not in assigned_vars:
                assigned_vars.append(lhs)
            for ident in re.findall(r"\b([a-zA-Z_]\w*)\b", rhs):
                if ident not in keywords_and_builtins and not ident.isdigit() and ident not in used_names:
                    used_names.append(ident)

        m_for = re.match(r"^\s*for\s+([a-zA-Z_,\s]+)\s+in\s+(.+?):?\s*$", code_only)
        if m_for:
            for target in re.findall(r"\b([a-zA-Z_]\w*)\b", m_for.group(1)):
                if target not in assigned_vars:
                    assigned_vars.append(target)

        if re.match(r"^\s*return\b", code_only):
            for ident in re.findall(r"\b([a-zA-Z_]\w*)\b", code_only.strip()[6:]):
                if ident not in keywords_and_builtins and not ident.isdigit() and ident not in used_names:
                    used_names.append(ident)
            if not has_def:
                issues.append({
                    "line": idx,
                    "issue": "`return` is only legal inside a `def function_name():` block, not at top level.",
                    "fix": "Use `print(...)` in a standalone script, OR wrap lines above inside `def compute(...):`.",
                })

        if re.match(r"^\s*print\s+[^(=]", code_only):
            issues.append({
                "line": idx,
                "issue": "Python 2 style `print value` without parentheses.",
                "fix": "In Python 3 `print` is a function call: write `print(...)` with parentheses.",
            })

        if code_no_comment.endswith(";"):
            issues.append({
                "line": idx,
                "issue": "Trailing semicolon `;` is unnecessary JavaScript/C punctuation.",
                "fix": "Remove trailing `;` — Python ends statements with a newline.",
            })

        if "console.log(" in code_only:
            issues.append({
                "line": idx,
                "issue": "`console.log(...)` is JavaScript syntax.",
                "fix": "Replace `console.log(...)` with Python's `print(...)`.",
            })

        if "===" in code_only or "!==" in code_only:
            issues.append({
                "line": idx,
                "issue": "`===` and `!==` do not exist in Python.",
                "fix": "Use `==` or `!=` instead.",
            })

        if "&&" in code_only or "||" in code_only:
            issues.append({
                "line": idx,
                "issue": "`&&` / `||` are invalid logical operators in Python.",
                "fix": "Use English words `and` / `or`.",
            })

        if re.search(r"\b(true|false|null)\b", code_only):
            issues.append({
                "line": idx,
                "issue": "Used lowercase `true`/`false` or `null` instead of Python `True`/`False`/`None`.",
                "fix": "Capitalize `True` / `False`, and use `None` instead of `null`.",
            })

        if "++" in code_only or "--" in code_only:
            issues.append({
                "line": idx,
                "issue": "Python does not have `++` or `--` increment/decrement operators.",
                "fix": "Write `x += 1` or `x -= 1`.",
            })

        for ch in code_only:
            if ch in "([{":
                bracket_depth += 1
            elif ch in ")]}":
                bracket_depth = max(0, bracket_depth - 1)

        if code_no_comment.endswith(":") and bracket_depth == 0:
            block_open = True
        elif indent_len == 0 and bracket_depth == 0:
            block_open = False

    missing_vars = [v for v in used_names if v not in assigned_vars]
    for mv in missing_vars[:4]:
        issues.append({
            "line": 1,
            "issue": f"Variable `{mv}` is read in arithmetic before being given a value.",
            "fix": f"Assign `{mv} = 10` at the top (or accept `{mv}` as a parameter in `def compute({', '.join(missing_vars)}):`).",
        })

    return issues[:8], assigned_vars, missing_vars


def _convert_js_tokens_preserve_strings(line: str) -> str:
    """Convert common JS/TS tokens to valid Python while keeping existing indentation cleanly."""
    indent = line[:len(line) - len(line.lstrip())]
    stripped = line.strip()
    if not stripped or stripped.startswith("#"):
        return line
    body = _strip_comment_preserve_strings(stripped).rstrip().rstrip(";").strip()
    comment = stripped[len(_strip_comment_preserve_strings(stripped)):].strip()
    if body.startswith("//"):
        body = "# " + body[2:].lstrip()
    else:
        body = re.sub(r"^(let|const|var)\s+", "", body)
        body = re.sub(r"^else\s+if\b", "elif", body)
        body = body.replace("console.log(", "print(").replace("===", "==").replace("!==", "!=")
        body = body.replace("&&", " and ").replace("||", " or ")
        body = re.sub(r"\btrue\b", "True", body)
        body = re.sub(r"\bfalse\b", "False", body)
        body = re.sub(r"\bnull\b", "None", body)
        body = re.sub(r"\b([a-zA-Z_]\w*)\+\+", r"\1 += 1", body)
        body = re.sub(r"\b([a-zA-Z_]\w*)--", r"\1 -= 1", body)
        body = re.sub(r"\s{2,}", " ", body)
    return f"{indent}{body}{(' ' + comment) if comment else ''}"


def _build_converted_alternatives(code_str: str, assigned_vars: list[str], missing_vars: list[str]) -> list[dict]:
    """Turn mixed JS/broken indentation/top-level return snippet into concrete working Python alternatives."""
    raw_lines = code_str.splitlines()
    has_def = any(re.match(r"^\s*(async\s+)?def\s+", ln) for ln in raw_lines)
    if has_def:
        converted_all = "\n".join(_convert_js_tokens_preserve_strings(ln) for ln in raw_lines if ln.strip())
        if converted_all:
            return [{
                "label": "Right Way — Clean Python Function",
                "explanation": "Translates JS keywords/operators (`let`, `===`, `&&`, `true`/`false`/`null`, `;`) into valid Python while preserving block structure.",
                "code": converted_all,
            }]

    clean_body: list[str] = []
    ret_expr = None
    in_block = False
    for raw_ln in raw_lines:
        conv = _convert_js_tokens_preserve_strings(raw_ln)
        s = conv.strip()
        if not s:
            continue
        if re.match(r"^return\b", s) and not in_block:
            ret_expr = s[6:].strip() or (assigned_vars[-1] if assigned_vars else "None")
        else:
            if in_block and (len(conv) - len(conv.lstrip())) > 0:
                clean_body.append("    " + s)
            else:
                clean_body.append(s)
                in_block = _strip_comment_preserve_strings(s).rstrip().endswith(":")

    if not clean_body:
        return []

    sample_inits = [f"{v} = {(idx + 1) * 2}" for idx, v in enumerate(missing_vars[:4])]
    sample_args = ", ".join(str((idx + 1) * 2) for idx in range(len(missing_vars[:4])))
    params_sig = ", ".join(missing_vars[:4])
    body_indented = "\n".join(f"    {ln}" for ln in clean_body)
    body_flat = "\n".join(clean_body)
    final_ret = ret_expr or (assigned_vars[-1] if assigned_vars else "None")

    alt_script_lines = []
    if sample_inits:
        alt_script_lines.extend(sample_inits)
    alt_script_lines.append(body_flat)
    alt_script_lines.append(f"print({final_ret})")

    alt_fn_code = (
        f"def compute({params_sig}):\n"
        f"{body_indented}\n"
        f"    return {final_ret}\n\n"
        f"result = compute({sample_args})\n"
        f"print(result)"
    )

    alts = [
        {
            "label": "Right Way #1 — Clean Python Script (top-level print)",
            "explanation": "Removes `let`/`const`/`;`, preserves valid blocks, initializes missing inputs, and uses `print(...)` instead of top-level `return`.",
            "code": "\n".join(alt_script_lines),
        },
        {
            "label": "Right Way #2 — Python Function (reusable `def` + `return`)",
            "explanation": "Keeps `return` legally inside an indented `def compute(...)` block so you can reuse and trace parameters step by step.",
            "code": alt_fn_code,
        },
    ]
    return alts


def translate_error(
    exc: BaseException,
    code_str: str,
    tb=None,
    locals_serialized=None,
    raw_locals: dict | None = None,
    raw_globals: dict | None = None,
) -> dict:
    exc_type = type(exc).__name__
    raw_msg = str(exc)
    line = getattr(exc, "lineno", None) or 0
    col_start = getattr(exc, "offset", None)
    col_end = getattr(exc, "end_offset", None)
    failing_expr = None

    if tb is not None:
        span = _extract_executing_span(tb)
        if span:
            if not line:
                line = span["line"] or 0
            if col_start is None:
                col_start = span["col_start"]
            if col_end is None:
                col_end = span["col_end"]
            failing_expr = span["expr"]

    lines = code_str.splitlines()
    code_line = lines[line - 1] if 1 <= line <= len(lines) else ""
    base = {
        "exceptionType": exc_type,
        "rawMessage": raw_msg[:1800],
        "line": max(0, int(line)),
        **({"colStart": max(0, int(col_start) - 1 if isinstance(exc, SyntaxError) else int(col_start))} if col_start is not None else {}),
        **({"colEnd": max(0, int(col_end) - 1 if isinstance(exc, SyntaxError) else int(col_end))} if col_end is not None else {}),
        **({"failingExpr": failing_expr} if failing_expr else {}),
        "localsAtError": locals_serialized or [],
    }

    def rule(
        rule_id: str,
        title_plain: str,
        title_story: str,
        what_plain: str,
        what_story: str,
        fix_plain: str,
        fix_story: str,
        breaks: str | None = None,
        bad_ex: str | None = None,
        good_ex: str | None = None,
        why_wrong_plain: str | None = None,
        why_wrong_story: str | None = None,
        alternatives: list[dict] | None = None,
        all_issues: list[dict] | None = None,
    ) -> dict:
        out = {
            **base,
            "ruleId": rule_id,
            "titlePlain": title_plain,
            "titleStory": title_story,
            "whatPlain": what_plain,
            "whatStory": what_story,
            "fixPlain": fix_plain,
            "fixStory": fix_story,
        }
        if breaks:
            out["breaks"] = breaks
        if bad_ex:
            out["badExample"] = bad_ex
        if good_ex:
            out["goodExample"] = good_ex
        if why_wrong_plain:
            out["whyWrongPlain"] = why_wrong_plain
        if why_wrong_story:
            out["whyWrongStory"] = why_wrong_story
        if alternatives:
            out["alternatives"] = alternatives
        if all_issues:
            out["allIssues"] = all_issues
        return out

    # 1. Syntax / Indentation rules
    if isinstance(exc, TabError):
        return rule(
            "tab-mixed-indent",
            "Mixed tabs and spaces in indentation",
            "Mixed ruler spacing (tabs vs spaces)",
            "Python requires consistent spaces per indent level; mixing Tab characters and spaces breaks block alignment.",
            "Imagine lining up shelf dividers using inches on one row and centimeters on another—they look close on screen, but Python refuses to guess.",
            "Replace tabs with 4 spaces across the block (`Shift+Tab` then `Tab`).",
            "Convert every tab in that block to 4 spaces.",
            bad_ex="if True:\n\tprint(1)",
            good_ex="if True:\n    print(1)",
        )

    if isinstance(exc, IndentationError):
        multi_issues, assigned_v, missing_v = _scan_snippet_multi_issues(code_str)
        alts = _build_converted_alternatives(code_str, assigned_v, missing_v)
        if "expected an indented block" in raw_msg:
            return rule(
                "indent-expected-block",
                "Missing indented lines after `:`",
                "Empty room after a `:` header",
                "You ended a line with `:` (`if`, `for`, `def`, etc.), so the next line MUST be indented 4 spaces to sit inside it.",
                "Ending a header with `:` opens a folder—Python expected the next line to step inside it.",
                "Indent the body line 4 spaces (or put `pass` temporarily if the body is empty).",
                "Press `Tab` on the next line so it moves 4 spaces to the right.",
                bad_ex="for x in nums:\nprint(x)",
                good_ex="for x in nums:\n    print(x)",
                why_wrong_plain="Unlike languages that use `{ ... }` curly braces to group code, Python uses leading spaces after `:` to tell where a block starts and ends.",
                why_wrong_story="Without spaces pushing the line rightward, Python assumes the loop body has zero lines.",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )
        return rule(
            "indent-unexpected-or-unindent",
            "Indentation does not line up with any open `:` block",
            "Extra spaces on the left margin pushed this line out of alignment",
            f"Line {line} (`{code_line.strip()}`) has leading spaces even though there is no `def`, `if`, `for`, or `while` header above it.",
            "Spaces on the left aren't cosmetic in Python—every space changes which block owns a line.",
            "Delete the extra leading spaces so this line starts cleanly at column 0 (aligned with the line above).",
            "Align the left edge cleanly under the parent line (0 spaces if outside a function/loop).",
            bad_ex="a = 10\n  b = 20",
            good_ex="a = 10\nb = 20",
            why_wrong_plain="In C, Java, or JavaScript, indenting lines neatly is optional formatting. In Python, indentation IS the syntax grammar—unexpected spaces crash immediately.",
            why_wrong_story="Imagine moving a bullet item sideways into a subfolder that doesn't exist yet—Python refuses to guess what block it belongs to.",
            alternatives=alts or None,
            all_issues=multi_issues or None,
        )

    if isinstance(exc, SyntaxError):
        multi_issues, assigned_v, missing_v = _scan_snippet_multi_issues(code_str)
        alts = _build_converted_alternatives(code_str, assigned_v, missing_v)

        js_decl = re.match(r"^\s*(let|const|var)\s+([a-zA-Z_]\w*)(?:\s*:\s*[^=]+)?(?:\s*=(.*))?;?\s*$", code_line)
        if js_decl:
            kw, vname, raw_rhs = js_decl.group(1), js_decl.group(2), js_decl.group(3)
            rhs = raw_rhs.strip() if raw_rhs is not None else "0"
            return rule(
                "syntax-js-var-keyword",
                f"Python does not use `{kw}` — delete `{kw}` before `{vname}`",
                f"`{kw}` is JavaScript syntax, not Python",
                f"Line {line} writes `{kw} {vname} = {rhs}`, which fails because Python has NO `let`, `const`, or `var` keyword.",
                f"You used a JavaScript sticky-note dispenser (`{kw}`) in a Python workshop—seeing two words side by side (`{kw} {vname}`) stops Python's parser cold.",
                f"Remove `{kw} ` so the line starts directly with `{vname} = {rhs}`, and also align/define any variables below.",
                f"Simply delete `{kw} `: write `{vname} = {rhs}` directly!",
                bad_ex=f"{kw} {vname} = {rhs}",
                good_ex=f"{vname} = {rhs}",
                why_wrong_plain="In JavaScript/TypeScript you declare variables with `let`/`const`/`var`. Python is dynamically typed and creates a variable automatically whenever you write `name = value`—so putting a keyword before `name` looks like two invalid adjacent tokens.",
                why_wrong_story="Think of Python as accepting `label = value` right out of the gate; putting the word `let` in front confuses it just like writing `the c = 5` in algebra.",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if "'return' outside function" in raw_msg:
            return rule(
                "syntax-return-outside-function",
                "`return` can only be used inside a `def` function",
                "Handing back a receipt (`return`) when no function exists",
                f"Line {line} writes `{code_line.strip()}`, which Python rejects because `return` only sends a result out of a `def name(...):` function.",
                "Imagine shouting `return answer!` to nobody inside an empty room—only a function call expects a `return` value.",
                "Either use `print(...)` for a standalone script, OR wrap your lines inside `def calculate(...):` and call it.",
                "Put your steps inside `def compute(...):` (indented 4 spaces) or switch `return` to `print(...)`.",
                bad_ex="c = 5\nreturn c",
                good_ex="def compute():\n    c = 5\n    return c\nprint(compute())",
                why_wrong_plain="`return` exits the active function frame on the Call Stack and sends a value to the caller. Top-level script lines aren't inside a function frame.",
                why_wrong_story="`return` hands a finished box back to whoever called `function_name()`. At top level there is no caller waiting for a box.",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if "console.log(" in code_line:
            return rule(
                "syntax-js-console-log",
                "Python uses `print(...)`, not `console.log(...)`",
                "Switched JavaScript `console.log` to Python `print`",
                "`console.log(...)` is JavaScript/browser API syntax (`NameError` / attribute mismatch in Python).",
                "In Python, standard screen output is built-in `print(...)`.",
                "Replace `console.log(...)` with `print(...)`.",
                "Change `console.log(...)` to `print(...)`.",
                bad_ex="console.log(total)",
                good_ex="print(total)",
                why_wrong_plain="JavaScript runs in a browser console object (`console.log`); Python prints cleanly using top-level `print(...)`.",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if re.search(r"^\s*(if|elif|while)\b", code_line) and _has_top_level_assign_in_cond(code_line):
            return rule(
                "syntax-assign-in-condition",
                "Used `=` (assignment) inside a condition instead of `==`",
                "Used a sticky-note label `=` instead of the comparison check `==`",
                "A single `=` attaches a variable name; conditions need `==` to compare two values.",
                "You tried to stick a name tag inside an `if` question instead of comparing two cards.",
                "Change `=` to `==` in the condition.",
                "Replace `=` with double equals `==`.",
                bad_ex="if x = 5:",
                good_ex="if x == 5:",
                why_wrong_plain="Python keeps assignment (`=`) completely separate from equality testing (`==`) so accidental typos in `if` statements never silently overwrite variables.",
            )
        if re.search(r"^\s*(def|if|elif|else|for|while|class|try|except|finally|with)\b", code_line) and not _strip_comment_preserve_strings(code_line).rstrip().endswith(":") and not _has_open_paren_before_colon(code_str, line):
            return rule(
                "syntax-missing-colon",
                "Missing `:` at the end of a header line",
                "Forgot the `:` door sign before the block",
                "Compound headers (`def`, `if`, `for`, `while`, `else`) must end with a colon `:`.",
                "Python needs a `:` at the end of that header line to know a code block starts next.",
                "Add `:` at the end of line " + str(line) + ".",
                "Put a `:` at the very end of line " + str(line) + ".",
                bad_ex="def solve(nums)\n    return nums",
                good_ex="def solve(nums):\n    return nums",
                why_wrong_plain="Python requires `:` to mark where the condition/signature stops and the indented body begins.",
            )
        if "never closed" in raw_msg or "unmatched" in raw_msg or "EOF" in raw_msg:
            return rule(
                "syntax-unmatched-bracket",
                "Unclosed bracket, parenthesis, or quote",
                "An opened container was never closed",
                "An opening `(`, `[`, `{`, or quote `\"` is missing its closing partner on or before line " + str(line) + ".",
                "Like opening a pair of parentheses on a note and forgetting the closing `)`.",
                "Match every `(`, `[`, `{`, and quote before this line.",
                "Check the line above for a missing `)`, `]`, `}`, or closing quote.",
                why_wrong_plain="Every opening `(`, `[`, `{`, or string quote must have its matching closing symbol before Python can finish parsing the expression.",
            )
        code_line_clean = _strip_code_comments_and_strings(code_line)
        if re.match(r"^\s*(function|func|fn)\s+[a-zA-Z_]\w*\s*\(", code_line_clean) or "=>" in code_line_clean:
            return rule(
                "syntax-js-function-or-arrow",
                "Python defines functions with `def`, not `function` or `=>`",
                "Used JavaScript/Rust/Go function syntax inside a Python file",
                f"Line {line} writes `{code_line.strip()}`, which Python's parser cannot read as a function.",
                "JavaScript declares machines with `function name(...)` or `(args) => { ... }`; Python always uses `def name(args):` + indented lines.",
                "Rewrite as `def name(args):` (or `lambda args: expr` for short one-liners).",
                "Switch `function`/`=>` to `def name(args):` with 4-space indentation.",
                bad_ex="function add(a, b) { return a + b }",
                good_ex="def add(a, b):\n    return a + b",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if re.match(r"^\s*else\s+if\b", code_line_clean):
            return rule(
                "syntax-else-if-keyword",
                "Python uses `elif`, not `else if`",
                "Two separate words `else if` should be joined into `elif`",
                f"Line {line} uses `else if`. Python merges them into one keyword: `elif condition:`.",
                "Other languages write `else if`; Python's grammar expects the single word `elif`.",
                "Replace `else if` with `elif` and keep the ending `:`.",
                "Change `else if` to `elif`.",
                bad_ex="else if x > 0:",
                good_ex="elif x > 0:",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if "Missing parentheses in call to 'print'" in raw_msg or re.match(r"^\s*print\s+[^(=]", code_line_clean):
            return rule(
                "syntax-py2-print-parens",
                "Python 3 requires parentheses around `print(...)`",
                "`print` needs parentheses like any function call",
                f"Line {line} uses Python 2 syntax without parentheses.",
                "Think of `print(...)` as calling a printer machine — put the value inside parentheses `(...)`.",
                "Wrap the printed expression in parentheses: `print(...)`.",
                "Add parentheses around what you are printing: `print(...)`.",
                bad_ex="print total",
                good_ex="print(total)",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        if "++" in code_line_clean or "--" in code_line_clean:
            return rule(
                "syntax-increment-operator",
                "Python has no `++` / `--` operators — use `+= 1` or `-= 1`",
                "Python updates counters with `+= 1` instead of `++`",
                f"Line {line} uses `++` or `--`, which does not exist in Python's grammar.",
                "Instead of double plus/minus, Python writes `count += 1` or `count -= 1`.",
                "Replace `x++` with `x += 1` (and `x--` with `x -= 1`).",
                "Use `+= 1` or `-= 1` instead of `++` / `--`.",
                bad_ex="i++",
                good_ex="i += 1",
                alternatives=alts or None,
                all_issues=multi_issues or None,
            )

        return rule(
            "syntax-generic",
            "Python grammar (SyntaxError)",
            "Python could not read this sentence shape",
            f"Python stopped reading line {line} (`{code_line.strip()}`): {raw_msg}",
            f"Python stumbled on how line {line} is written ({raw_msg}).",
            "Check for JavaScript keywords (`let`/`const`/`var`), colons `:`, matching brackets, and indentation around the underlined line.",
            "Inspect the exact underlined spot and fix any extra words (`let`), indentation, or missing `:`, `(`, `)`.",
            why_wrong_plain="SyntaxErrors happen BEFORE code executes because Python cannot convert those characters into a valid Abstract Syntax Tree (AST).",
            alternatives=alts or None,
            all_issues=multi_issues or None,
        )

    # 2. Timeout / Infinite Loop
    if exc_type == "TimeoutError" or "step limit" in raw_msg.lower() or "time limit" in raw_msg.lower():
        return rule(
            "runtime-infinite-loop",
            "Stopped infinite loop / step cap reached",
            "Loop kept spinning without stopping",
            raw_msg,
            "Your loop never reached a stopping condition, so the safety brake paused it cleanly before freezing your tab.",
            "Check `while` conditions (did `left`, `right`, or `i` actually move toward stopping?) or excessive recursion.",
            "Make sure the loop counter or pointer actually changes on EVERY pass inside the loop.",
        )

    # 3. RecursionError (DSA depth vs missing base case)
    if isinstance(exc, RecursionError):
        tb_frames = traceback.extract_tb(tb) if tb is not None else []
        depth = len(tb_frames)
        top_fn = tb_frames[-1].name if tb_frames else "recursive helper"
        return rule(
            "recursion-limit-1000-dsa",
            f"Maximum recursion depth exceeded in `{top_fn}` ({depth} frames; sandbox cap = 1500)",
            f"`{top_fn}` stacked {depth} plates until hitting the recursion ceiling",
            f"Function `{top_fn}` stayed active for {depth} nested frames without returning — either its base case never matched, OR input depth exceeded Python's recursion limit (up to 1500 inside sandbox).",
            "Imagine stacking plates — each recursive call puts a new plate on the stack. Python halts at ~1000 plates to protect memory.",
            "Verify your base case actually shrinks inputs on every call (`n - 1` / `node.next`). For large DSA inputs (n > 1000), convert recursion to an explicit `while` + `stack`/`deque` loop.",
            "First check that every recursive step shrinks toward a reachable stop rule; if input > 1000 items, use a `while` loop + list stack instead.",
            breaks="Unlike hardware stack limits in C/Java, Python lets you inspect `sys.getrecursionlimit()`, though iterative stacks remain safer in DSA.",
        )

    # 4. NameError & UnboundLocalError
    if isinstance(exc, NameError):
        m = re.search(r"name '([^']+)' is not defined", raw_msg)
        bad_name = m.group(1) if m else ""
        suggestion = _did_you_mean_name(bad_name, raw_locals or {}, raw_globals or {}) if bad_name else None
        sug_text = f" Did you mean `{suggestion}`?" if suggestion else ""
        return rule(
            "name-error-undefined",
            f"Name `{bad_name}` is not defined" if bad_name else "Undefined variable or function name",
            f"Python has no sticky note named `{bad_name}` yet" if bad_name else "Python couldn't find that name",
            f"Python tried to read `{bad_name}` before any value was assigned to it (or it lives inside another function's scope).{sug_text}",
            f"You asked for the item with sticky note `{bad_name}`, but no sticky note with that exact spelling exists here.{sug_text}",
            f"Fix the spelling ({suggestion}) or assign `{bad_name} = ...` before reading it." if suggestion else f"Define `{bad_name}` above line {line}, check spelling/capitalization, or pass it in as a function parameter.",
            f"Check exact spelling (`{suggestion}`?) or create `{bad_name}` above line {line}." if suggestion else f"Check spelling and make sure `{bad_name}` was created before line {line}.",
        )

    if isinstance(exc, UnboundLocalError):
        m = re.search(r"local variable '([^']+)'", raw_msg)
        var_name = m.group(1) if m else "variable"
        return rule(
            "unbound-local-closure",
            f"Modified `{var_name}` inside a function before local assignment",
            f"Tried updating outer `{var_name}` from inside an inner room",
            f"Because this function assigns to `{var_name}` (`{var_name} += ...`), Python treats `{var_name}` as strictly local everywhere inside the function—so reading it first crashes.",
            f"Inside a helper `def`, writing `{var_name} += 1` makes Python look for a brand-new local note `{var_name}` instead of the outer one.",
            f"Pass `{var_name}` as an argument and return the new value (cleanest), initialize `{var_name}` inside this function, or declare `nonlocal {var_name}` if inside a nested helper.",
            f"Initialize `{var_name}` inside this function or pass/return it instead of mutating an outer counter.",
        )

    # 5. AttributeError (including NoneType.append vs .sort() trap!)
    if isinstance(exc, AttributeError):
        if "'NoneType' object has no attribute" in raw_msg:
            return rule(
                "attr-nonetype-sort-or-missing-return",
                "Called a method on `None` (`AttributeError`)",
                "Asked an empty tray (`None`) to do work",
                "A variable you expected to be a list, node, or string is actually `None`. Common causes: writing `nums = nums.sort()` (`.sort()` mutates in place and returns `None`!), forgetting `return`, or reaching past `node.next` when `node` is `None`.",
                "You knocked on an empty tray (`None`) expecting a list or tree node. In Python, `.sort()`, `.append()`, and `.reverse()` return `None`, NOT the updated list!",
                "Check `if node is None:` before reading `.next`/`.val`, and write `nums.sort()` (alone on its own line) or `nums = sorted(nums)`.",
                "Never write `x = x.sort()` or `x = x.append(...)`—and guard `if node is not None:` before reading attributes.",
                bad_ex="nums = nums.sort()\nnums.append(1)",
                good_ex="nums.sort()  # or nums = sorted(nums)\nnums.append(1)",
            )
        return rule(
            "attr-wrong-method",
            f"Object has no attribute/method ({raw_msg})",
            "Asked an object for a helper it does not own",
            raw_msg,
            "You used `.something` on a value whose type doesn't have that helper (e.g. calling `.append()` on a tuple/string or `.add()` on a list).",
            "Inspect the variable's real type in the Memory pane (e.g. `list` uses `.append()`, `set` uses `.add()`, `dict` uses `d[k] = v`).",
            "Check the variable's actual type in the Memory Diagram and match its method.",
        )

    # 6. TypeError variants
    if isinstance(exc, TypeError):
        if "unhashable type" in raw_msg:
            return rule(
                "type-unhashable-key",
                "Cannot put a mutable `list`/`dict`/`set` inside a `set` or `dict` key",
                "Mutable containers cannot be used as fixed drawer labels",
                "Dictionary keys and Set items must be immutable/hashable so their hash slot never changes (`list`, `dict`, `set` are mutable and rejected).",
                "Putting a changing list on a locker label makes the locker disappear whenever the list mutates. Freeze it into a `tuple(...)` first.",
                "Convert the key to a tuple: e.g. `seen.add((r, c))` or `groups[tuple(counts)]`.",
                "Wrap the list in `tuple(...)` before putting it into a `set` or `dict` key.",
                bad_ex="seen.add([r, c])",
                good_ex="seen.add((r, c))",
            )
        if "'int' object is not iterable" in raw_msg:
            return rule(
                "type-int-not-iterable",
                "Tried to loop over a single integer (forgot `range(...)`?)",
                "Tried walking across a single number instead of a row of slots",
                "`for i in len(nums):` tries to loop directly over an integer count like `5`, which isn't a sequence.",
                "`len(nums)` gives one card (`5`), not five cards (`0, 1, 2, 3, 4`).",
                "Wrap `len(...)` in `range(len(nums))`—or use `for i, val in enumerate(nums):`.",
                "Use `range(len(nums))` or `enumerate(nums)` so `for` gets slot numbers to step through.",
                bad_ex="for i in len(nums):",
                good_ex="for i in range(len(nums)):",
            )
        if "not subscriptable" in raw_msg:
            return rule(
                "type-not-subscriptable",
                "Used `[...]` indexing on something that cannot be indexed (`int` / `None`)",
                "Tried opening slot `[i]` on a plain number or `None`",
                raw_msg,
                "Square brackets `[i]` only work on sequences/maps like lists, strings, or dicts—not on a single number or `None`.",
                "Check which variable is `int` or `None` at this line using the Memory pane.",
                "Verify the variable before `[` really holds a list, string, or dict.",
            )
        if "not callable" in raw_msg:
            return rule(
                "type-not-callable",
                "Used `(...)` parentheses to call a non-function (shadowed built-in or `nums(i)` typo?)",
                "Tried running a value as a machine (`(...)`) when you meant `[...]` or shadowed a name",
                raw_msg + ". Either you wrote `nums(i)` instead of `nums[i]`, or assigned `list = ...` earlier, overwriting Python's built-in `list()`.",
                "Parentheses `()` call a function; square brackets `[]` look up an item. Or you accidentally stuck the name tag `list`/`len`/`dict` onto data!",
                "Use `[i]` for indexing, and never name your own variables `list`, `dict`, `set`, `str`, `len`, `sum`, `min`, or `max`.",
                "Rename variables like `list`/`sum` if you shadowed them, or switch `()` to `[]`.",
            )
        if "'<' not supported between instances" in raw_msg:
            return rule(
                "type-heapq-tiebreaker",
                "Heap/sort tried comparing unorderable objects directly",
                "Two items tied in priority and Python couldn't break the tie",
                "When pushing `(priority, obj)` onto `heapq` and priorities tie, Python tries `obj1 < obj2`—crashing if `obj` is a custom node or dict.",
                "Two tasks arrived with the exact same priority score, so the heap tried comparing custom objects directly.",
                "Include a unique monotonic counter tie-breaker in the tuple: `heappush(heap, (dist, tie_id, node))`.",
                "Add a step counter between priority and object: `(dist, counter, node)`.",
            )
        if "does not support item assignment" in raw_msg:
            return rule(
                "type-immutable-item-assign",
                "Cannot modify characters of a `str` or items of a `tuple` in place",
                "Strings and tuples are sealed—you cannot swap a slot in place",
                raw_msg + ". In Python, strings (`str`) and tuples (`tuple`) are immutable.",
                "Unlike a list shelf, a string's beads are glued in place. Build a new list/string to change characters.",
                "Convert to a list (`chars = list(s)`), edit `chars[i]`, then rejoin with `''.join(chars)`.",
                "Turn the string into `list(s)`, change slots, then `''.join(chars)`.",
            )
        if "NoneType" in raw_msg:
            return rule(
                "type-nonetype-operand",
                "An expression evaluated to `None` (did a helper forget `return` or use `.sort()`?)",
                "Tried using an empty `None` badge where real data was expected",
                raw_msg + ". Common causes: forgetting `return ...` in a helper function, or assigning `nums = nums.sort()`.",
                "Functions without `return` hand back `None`. Methods like `.sort()` and `.append()` change the list in place and ALSO return `None`.",
                "Make sure every branch of your helper ends with `return value`, and never assign the return value of `.sort()` / `.append()`.",
                "Check why this variable became `None` in State & Output — add `return` or stop assigning `.sort()`.",
            )
        if "can only concatenate str" in raw_msg or "unsupported operand type" in raw_msg:
            return rule(
                "type-operand-mismatch",
                "Mixed incompatible types in an operation (`str` + `int`, `list` vs `int`, etc.)",
                "Tried combining two incompatible kinds of objects",
                raw_msg,
                "Like trying to add a number card `5` directly onto a word `'age: '` without turning `5` into text `'5'` first.",
                "Convert explicitly with `str(x)`, `int(x)`, or use an f-string `f'age: {x}'`.",
                "Use `int(...)`, `str(...)`, or an f-string `f'{x}'` so both sides match.",
            )
        if "missing " in raw_msg and "required positional argument" in raw_msg:
            return rule(
                "type-missing-positional-arg",
                "Called function with too few arguments",
                "Forgot to pass one or more required inputs into this call",
                raw_msg,
                "The function definition expects more parameters than you supplied inside `(...)`.",
                "Pass every required parameter in order — or give optional parameters default values in `def ...`.",
                "Count parameters in `def ...(...)` and match the exact count when calling it.",
            )
        if "takes " in raw_msg and "positional argument" in raw_msg and ("were given" in raw_msg or "was given" in raw_msg):
            return rule(
                "type-too-many-positional-args",
                "Passed too many arguments (or forgot `self` on a class method)",
                "Handed too many inputs into a function call",
                raw_msg,
                "Either you passed extra values into `fn(...)`, or you wrote a method inside a `class` without `self` as its first parameter.",
                "Verify the parameter list in `def fn(...)` (methods on a `class` need `self` first) and check every call site.",
                "Match the call arguments to `def fn(...)` — add `self` if this function belongs to a `class`.",
            )
        return rule(
            "type-generic",
            f"Type mismatch ({raw_msg})",
            "Wrong kind of value passed to operation",
            raw_msg,
            "An operation or function received a different type than it knows how to handle.",
            "Check argument count and variable types in Locals at Failure below.",
            "Inspect Locals at Failure to see which variable held an unexpected type.",
        )

    # 7. IndexError / KeyError / ValueError / ZeroDivisionError / StopIteration / RuntimeError
    if isinstance(exc, IndexError):
        if "pop from empty" in raw_msg:
            return rule(
                "index-pop-empty",
                "Popped from an empty list/stack",
                "Reached into an empty plate stack",
                "You called `.pop()` when the list/stack currently has 0 items.",
                "Tried lifting the top plate when the stack was already empty!",
                "Guard with `if stack:` or `while stack and ...:` before `.pop()`.",
                "Always check `if stack:` before popping.",
            )
        return rule(
            "index-out-of-range",
            "Index walked past the ends of the list/string (`IndexError`)",
            "Stepped off the end of the numbered rail",
            f"Valid indices for length `n` are `0` through `n - 1` (not `n`!). Or the container is empty.",
            "The rail only has slots `0` to `n - 1`, and your index tried to reach slot `n` (or into an empty list).",
            "Check loop bounds (`range(len(nums))`, `i + 1 < len(nums)`, or `while left < right:`) and empty-list edge cases.",
            "Check if you used `<=` instead of `<`, `len(nums) + 1`, or forgot to check `if not nums:`.",
        )

    if isinstance(exc, KeyError):
        return rule(
            "key-error-missing",
            f"Key {raw_msg} is missing from the dictionary",
            f"Tried opening locker {raw_msg}, which does not exist yet",
            f"`d[key]` crashes if `key` has never been inserted into `d`.",
            f"You reached straight into drawer {raw_msg}, but nobody built that drawer yet.",
            "Check `if key in d:` first, or use `d.get(key, default)` / `collections.defaultdict(...)`.",
            "Use `if key in d:` or `d.get(key, 0)` before reading `d[key]`.",
        )

    if isinstance(exc, ValueError):
        if "empty sequence" in raw_msg or "iterable argument is empty" in raw_msg:
            return rule(
                "value-empty-min-max",
                "Called `min()` / `max()` on an empty collection",
                "Asked for the smallest/largest card from an empty pile",
                raw_msg,
                "`min([])` and `max([])` have no items to compare.",
                "Check `if items:` before calling `min`/`max`, or pass `default=0`.",
                "Handle the empty list case first or pass `default=...`.",
            )
        if "unpack" in raw_msg:
            return rule(
                "value-unpack-mismatch",
                "Wrong number of variables when unpacking tuple/list",
                "Number of sticky notes did not match the items in the bundle",
                raw_msg,
                "Writing `a, b = pair` expects exact 2 items—e.g. `for i, val in nums:` fails without `enumerate(nums)`!",
                "Match the exact count of unpacked variables, or add `enumerate(...)` / `.items()`.",
                "Use `enumerate(nums)` if you wanted `(index, value)` pairs.",
            )
        return rule(
            "value-generic",
            "Invalid value (`ValueError`)",
            "Right type, impossible value",
            raw_msg,
            "The value had the expected type (like a string), but its content couldn't be converted (like `int('abc')`).",
            "Validate input format or whitespace before converting with `int()` / unpacking.",
            "Check what text/shape was actually passed into the conversion.",
        )

    if isinstance(exc, ZeroDivisionError):
        return rule(
            "zero-division",
            "Divided by zero (`ZeroDivisionError`)",
            "Tried splitting into 0 groups",
            "A denominator evaluated to `0` or `0.0` (often from an empty count `len(nums) == 0`).",
            "You cannot split items across 0 buckets.",
            "Check `if count == 0:` before `/` or `//` or `%`.",
            "Add an `if denom == 0:` guard before dividing.",
        )

    if isinstance(exc, StopIteration):
        return rule(
            "stop-iteration-exhausted",
            "Iterator exhausted (`StopIteration`)",
            "Reached the end of the dispenser with no default backup",
            "`next(it)` was called when the iterator had no more items remaining.",
            "You pulled one more item from an iterator that was already empty.",
            "Pass a fallback default: `next(it, None)` or loop with `for x in it:`.",
            "Use `next(it, None)` so missing matches return `None` safely.",
        )

    if isinstance(exc, RuntimeError) and "changed size during iteration" in raw_msg:
        return rule(
            "runtime-dict-set-mutated",
            "Added or deleted items inside a `dict` or `set` while looping over it",
            "Rearranged drawers while still walking through the drawer list",
            "Python forbids changing the size of a `dict` or `set` while a `for` loop is iterating over it.",
            "Adding or deleting keys mid-loop breaks the iterator's place.",
            "Loop over a snapshot copy (`for k in list(d.keys()):`) or build a new filtered dict/set.",
            "Iterate over `list(d)` instead of `d` if you need to delete keys mid-loop.",
        )

    friendly = _safe_friendly_explanation(exc, tb)
    return rule(
        "runtime-generic",
        f"{exc_type}: {raw_msg[:100]}" if raw_msg else exc_type,
        f"Python stopped with `{exc_type}`",
        friendly or raw_msg or exc_type,
        friendly or f"Python hit an unexpected `{exc_type}` on line {line}: {raw_msg}",
        "Inspect the failing sub-expression and Locals at Failure below to see which variable drifted from what you expected.",
        "Check the highlighted expression and local variable values right at line " + str(line) + ".",
    )


def detect_static_dsa_warnings(code_str: str) -> list[dict]:
    """AST static lint & silent DSA bug detectors (returns 0-runtime-error traps too)."""
    warnings = []
    try:
        tree = ast.parse(code_str)
    except SyntaxError:
        return warnings

    class Visitor(ast.NodeVisitor):
        def visit_BinOp(self, node: ast.BinOp):
            # [[0] * cols] * rows shallow list aliasing trap
            if isinstance(node.op, ast.Mult) and isinstance(node.left, ast.List):
                for elt in node.left.elts:
                    if isinstance(elt, ast.List) or (
                        isinstance(elt, ast.BinOp) and isinstance(elt.op, ast.Mult) and isinstance(elt.left, ast.List)
                    ):
                        warnings.append({
                            "id": "shallow-nested-list-mul",
                            "line": node.lineno,
                            "plain": "Alert: `[[...] * m] * n` duplicates the SAME inner list reference across every row—changing `grid[0][1]` mutates `grid[1][1]` too! Use `[[0] * m for _ in range(n)]`.",
                            "story": "Alert: multiplying a list of lists shares one single row object across all rows! Use a list comprehension `[[0] * m for _ in range(n)]` so each row is independent.",
                        })
            self.generic_visit(node)

        def visit_Assign(self, node: ast.Assign):
            if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Attribute):
                if node.value.func.attr in ("sort", "reverse", "append", "extend", "clear"):
                    warnings.append({
                        "id": "inplace-method-returns-none",
                        "line": node.lineno,
                        "plain": f"Bug trap: `.{node.value.func.attr}()` mutates in place and returns `None`! Reassigning it overwrites your variable with `None`.",
                        "story": f"Bug trap: `.{node.value.func.attr}()` changes the existing list and hands back `None`, wiping out your name tag if you assign it!",
                    })
            self.generic_visit(node)

        def visit_BoolOp(self, node: ast.BoolOp):
            if isinstance(node.op, ast.Or) and any(isinstance(v, ast.Compare) for v in node.values):
                if any(isinstance(v, ast.Constant) and bool(v.value) is True for v in node.values):
                    warnings.append({
                        "id": "bool-or-value-precedence",
                        "line": node.lineno,
                        "plain": "Precedence trap: `if x == 1 or 2:` parses as `(x == 1) or (2)`, which is ALWAYS truthy! Write `if x == 1 or x == 2:` or `if x in (1, 2):`.",
                        "story": "Trap: `x == 1 or 2` asks `(is x equal to 1?) or (is 2 non-zero?)`—and 2 is always non-zero! Write `x in (1, 2)`.",
                    })
            self.generic_visit(node)

    Visitor().visit(tree)
    return warnings
