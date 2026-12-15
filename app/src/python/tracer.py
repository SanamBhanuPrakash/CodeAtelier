import ast
import builtins
import collections
import copy
import datetime
import functools
import heapq
import inspect
import io
import json
import math
import os
import random
import sys
import time
import tracemalloc
import traceback
import bisect
import itertools
import typing

from error_rules import detect_static_dsa_warnings, translate_error

MAX_STEPS = 5000
MAX_WALL_SEC = 5.0
MAX_STDOUT_BYTES = 65536
MAX_MEM_BYTES = 128 * 1024 * 1024
MAX_SLEEP_VIRTUAL_SEC = 30.0
KEYFRAME_INTERVAL = 50
MAX_RECURSION_COLLAPSE = 64

_REAL_PERF_COUNTER = time.perf_counter


class NeedInputSignal(BaseException):
    def __init__(self, prompt: str, mode: str = "line"):
        super().__init__(prompt)
        self.prompt = prompt
        self.mode = mode


class ExecutionLimitError(Exception):
    pass


def serialize_value(val, heap_out: dict, seen_ids: dict, depth: int = 0):
    if val is None:
        return None
    if isinstance(val, bool):
        return val
    if isinstance(val, int):
        if -9007199254740991 <= val <= 9007199254740991:
            return val
        return {"__pyType": "bigint", "value": str(val)[:512]}
    if isinstance(val, float):
        if math.isnan(val):
            return {"__pyType": "nan"}
        if math.isinf(val):
            return {"__pyType": "inf" if val > 0 else "neg_inf"}
        if val == 0.0 and math.copysign(1.0, val) < 0:
            return {"__pyType": "neg_zero"}
        return val
    if isinstance(val, str):
        return val[:2048]
    if isinstance(val, bytes):
        return {"__pyType": "bytes", "preview": repr(val[:64])[:512], "totalLen": len(val)}

    obj_key = f"h_{id(val)}"
    if isinstance(val, (list, tuple, set, dict)) or hasattr(val, "__dict__"):
        if id(val) in seen_ids or depth >= 3:
            return {"__pyType": "ref", "id": obj_key}
        seen_ids[id(val)] = True

        if isinstance(val, (list, tuple, set)):
            kind = "list" if isinstance(val, list) else ("tuple" if isinstance(val, tuple) else "set")
            raw_items = list(val)
            trunc = len(raw_items) if len(raw_items) > 100 else None
            items = [serialize_value(x, heap_out, seen_ids, depth + 1) for x in raw_items[:100]]
            node = {"__pyType": kind, "items": items}
            if trunc is not None:
                node["truncatedLen"] = trunc
            if depth == 0:
                heap_out[obj_key] = node
                return {"__pyType": "ref", "id": obj_key}
            return node

        if isinstance(val, dict):
            raw_entries = list(val.items())
            trunc = len(raw_entries) if len(raw_entries) > 100 else None
            entries = [
                [
                    serialize_value(k, heap_out, seen_ids, depth + 1),
                    serialize_value(v, heap_out, seen_ids, depth + 1),
                ]
                for k, v in raw_entries[:100]
            ]
            node = {"__pyType": "dict", "entries": entries}
            if trunc is not None:
                node["truncatedLen"] = trunc
            if depth == 0:
                heap_out[obj_key] = node
                return {"__pyType": "ref", "id": obj_key}
            return node

        # Custom object (e.g. ListNode / TreeNode)
        d = {k: v for k, v in vars(val).items() if not str(k).startswith("_")}
        entries = [[str(k)[:64], serialize_value(v, heap_out, seen_ids, depth + 1)] for k, v in list(d.items())[:32]]
        node = {"__pyType": "dict", "entries": [["__class__", type(val).__name__]] + entries}
        if depth == 0:
            heap_out[obj_key] = node
            return {"__pyType": "ref", "id": obj_key}
        return node

    return repr(val)[:256]


class _ExprInstrumentor(ast.NodeTransformer):
    """Wraps non-store sub-expressions in _viz_expr(sl, sc, el, ec, src, val) preserving short-circuiting."""

    def __init__(self, source: str):
        self.source = source

    def _wrap(self, node: ast.AST) -> ast.AST:
        seg = ast.get_source_segment(self.source, node) or ""
        if not seg or len(seg) > 200:
            return node
        sl = getattr(node, "lineno", 1)
        sc = getattr(node, "col_offset", 0)
        el = getattr(node, "end_lineno", sl)
        ec = getattr(node, "end_col_offset", sc + len(seg))
        call = ast.Call(
            func=ast.Name(id="_viz_expr", ctx=ast.Load()),
            args=[
                ast.Constant(value=int(sl)),
                ast.Constant(value=int(sc)),
                ast.Constant(value=int(el)),
                ast.Constant(value=int(ec)),
                ast.Constant(value=seg[:240]),
                node,
            ],
            keywords=[],
        )
        return ast.copy_location(call, node)

    def _visit_expr_child(self, node: ast.AST) -> ast.AST:
        if isinstance(node, (ast.Name, ast.Attribute, ast.Subscript)):
            ctx = getattr(node, "ctx", None)
            if isinstance(ctx, (ast.Store, ast.Del)):
                # Only instrument index expression inside Subscript store target (`a[i] = 1`)
                if isinstance(node, ast.Subscript):
                    node.slice = self.visit(node.slice)
                return node
        return self.visit(node)

    def visit_BinOp(self, node: ast.BinOp):
        node.left = self._visit_expr_child(node.left)
        node.right = self._visit_expr_child(node.right)
        return self._wrap(node)

    def visit_Compare(self, node: ast.Compare):
        node.left = self._visit_expr_child(node.left)
        node.comparators = [self._visit_expr_child(c) for c in node.comparators]
        return self._wrap(node)

    def visit_BoolOp(self, node: ast.BoolOp):
        node.values = [self._visit_expr_child(v) for v in node.values]
        return self._wrap(node)

    def visit_Subscript(self, node: ast.Subscript):
        if isinstance(node.ctx, (ast.Store, ast.Del)):
            node.slice = self._visit_expr_child(node.slice)
            return node
        node.value = self._visit_expr_child(node.value)
        node.slice = self._visit_expr_child(node.slice)
        return self._wrap(node)

    def visit_Call(self, node: ast.Call):
        # Skip wrapping direct _viz_* helpers
        if isinstance(node.func, ast.Name) and node.func.id == "_viz_expr":
            return node
        node.args = [self._visit_expr_child(a) for a in node.args]
        for kw in node.keywords:
            kw.value = self._visit_expr_child(kw.value)
        return self._wrap(node)


class _ReplayStdin(io.TextIOBase):
    def __init__(self, inputs: list[str], eof_closed: bool, stdout_buf: io.StringIO, harness):
        self._inputs = inputs
        self._idx = 0
        self._buf = ""
        self._eof_closed = eof_closed
        self._stdout = stdout_buf
        self._harness = harness

    def isatty(self):
        return False

    @property
    def encoding(self):
        return "utf-8"

    def _tail_prompt(self) -> str:
        s = self._stdout.getvalue()
        return s[-300:] if s else "Enter input:"

    def _refill_next_line(self, mode: str) -> bool:
        if self._idx < len(self._inputs):
            raw = self._inputs[self._idx]
            self._idx += 1
            line = raw if raw.endswith("\n") else raw + "\n"
            self._buf += line
            # Transcript echo
            self._stdout.write(line)
            return True
        if self._eof_closed:
            return False
        sig = NeedInputSignal(self._tail_prompt(), mode=mode)
        self._harness.pending_need_input = sig
        raise sig

    def readline(self, size: int = -1) -> str:
        if "\n" not in self._buf:
            while "\n" not in self._buf:
                if not self._refill_next_line("line"):
                    break
        if not self._buf:
            return ""
        nl = self._buf.find("\n")
        end = (nl + 1) if nl >= 0 else len(self._buf)
        if size is not None and size >= 0:
            end = min(end, size)
        out = self._buf[:end]
        self._buf = self._buf[end:]
        return out

    def read(self, size: int = -1) -> str:
        if size is None or size < 0:
            while self._refill_next_line("eof"):
                pass
            out = self._buf
            self._buf = ""
            return out
        while len(self._buf) < size:
            if not self._refill_next_line("eof"):
                break
        out = self._buf[:size]
        self._buf = self._buf[size:]
        return out

    def readlines(self, hint: int = -1) -> list[str]:
        res = []
        while True:
            ln = self.readline()
            if not ln:
                break
            res.append(ln)
        return res


class _RecordingStdout(io.TextIOBase):
    def __init__(self, full_buf: io.StringIO, step_buf: io.StringIO):
        self._full = full_buf
        self._step = step_buf
        self.total_bytes = 0

    def write(self, s: str) -> int:
        if not isinstance(s, str):
            s = str(s)
        encoded_len = len(s.encode("utf-8", errors="replace"))
        if self.total_bytes + encoded_len > MAX_STDOUT_BYTES:
            remain = max(0, MAX_STDOUT_BYTES - self.total_bytes)
            chunk = s[:remain]
            self._full.write(chunk)
            self._step.write(chunk)
            self.total_bytes = MAX_STDOUT_BYTES
            raise ExecutionLimitError("stdout_cap: Output exceeded 64 KB limit.")
        self.total_bytes += encoded_len
        self._full.write(s)
        self._step.write(s)
        return len(s)

    def flush(self):
        pass


def _make_safe_sys_proxy():
    class _SafeSysProxy:
        stdin = property(lambda self: sys.stdin)
        stdout = property(lambda self: sys.stdout)
        stderr = property(lambda self: sys.stderr)
        maxsize = sys.maxsize
        version = sys.version
        version_info = sys.version_info

        @staticmethod
        def getrecursionlimit():
            return sys.getrecursionlimit()

        @staticmethod
        def setrecursionlimit(n: int):
            if not isinstance(n, int) or n < 10 or n > 1500:
                raise ValueError("Recursion limit must stay between 10 and 1500 inside sandbox")
            sys.setrecursionlimit(n)

        @staticmethod
        def settrace(_fn=None):
            raise PermissionError("Sandbox tracer cannot be disabled or replaced by user code")

    return _SafeSysProxy()


_BLOCKED_USER_IMPORTS = frozenset({
    "builtins", "io", "os", "sys", "importlib", "traceback",
    "ctypes", "gc", "js", "pyodide", "tracer", "error_rules",
    "subprocess", "socket", "urllib", "http", "pathlib", "shutil",
})


def _make_sandbox_builtins():
    orig_import = builtins.__import__
    safe_sys = _make_safe_sys_proxy()

    def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
        root_mod = str(name).split(".")[0]
        if root_mod == "sys":
            return safe_sys
        if root_mod in _BLOCKED_USER_IMPORTS:
            raise ImportError(f"Sandbox policy blocks importing '{name}'")
        return orig_import(name, globals, locals, fromlist, level)

    custom_builtins = dict(vars(builtins))
    custom_builtins["__import__"] = _safe_import
    for blocked in ("open", "breakpoint", "eval", "exec"):
        custom_builtins.pop(blocked, None)
    return custom_builtins


def _build_safe_globals(expr_hook, run_seed: int, run_base_ns: int, step_counter_ref: list[int], virtual_sleep_ref: list[int]):
    # Deterministic clock facade (separate from real watchdog)
    class _DetTime:
        def __getattr__(self, name):
            return getattr(time, name)

        def time(self):
            return (run_base_ns + step_counter_ref[0] * 1_000_000 + virtual_sleep_ref[0]) / 1e9

        def time_ns(self):
            return run_base_ns + step_counter_ref[0] * 1_000_000 + virtual_sleep_ref[0]

        def monotonic(self):
            return (step_counter_ref[0] * 1_000_000 + virtual_sleep_ref[0]) / 1e9

        def monotonic_ns(self):
            return step_counter_ref[0] * 1_000_000 + virtual_sleep_ref[0]

        def perf_counter(self):
            return self.monotonic()

        def perf_counter_ns(self):
            return self.monotonic_ns()

        def sleep(self, secs: float):
            if secs < 0:
                raise ValueError("sleep length must be non-negative")
            add_ns = int(secs * 1e9)
            if virtual_sleep_ref[0] + add_ns > int(MAX_SLEEP_VIRTUAL_SEC * 1e9):
                raise ExecutionLimitError("time_cap: Virtual sleep exceeded 30s limit.")
            virtual_sleep_ref[0] += add_ns

    det_time = _DetTime()
    random.seed(run_seed)

    g = {
        "__name__": "__main__",
        "__builtins__": _make_sandbox_builtins(),
        "_viz_expr": expr_hook,
        # Auto-imported DSA & LeetCode standard helpers (Stage 1 BYOP ergonomics)
        "List": typing.List,
        "Dict": typing.Dict,
        "Set": typing.Set,
        "Tuple": typing.Tuple,
        "Optional": typing.Optional,
        "Any": typing.Any,
        "collections": collections,
        "deque": collections.deque,
        "Counter": collections.Counter,
        "defaultdict": collections.defaultdict,
        "heapq": heapq,
        "bisect": bisect,
        "math": math,
        "itertools": itertools,
        "functools": functools,
        "random": random,
        "time": det_time,
    }
    return g


def _reset_sandbox_fs():
    try:
        os.makedirs("/home/pyodide", exist_ok=True)
        os.chdir("/home/pyodide")
        for entry in os.listdir("/home/pyodide"):
            p = os.path.join("/home/pyodide", entry)
            try:
                if os.path.isfile(p) or os.path.islink(p):
                    os.unlink(p)
            except Exception:
                pass
    except Exception:
        pass


def run_trace(
    code: str,
    inputs: list[str] | None = None,
    eof_closed: bool = False,
    run_seed: int = 42,
    run_base_ns: int = 1797240000_000_000_000,
    entry_function: str | None = None,
    call_args_json: str | None = None,
    max_steps: int = MAX_STEPS,
) -> dict:
    inputs = inputs or []
    _reset_sandbox_fs()

    static_warnings = detect_static_dsa_warnings(code)

    # Compile user code + optional function driver
    driver_lines = ""
    prebound_args = None
    if entry_function and call_args_json is not None:
        prebound_args = _from_tagged_value(json.loads(call_args_json))
        # Support both top-level functions and class Solution methods via prebound globals (zero string interpolation)
        driver_lines = (
            "\nif _viz_fn_name in globals() and callable(globals()[_viz_fn_name]):\n"
            "    _viz_result = globals()[_viz_fn_name](*_viz_args)\n"
            "elif 'Solution' in globals():\n"
            "    _viz_sol = globals()['Solution']()\n"
            "    _viz_result = getattr(_viz_sol, _viz_fn_name)(*_viz_args)\n"
        )

    user_line_count = len(code.splitlines())
    full_code = code + driver_lines

    t_parse0 = _REAL_PERF_COUNTER()
    try:
        parsed_raw_user = ast.parse(code, filename="<user_code>", mode="exec")
        parse_ms = round((_REAL_PERF_COUNTER() - t_parse0) * 1000, 2)
        ast_node_count = sum(1 for _ in ast.walk(parsed_raw_user))
        t_comp0 = _REAL_PERF_COUNTER()
        raw_compiled = compile(parsed_raw_user, "<user_code>", "exec")
        compile_ms = round((_REAL_PERF_COUNTER() - t_comp0) * 1000, 2)
        pipeline_meta = {
            "parseMs": max(0.01, parse_ms),
            "compileMs": max(0.01, compile_ms),
            "astNodeCount": int(ast_node_count),
            "bytecodeLen": int(len(raw_compiled.co_code)),
            "coNames": [str(n)[:64] for n in raw_compiled.co_names[:30]],
            "coConstsCount": int(len(raw_compiled.co_consts)),
        }
        parsed = parsed_raw_user if not driver_lines else ast.parse(full_code, filename="<user_code>", mode="exec")
    except SyntaxError as se:
        parse_ms = round((_REAL_PERF_COUNTER() - t_parse0) * 1000, 2)
        return {
            "schemaVersion": 4,
            "cleanCode": code,
            "heapInit": [],
            "keyframes": [],
            "steps": [],
            "stdout": "",
            "truncatedReason": "none",
            "autopsy": translate_error(se, code),
            "pipelineMeta": {
                "parseMs": max(0.01, parse_ms),
                "compileMs": 0.0,
                "astNodeCount": 0,
                "bytecodeLen": 0,
                "coNames": [],
                "coConstsCount": 0,
            },
            "needInput": None,
            "staticWarnings": static_warnings,
        }

    # Instrument AST ONLY on user lines
    instrumented = _ExprInstrumentor(full_code).visit(parsed)
    ast.fix_missing_locations(instrumented)
    compiled = compile(instrumented, "<user_code>", "exec")

    step_exprs: list[dict] = []
    step_counter_ref = [0]
    virtual_sleep_ref = [0]

    def _viz_expr(sl: int, sc: int, el: int, ec: int, src: str, val):
        if sl <= user_line_count:
            tmp_heap = {}
            sval = serialize_value(val, tmp_heap, {}, depth=0)
            if len(step_exprs) < 64:
                step_exprs.append({"span": [sl, sc, el, ec], "source": src, "value": sval})
        return val

    class _Harness:
        pending_need_input = None

    harness = _Harness()
    stdout_full = io.StringIO()
    stdout_step = io.StringIO()
    rec_stdout = _RecordingStdout(stdout_full, stdout_step)
    replay_stdin = _ReplayStdin(inputs, eof_closed, stdout_full, harness)

    exec_globals = _build_safe_globals(_viz_expr, run_seed, run_base_ns, step_counter_ref, virtual_sleep_ref)
    if entry_function:
        exec_globals["_viz_fn_name"] = entry_function
    if prebound_args is not None:
        exec_globals["_viz_args"] = prebound_args

    prev_frames: dict[str, dict] = {}
    prev_heap: dict[str, dict] = {}
    steps: list[dict] = []
    keyframes: list[dict] = []
    heap_init: list = []
    truncated_reason = "none"
    last_tb = None
    last_exc = None
    last_locals_dict: dict = {}

    start_real = _REAL_PERF_COUNTER()
    tracemalloc.start()

    orig_stdin, orig_stdout, orig_stderr = sys.stdin, sys.stdout, sys.stderr
    orig_time_sleep = time.sleep
    orig_time_time = time.time
    orig_time_mono = time.monotonic

    # Patch time module functions globally during execution so `import time; time.sleep()` also obeys virtual clock
    time.sleep = exec_globals["time"].sleep
    time.time = exec_globals["time"].time
    time.monotonic = exec_globals["time"].monotonic

    sys.stdin = replay_stdin
    sys.stdout = rec_stdout
    sys.stderr = rec_stdout

    def _extract_active_frames(top_frame):
        chain = []
        f = top_frame
        while f is not None:
            if f.f_code.co_filename == "<user_code>" and f.f_lineno <= user_line_count:
                chain.append(f)
            f = f.f_back
        chain.reverse()
        if len(chain) > MAX_RECURSION_COLLAPSE:
            chain = chain[:16] + chain[-16:]
        return chain

    def _record_step(event_kind: str, top_frame, return_val=None, has_return_val: bool = False):
        nonlocal prev_frames, prev_heap, truncated_reason, last_locals_dict
        if harness.pending_need_input is not None:
            raise harness.pending_need_input

        step_idx = step_counter_ref[0]
        if step_idx >= max_steps:
            truncated_reason = "step_cap"
            raise ExecutionLimitError("step_cap: Execution reached 5,000-step limit.")
        if _REAL_PERF_COUNTER() - start_real > MAX_WALL_SEC:
            truncated_reason = "time_cap"
            raise ExecutionLimitError("time_cap: Execution exceeded 5.0-second limit.")
        if step_idx % 50 == 0:
            cur_mem, _ = tracemalloc.get_traced_memory()
            if cur_mem > MAX_MEM_BYTES:
                truncated_reason = "memory_cap"
                raise ExecutionLimitError("memory_cap: Allocation exceeded 128 MB limit.")

        chain = _extract_active_frames(top_frame)
        if not chain:
            return

        current_heap: dict[str, object] = {}
        current_frames: dict[str, dict] = {}
        ordered_fids: list[str] = []
        ref_counter: collections.Counter = collections.Counter()
        top_scalar_ids: list[list[str]] = []

        for idx, f in enumerate(chain):
            fid = f"f_{idx}_{f.f_code.co_name}_{id(f)}"
            raw_loc = dict(f.f_locals)  # PEP 667 FrameLocalsProxy coercion
            if idx == len(chain) - 1:
                last_locals_dict = raw_loc
            locals_entries = []
            for k, v in raw_loc.items():
                ks = str(k)
                if (ks.startswith("__") and ks.endswith("__")) or ks.startswith("_viz_") or ks in ("List", "Dict", "Set", "Tuple", "Optional", "Any", "collections", "deque", "Counter", "defaultdict", "heapq", "bisect", "math", "itertools", "functools", "random", "time"):
                    continue
                if inspect.ismodule(v) or inspect.isfunction(v) or inspect.isbuiltin(v) or inspect.isclass(v) or inspect.ismethod(v):
                    continue
                ser = serialize_value(v, current_heap, {}, depth=0)
                locals_entries.append([ks[:128], ser])
                if isinstance(ser, dict) and ser.get("__pyType") == "ref" and "id" in ser:
                    ref_counter[ser["id"]] += 1
                elif idx == len(chain) - 1 and len(top_scalar_ids) < 24:
                    top_scalar_ids.append([ks[:64], f"0x{id(v):x}"[-10:]])

            current_frames[fid] = {
                "frameId": fid,
                "name": "<module>" if f.f_code.co_name == "<module>" else f.f_code.co_name,
                "line": int(f.f_lineno),
                "locals": locals_entries,
            }
            ordered_fids.append(fid)

        # Compute frameDelta
        popped_any_frame = False
        frame_delta = []
        for old_fid in list(prev_frames.keys()):
            if old_fid not in current_frames:
                popped_any_frame = True
                frame_delta.append({"op": "pop", "frameId": old_fid, "name": prev_frames[old_fid]["name"], "line": prev_frames[old_fid]["line"]})
        for fid in ordered_fids:
            cf = current_frames[fid]
            if fid not in prev_frames:
                frame_delta.append({"op": "push", "frameId": fid, "name": cf["name"], "line": cf["line"], "localsSet": cf["locals"]})
            else:
                pf = prev_frames[fid]
                prev_map = {k: v for k, v in pf["locals"]}
                cur_map = {k: v for k, v in cf["locals"]}
                lset = [[k, v] for k, v in cf["locals"] if k not in prev_map or prev_map[k] != v]
                ldel = [k for k in prev_map if k not in cur_map]
                if lset or ldel or pf["line"] != cf["line"]:
                    d_entry = {"op": "update", "frameId": fid, "name": cf["name"], "line": cf["line"]}
                    if lset:
                        d_entry["localsSet"] = lset
                    if ldel:
                        d_entry["localsDel"] = ldel
                    frame_delta.append(d_entry)

        # Compute heapDelta (explicit set / del — zero null collision!)
        if has_return_val:
            sret = serialize_value(return_val, current_heap, {}, depth=0)
            if isinstance(sret, dict) and sret.get("__pyType") == "ref" and "id" in sret:
                ref_counter[sret["id"]] += 1
            if len(step_exprs) < 64:
                step_exprs.append({"span": [int(chain[-1].f_lineno), 0, int(chain[-1].f_lineno), 0], "source": "return", "value": sret})

        heap_delta = []
        for hid, hval in current_heap.items():
            if hid not in prev_heap or prev_heap[hid] != hval:
                heap_delta.append({"op": "set", "objId": hid, "value": hval})
        for hid in prev_heap:
            if hid not in current_heap:
                heap_delta.append({"op": "del", "objId": hid, "reason": "frame_pop" if popped_any_frame else "rebound_gc"})

        traced_cur, traced_peak = tracemalloc.get_traced_memory()
        stdout_delta = stdout_step.getvalue()
        stdout_step.seek(0)
        stdout_step.truncate(0)

        clean_line = int(chain[-1].f_lineno)
        step_obj = {
            "step": step_idx,
            "cleanLine": clean_line,
            "event": event_kind,
            "frameDelta": frame_delta,
            "heapDelta": heap_delta,
            "stdoutDelta": stdout_delta,
            "memStats": {
                "tracedBytes": int(traced_cur),
                "peakBytes": int(traced_peak),
                "liveHeapCount": int(len(current_heap)),
                "scalarIds": top_scalar_ids,
                "refCounts": [[str(k), int(v)] for k, v in list(ref_counter.items())[:40]],
            },
        }
        if step_exprs:
            step_obj["exprs"] = list(step_exprs)
            step_exprs.clear()

        steps.append(step_obj)

        if step_idx % KEYFRAME_INTERVAL == 0:
            keyframes.append({
                "step": step_idx,
                "stdoutSoFar": stdout_full.getvalue(),
                "frames": [current_frames[fid] for fid in ordered_fids],
                "heap": [[k, v] for k, v in current_heap.items()],
            })

        prev_frames = current_frames
        prev_heap = current_heap
        step_counter_ref[0] += 1

    def _trace(frame, event, arg):
        if harness.pending_need_input is not None:
            raise harness.pending_need_input
        if frame.f_code.co_filename != "<user_code>":
            return None
        if event == "call":
            if frame.f_lineno <= user_line_count:
                _record_step("call", frame)
            return _trace
        elif event == "line":
            if frame.f_lineno <= user_line_count:
                _record_step("step_line", frame)
        elif event == "return":
            if frame.f_lineno <= user_line_count:
                if frame.f_code.co_name != "<module>":
                    _record_step("return", frame, return_val=arg, has_return_val=True)
                else:
                    _record_step("return", frame)
        elif event == "exception":
            exc_cls = arg[0]
            if issubclass(exc_cls, NeedInputSignal):
                raise arg[1]
            if frame.f_lineno <= user_line_count:
                _record_step("exception", frame)
        return _trace

    need_input_req = None
    autopsy = None

    try:
        sys.settrace(_trace)
        exec(compiled, exec_globals, exec_globals)
    except NeedInputSignal as nis:
        need_input_req = {"prompt": nis.prompt, "mode": nis.mode}
    except ExecutionLimitError as ele:
        msg = str(ele)
        if msg.startswith("stdout_cap:"):
            truncated_reason = "stdout_cap"
        elif msg.startswith("memory_cap:"):
            truncated_reason = "memory_cap"
        elif msg.startswith("time_cap:"):
            truncated_reason = "time_cap"
        else:
            truncated_reason = "step_cap"
        autopsy = translate_error(
            TimeoutError(msg),
            code,
            None,
            [[str(k), serialize_value(v, {}, {}, 0)] for k, v in list(last_locals_dict.items())[:24]],
        )
    except BaseException as exc:
        last_exc = exc
        last_tb = exc.__traceback__
        loc_ser = [[str(k), serialize_value(v, {}, {}, 0)] for k, v in list(last_locals_dict.items())[:24]]
        autopsy = translate_error(exc, code, last_tb, loc_ser, last_locals_dict, exec_globals)
    finally:
        sys.settrace(None)
        tracemalloc.stop()
        sys.stdin, sys.stdout, sys.stderr = orig_stdin, orig_stdout, orig_stderr
        time.sleep = orig_time_sleep
        time.time = orig_time_time
        time.monotonic = orig_time_mono

    return {
        "schemaVersion": 4,
        "cleanCode": code,
        "heapInit": heap_init,
        "keyframes": keyframes,
        "steps": steps,
        "stdout": stdout_full.getvalue(),
        "truncatedReason": truncated_reason,
        "autopsy": autopsy,
        "pipelineMeta": pipeline_meta,
        "needInput": need_input_req,
        "staticWarnings": static_warnings,
    }


def _from_tagged_value(val):
    if val is None or isinstance(val, (bool, int, float, str)):
        return val
    if isinstance(val, dict) and "__pyType" in val:
        t = val["__pyType"]
        if t == "nan":
            return float("nan")
        if t == "inf":
            return float("inf")
        if t == "neg_inf":
            return float("-inf")
        if t == "neg_zero":
            return -0.0
        if t == "bigint":
            return int(val["value"])
        if t == "list":
            return [_from_tagged_value(x) for x in val["items"]]
        if t == "tuple":
            return tuple(_from_tagged_value(x) for x in val["items"])
        if t == "set":
            return set(_from_tagged_value(x) for x in val["items"])
        if t == "dict":
            return {_from_tagged_value(k): _from_tagged_value(v) for k, v in val["entries"]}
    if isinstance(val, list):
        return [_from_tagged_value(x) for x in val]
    return val


def _normalize_nested(val):
    if isinstance(val, (list, tuple)):
        return sorted((_normalize_nested(x) for x in val), key=lambda x: json.dumps(x, sort_keys=True, default=str))
    return val


def _strict_py_equal(a, b, oracle_mode: str = "exact") -> bool:
    if oracle_mode == "unordered_nested" and isinstance(a, list) and isinstance(b, list):
        return _strict_py_equal(_normalize_nested(a), _normalize_nested(b), "exact")
    if oracle_mode == "unordered_multiset" and isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return False
        used = [False] * len(b)
        for x in a:
            matched = False
            for j, y in enumerate(b):
                if not used[j] and _strict_py_equal(x, y, "exact"):
                    used[j] = True
                    matched = True
                    break
            if not matched:
                return False
        return True
    if oracle_mode == "float_close" and isinstance(a, (int, float)) and not isinstance(a, bool) and isinstance(b, (int, float)) and not isinstance(b, bool):
        return abs(float(a) - float(b)) <= 1e-6
    if type(a) is not type(b):
        return False
    if isinstance(a, float):
        if math.isnan(a) and math.isnan(b):
            return True
        return a == b
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(_strict_py_equal(x, y, "exact") for x, y in zip(a, b))
    if isinstance(a, dict):
        return len(a) == len(b) and all(k in b and _strict_py_equal(v, b[k], "exact") for k, v in a.items())
    return a == b


def run_tests(code: str, entry_function: str, tests_json: str, oracle_mode: str = "exact") -> list[dict]:
    tests = json.loads(tests_json)
    results = []
    suite_t0 = _REAL_PERF_COUNTER()
    safe_builtins = _make_sandbox_builtins()

    def _safe_test_sleep(_secs: float):
        return None

    # Execute with step/memory/wall limits, cumulative suite timeout, and stdio isolation
    for tc in tests:
        t0 = _REAL_PERF_COUNTER()
        if t0 - suite_t0 > 5.0:
            results.append({
                "id": tc["id"],
                "passed": False,
                "input": tc["input"],
                "expected": tc["expected"],
                "error": "TimeoutError: Cumulative test suite limit (5.0s) exceeded.",
                "durationMs": round((_REAL_PERF_COUNTER() - t0) * 1000, 2),
            })
            continue
        ns = {
            "__name__": "__main__",
            "__builtins__": safe_builtins,
            "List": typing.List,
            "Dict": typing.Dict,
            "Set": typing.Set,
            "Tuple": typing.Tuple,
            "Optional": typing.Optional,
            "Any": typing.Any,
            "collections": collections,
            "deque": collections.deque,
            "Counter": collections.Counter,
            "defaultdict": collections.defaultdict,
            "heapq": heapq,
            "bisect": bisect,
            "math": math,
            "itertools": itertools,
            "functools": functools,
        }
        try:
            test_steps = [0]
            test_t0 = _REAL_PERF_COUNTER()
            tracemalloc.start()

            def _guard_trace(frame, event, arg):
                test_steps[0] += 1
                if test_steps[0] > 150000:
                    raise ExecutionLimitError("Test step limit reached (possible infinite loop).")
                if test_steps[0] % 256 == 0:
                    now = _REAL_PERF_COUNTER()
                    if (now - test_t0) > 2.5 or (now - suite_t0) > 5.0:
                        raise ExecutionLimitError("Test wall timeout exceeded.")
                    cur_mem, _ = tracemalloc.get_traced_memory()
                    if cur_mem > MAX_MEM_BYTES:
                        raise ExecutionLimitError("Test memory limit (128 MB) exceeded.")
                return _guard_trace

            orig_in, orig_out, orig_err = sys.stdin, sys.stdout, sys.stderr
            orig_sleep = time.sleep
            sys.stdin = io.StringIO("")
            sys.stdout = io.StringIO()
            sys.stderr = io.StringIO()
            time.sleep = _safe_test_sleep
            try:
                compiled_test = compile(code, "<user_code>", "exec")
                sys.settrace(_guard_trace)
                exec(compiled_test, ns, ns)
                fn = ns.get(entry_function)
                if fn is None and "Solution" in ns:
                    sol = ns["Solution"]()
                    fn = getattr(sol, entry_function, None)
                if fn is None:
                    results.append({
                        "id": tc["id"],
                        "passed": False,
                        "input": tc["input"],
                        "expected": tc["expected"],
                        "error": f"Function `{entry_function}` not found.",
                        "durationMs": round((_REAL_PERF_COUNTER() - t0) * 1000, 2),
                    })
                    continue
                args = copy.deepcopy([_from_tagged_value(x) for x in tc["input"]])
                expected = _from_tagged_value(tc["expected"])
                actual = fn(*args)
            finally:
                sys.settrace(None)
                tracemalloc.stop()
                time.sleep = orig_sleep
                sys.stdin, sys.stdout, sys.stderr = orig_in, orig_out, orig_err
            passed = _strict_py_equal(actual, expected, oracle_mode)
            results.append({
                "id": tc["id"],
                "passed": passed,
                "input": tc["input"],
                "expected": tc["expected"],
                "actual": serialize_value(actual, {}, {}, 0),
                "durationMs": round((_REAL_PERF_COUNTER() - t0) * 1000, 2),
            })
        except BaseException as exc:
            tr = translate_error(exc, code, exc.__traceback__)
            results.append({
                "id": tc["id"],
                "passed": False,
                "input": tc["input"],
                "expected": tc["expected"],
                "error": f"{tr['exceptionType']}: {tr['whatPlain']}",
                "durationMs": round((_REAL_PERF_COUNTER() - t0) * 1000, 2),
            })
    return results


# Strict AST Allowlist for BYOP Chaffs / AI-drafted functions (Gate A)
_ALLOWED_AST_NODES = (
    ast.Module, ast.FunctionDef, ast.arguments, ast.arg, ast.Return,
    ast.Assign, ast.AugAssign, ast.AnnAssign, ast.If, ast.For, ast.While,
    ast.Break, ast.Continue, ast.Pass, ast.Expr, ast.BinOp, ast.UnaryOp,
    ast.BoolOp, ast.Compare, ast.IfExp, ast.Call, ast.Subscript, ast.Slice,
    ast.Attribute, ast.Name, ast.Constant, ast.List, ast.Tuple, ast.Set, ast.Dict,
    ast.ListComp, ast.SetComp, ast.DictComp, ast.comprehension, ast.Lambda,
    ast.ImportFrom, ast.alias,
    ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow,
    ast.BitAnd, ast.BitOr, ast.BitXor, ast.LShift, ast.RShift,
    ast.UAdd, ast.USub, ast.Not, ast.Invert, ast.And, ast.Or,
    ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.Is, ast.IsNot, ast.In, ast.NotIn,
    ast.Load, ast.Store, ast.Del,
)
_ALLOWED_FROM_MODULES = {"collections", "heapq", "bisect", "math", "itertools", "functools", "typing"}
_BANNED_NAMES = {
    "eval", "exec", "compile", "open", "input", "getattr", "setattr", "delattr",
    "globals", "locals", "vars", "dir", "type", "object", "memoryview", "bytearray",
    "format", "format_map",
    "print", "js", "pyodide", "ctypes", "gc", "sys", "os", "__import__",
}


def validate_safe_byop_ast(code: str) -> tuple[bool, str]:
    if len(code.splitlines()) > 45:
        return False, "Exceeds 45-line limit"
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return False, f"SyntaxError: {e}"
    node_count = 0
    fn_defs = 0
    for node in ast.walk(tree):
        node_count += 1
        if node_count > 400:
            return False, "AST node count exceeds 400"
        if not isinstance(node, _ALLOWED_AST_NODES):
            return False, f"Disallowed AST node: {type(node).__name__}"
        if isinstance(node, ast.FunctionDef):
            fn_defs += 1
            if fn_defs > 2:
                return False, "Max 2 FunctionDef allowed"
        if isinstance(node, ast.ImportFrom):
            if node.module not in _ALLOWED_FROM_MODULES:
                return False, f"Disallowed import module: {node.module}"
        if isinstance(node, ast.Name) and (node.id in _BANNED_NAMES or node.id.startswith("_")):
            return False, f"Disallowed identifier: {node.id}"
        if isinstance(node, ast.Attribute) and (node.attr in _BANNED_NAMES or node.attr.startswith("_")):
            return False, f"Disallowed attribute: {node.attr}"
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Pow, ast.LShift)):
            if not isinstance(node.right, ast.Constant):
                return False, "Non-constant exponent/shift rejected in BYOP AST"
            if isinstance(node.right.value, (int, float)) and abs(node.right.value) > 64:
                return False, "Exponent/shift exceeds 64"
    return True, "ok"


def run_chaff_probe(
    entry_function: str,
    probe_args_json: str,
    oracle_mode: str,
    wheat_code: str | None,
    chaffs_json: str,
) -> dict:
    probe_args = [_from_tagged_value(x) for x in json.loads(probe_args_json)]
    chaffs = json.loads(chaffs_json)
    def _safe_pow(base, exp, mod=None):
        if isinstance(exp, (int, float)) and abs(exp) > 256:
            raise ValueError("Exponent exceeds 256")
        return pow(base, exp) if mod is None else pow(base, exp, mod)

    safe_builtins = {
        k: getattr(builtins, k)
        for k in (
            "len", "range", "enumerate", "zip", "min", "max", "sum", "abs",
            "sorted", "reversed", "any", "all", "int", "float", "str", "bool",
            "list", "dict", "set", "tuple", "ord", "chr", "round", "divmod",
            "IndexError", "KeyError", "ValueError", "ZeroDivisionError", "TypeError",
        )
    }
    safe_builtins["pow"] = _safe_pow

    def _run_one(fn_code: str):
        ok, reason = validate_safe_byop_ast(fn_code)
        if not ok:
            raise ValueError(f"Unsafe code rejected: {reason}")
        ns = {
            "__builtins__": safe_builtins,
            "collections": collections,
            "deque": collections.deque,
            "Counter": collections.Counter,
            "defaultdict": collections.defaultdict,
            "heapq": heapq,
            "bisect": bisect,
            "math": math,
            "itertools": itertools,
            "functools": functools,
            "List": typing.List,
            "Dict": typing.Dict,
            "Set": typing.Set,
            "Tuple": typing.Tuple,
            "Optional": typing.Optional,
        }
        p_steps = [0]
        p_t0 = _REAL_PERF_COUNTER()

        def _probe_trace(frame, event, arg):
            p_steps[0] += 1
            if p_steps[0] > 80000:
                raise ExecutionLimitError("Probe step limit exceeded.")
            if p_steps[0] % 256 == 0:
                if (_REAL_PERF_COUNTER() - p_t0) > 1.5:
                    raise ExecutionLimitError("Probe wall timeout exceeded.")
                _cur_m, _peak_m = tracemalloc.get_traced_memory()
                if _peak_m > 64 * 1024 * 1024:
                    raise ExecutionLimitError("Probe memory limit exceeded (64 MB).")
            return _probe_trace

        orig_in, orig_out, orig_err = sys.stdin, sys.stdout, sys.stderr
        sys.stdin = io.StringIO("")
        sys.stdout = io.StringIO()
        sys.stderr = io.StringIO()
        tracemalloc.start()
        try:
            sys.settrace(_probe_trace)
            exec(compile(fn_code, "<probe>", "exec"), ns, ns)
            fn = ns.get(entry_function)
            if fn is None and "Solution" in ns:
                fn = getattr(ns["Solution"](), entry_function, None)
            if fn is None:
                raise NameError(f"Missing `{entry_function}`")
            return fn(*copy.deepcopy(probe_args))
        finally:
            sys.settrace(None)
            tracemalloc.stop()
            sys.stdin, sys.stdout, sys.stderr = orig_in, orig_out, orig_err

    wheat_val = None
    wheat_err = None
    if wheat_code:
        try:
            wheat_val = _run_one(wheat_code)
        except BaseException as e:
            wheat_err = f"{type(e).__name__}: {e}"

    outcomes = []
    for ch in chaffs:
        try:
            c_val = _run_one(ch["buggyPython"])
            caught = wheat_err is None and not _strict_py_equal(c_val, wheat_val, oracle_mode)
            outcomes.append({
                "chaffId": ch["id"],
                "name": ch["name"],
                "output": serialize_value(c_val, {}, {}, 0),
                "caught": bool(caught),
                "whyCaughtPlain": ch["whyCaughtPlain"],
                "whyCaughtStory": ch["whyCaughtStory"],
            })
        except BaseException as ce:
            outcomes.append({
                "chaffId": ch["id"],
                "name": ch["name"],
                "exceptionType": type(ce).__name__,
                "caught": True,
                "whyCaughtPlain": ch["whyCaughtPlain"],
                "whyCaughtStory": ch["whyCaughtStory"],
            })

    return {
        **({"wheatOutput": serialize_value(wheat_val, {}, {}, 0)} if wheat_err is None else {}),
        **({"wheatError": wheat_err} if wheat_err is not None else {}),
        "chaffOutcomes": outcomes,
    }


def _scale_probe_args(base_args: list, n_target: int) -> list:
    if not base_args:
        return [list(range(n_target))]
    scaled = []
    # Pair distinct worst-case pattern: place matching elements near the end if two-arg numeric list+target
    if len(base_args) >= 2 and isinstance(base_args[0], list) and isinstance(base_args[1], (int, float)):
        arr = [i * 3 + 1 for i in range(n_target)]
        target_val = arr[-2] + arr[-1] if n_target >= 2 else arr[0]
        scaled.append(arr)
        scaled.append(target_val)
        for rest in base_args[2:]:
            scaled.append(copy.deepcopy(rest))
        return scaled

    for idx, arg in enumerate(base_args):
        if isinstance(arg, list):
            scaled.append([i + 1 for i in range(n_target)])
        elif isinstance(arg, str):
            # Avoid saturating hash table early or guarantee rich scans
            if idx == 0 and len(base_args) == 1:
                scaled.append("".join(chr(97 + (i % 13)) for i in range(n_target)))
            else:
                scaled.append("".join(chr(97 + ((i * 3) % 26)) for i in range(n_target)))
        elif isinstance(arg, int) and not isinstance(arg, bool):
            scaled.append(n_target)
        else:
            scaled.append(copy.deepcopy(arg))
    return scaled


def run_complexity_probe(
    code: str,
    entry_function: str | None = None,
    base_args_json: str | None = None,
) -> dict:
    """Measure operations (trace steps) and peak heap bytes across N=[4, 8, 16, 32] safely."""
    base_args = _from_tagged_value(json.loads(base_args_json)) if base_args_json else []
    safe_builtins = _make_sandbox_builtins()
    suite_t0 = _REAL_PERF_COUNTER()
    sizes = [4, 8, 16, 32]
    points = []
    truncated = False

    if not entry_function:
        return {
            "points": [{"n": 1, "ops": len(code.splitlines()), "peakBytes": 256}],
            "detectedTimeClass": "O(1)",
            "detectedSpaceClass": "O(1)",
            "note": "Select a function problem to measure multi-N scaling.",
            "truncated": False,
        }

    try:
        compiled = compile(code, "<scale_probe>", "exec")
    except SyntaxError:
        return {
            "points": [],
            "detectedTimeClass": "O(1)",
            "detectedSpaceClass": "O(1)",
            "note": "Fix syntax errors before probing N-scaling growth.",
            "truncated": False,
        }

    for n_val in sizes:
        if (_REAL_PERF_COUNTER() - suite_t0) > 1.8:
            truncated = True
            break
        ns = {
            "__name__": "__main__",
            "__builtins__": safe_builtins,
            "List": typing.List,
            "Dict": typing.Dict,
            "Set": typing.Set,
            "Tuple": typing.Tuple,
            "Optional": typing.Optional,
            "Any": typing.Any,
            "collections": collections,
            "deque": collections.deque,
            "Counter": collections.Counter,
            "defaultdict": collections.defaultdict,
            "heapq": heapq,
            "bisect": bisect,
            "math": math,
            "itertools": itertools,
            "functools": functools,
        }
        orig_in, orig_out, orig_err = sys.stdin, sys.stdout, sys.stderr
        sys.stdin = io.StringIO("")
        sys.stdout = io.StringIO()
        sys.stderr = io.StringIO()
        try:
            exec(compiled, ns, ns)
            fn = ns.get(entry_function)
            if fn is None and "Solution" in ns:
                fn = getattr(ns["Solution"](), entry_function, None)
            if fn is None:
                break

            scaled_args = _scale_probe_args(base_args, n_val)
            op_count = [0]
            call_t0 = _REAL_PERF_COUNTER()

            def _count_trace(frame, event, arg):
                if event in ("line", "call"):
                    op_count[0] += 1
                    if op_count[0] > 40000:
                        raise ExecutionLimitError("Scale step cap hit")
                    if op_count[0] % 256 == 0 and (_REAL_PERF_COUNTER() - call_t0) > 0.6:
                        raise ExecutionLimitError("Scale wall cap hit")
                return _count_trace

            tracemalloc.start()
            sys.settrace(_count_trace)
            try:
                fn(*scaled_args)
            finally:
                sys.settrace(None)
                _cur, peak = tracemalloc.get_traced_memory()
                tracemalloc.stop()
            points.append({"n": n_val, "ops": int(op_count[0]), "peakBytes": int(peak)})
        except BaseException:
            truncated = True
            break
        finally:
            sys.stdin, sys.stdout, sys.stderr = orig_in, orig_out, orig_err

    if len(points) < 2:
        return {
            "points": points,
            "detectedTimeClass": "O(1)",
            "detectedSpaceClass": "O(1)",
            "note": "Insufficient scaling samples collected.",
            "truncated": truncated,
        }

    p_first, p_last = points[0], points[-1]
    n_ratio = p_last["n"] / max(1, p_first["n"])
    op_ratio = p_last["ops"] / max(1, p_first["ops"])
    mem_ratio = p_last["peakBytes"] / max(1, p_first["peakBytes"])

    if op_ratio <= 1.35:
        t_cls = "O(1)"
    elif op_ratio <= math.log2(max(2, n_ratio)) * 1.4 and op_ratio < n_ratio * 0.65:
        t_cls = "O(log n)"
    elif op_ratio <= n_ratio * 1.45:
        t_cls = "O(n)"
    elif op_ratio <= n_ratio * math.log2(max(2, p_last["n"])) * 0.85:
        t_cls = "O(n log n)"
    else:
        t_cls = "O(n^2)"

    if mem_ratio <= 1.45 and (p_last["peakBytes"] - p_first["peakBytes"]) < 1024:
        s_cls = "O(1)"
    elif mem_ratio <= n_ratio * 1.55:
        s_cls = "O(n)"
    else:
        s_cls = "O(n^2)"

    return {
        "points": points,
        "detectedTimeClass": t_cls,
        "detectedSpaceClass": s_cls,
        "note": f"Measured across N={points[0]['n']}..{points[-1]['n']}: ops scaled {op_ratio:.1f}x, peak heap scaled {mem_ratio:.1f}x.",
        "truncated": truncated,
    }
