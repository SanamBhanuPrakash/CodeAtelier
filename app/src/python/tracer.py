import ast
import builtins
import collections
import collections.abc
import copy
import datetime
import decimal
import fractions
import functools
import heapq
import inspect
import io
import json
import math
import os
import pprint
import queue
import random
import string
import sys
import time
import tracemalloc
import traceback
import types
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
_MAX_POW_EXP = 256
_MAX_POW_RESULT_BITS = 4096
_MAX_RANGE_COUNT = 2_000_000
_MAX_BYTES_ALLOC = 1_000_000

_REAL_PERF_COUNTER = time.perf_counter
_ORIG_POW = builtins.pow
_ORIG_RANGE = builtins.range
_ORIG_BYTES = builtins.bytes
_ORIG_GETATTR = builtins.getattr
_ORIG_SETATTR = builtins.setattr
_ORIG_DELATTR = builtins.delattr
_ORIG_DIR = builtins.dir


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
    if isinstance(val, (list, tuple, set, dict)) or hasattr(val, "__dict__") or hasattr(val, "__slots__"):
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

        # Custom object (e.g. ListNode / TreeNode, including __slots__ classes)
        d = {}
        if hasattr(val, "__dict__"):
            for k, v in vars(val).items():
                ks = str(k)
                if not ks.startswith("_"):
                    d[ks] = v
        if hasattr(val, "__slots__"):
            for cls in type(val).__mro__:
                slots = cls.__dict__.get("__slots__", ())
                if isinstance(slots, str):
                    slots = (slots,)
                elif not isinstance(slots, collections.abc.Iterable):
                    continue
                for slot in slots:
                    slot_name = str(slot)
                    if slot_name.startswith("_") or slot_name in d:
                        continue
                    try:
                        d[slot_name] = _ORIG_GETATTR(val, slot_name)
                    except AttributeError:
                        pass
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
    "builtins", "io", "_io", "os", "posix", "sys", "importlib", "traceback",
    "ctypes", "gc", "js", "pyodide", "_pyodide", "emscripten", "tracer", "error_rules",
    "subprocess", "socket", "urllib", "http", "pathlib", "shutil", "inspect",
    "types", "linecache", "codecs", "dis", "marshal", "pickle", "code", "codeop",
    "pdb", "bdb", "runpy", "pkgutil", "zipimport", "mmap", "signal", "resource",
    "faulthandler", "tracemalloc", "threading", "_thread", "multiprocessing",
    "asyncio", "concurrent", "sqlite3", "glob", "tempfile", "fcntl", "pty",
    "tty", "termios", "ssl", "ftplib", "poplib", "smtplib", "webbrowser",
    "pydoc", "venv", "ensurepip", "ast", "_ast", "sysconfig", "platform",
    "site", "warnings", "weakref", "operator",
})

_SAFE_TRACE_IMPORTS = frozenset({
    "collections", "heapq", "bisect", "math", "cmath", "itertools",
    "functools", "typing", "random", "string", "time", "sys",
    "re", "json", "copy", "dataclasses", "enum", "decimal",
    "fractions", "statistics", "datetime", "numbers", "abc",
    "array", "queue", "pprint", "__future__",
})

_BLOCKED_REFLECTION_ATTRS = frozenset({
    "__class__", "__mro__", "__bases__", "__subclasses__", "__globals__",
    "__builtins__", "__code__", "__closure__", "__dict__", "__init__",
    "__new__", "__reduce__", "__reduce_ex__", "__getattribute__",
    "__setattr__", "__delattr__", "__loader__", "__spec__", "__import__",
    "__wrapped__", "__self__", "__func__", "__qualname__", "__module__",
    "gi_frame", "gi_code", "gi_yieldfrom",
    "cr_frame", "cr_code", "cr_await",
    "ag_frame", "ag_code", "ag_await",
    "f_globals", "f_locals", "f_back", "f_builtins", "f_code",
    "tb_frame", "tb_next", "func_globals", "func_code", "func_closure",
})

_PUBLIC_MOD_DUNDER = frozenset({"__name__", "__doc__", "__package__"})

_SHARED_STDLIB_MODULES = (collections, heapq, bisect, math, itertools, functools, random, string, typing, fractions, queue, decimal, pprint)
_ORIG_MODULE_DICTS = {mod.__name__: dict(mod.__dict__) for mod in _SHARED_STDLIB_MODULES}
_MUTABLE_STDLIB_CLASSES = (
    collections.Counter,
    collections.OrderedDict,
    collections.ChainMap,
    collections.UserDict,
    collections.UserList,
    collections.UserString,
    random.Random,
    fractions.Fraction,
    queue.Queue,
    queue.LifoQueue,
    queue.PriorityQueue,
    pprint.PrettyPrinter,
    string.Template,
    string.Formatter,
)
_ORIG_CLASS_DICTS = {cls: dict(cls.__dict__) for cls in _MUTABLE_STDLIB_CLASSES}


def _validate_trace_reflection_ast(tree: ast.AST) -> None:
    blocked = _BLOCKED_REFLECTION_ATTRS - {"__init__"}
    for node in ast.walk(tree):
        if isinstance(node, ast.Attribute) and node.attr in blocked:
            raise PermissionError(f"Sandbox policy blocks direct access to '{node.attr}'")


def _restore_shared_stdlib_modules():
    for mod in _SHARED_STDLIB_MODULES:
        orig = _ORIG_MODULE_DICTS[mod.__name__]
        mod.__dict__.clear()
        mod.__dict__.update(orig)
    for cls in _MUTABLE_STDLIB_CLASSES:
        orig_cls = _ORIG_CLASS_DICTS[cls]
        for k in list(cls.__dict__.keys()):
            if k not in orig_cls:
                try:
                    _ORIG_DELATTR(cls, k)
                except Exception:
                    pass
        for k, v in orig_cls.items():
            if k in ("__dict__", "__weakref__"):
                continue
            if cls.__dict__.get(k) is not v:
                try:
                    _ORIG_SETATTR(cls, k, v)
                except Exception:
                    pass
    if hasattr(random, "_inst") and hasattr(random._inst, "__dict__"):
        for k in list(random._inst.__dict__.keys()):
            if k not in ("_randbelow", "gauss_next", "VERSION"):
                try:
                    del random._inst.__dict__[k]
                except Exception:
                    pass


class _FrozenModule(types.ModuleType):
    """Read-only ModuleType proxy blocking monkeypatching and internal module leaks across runs."""

    def __init__(self, target: types.ModuleType):
        super().__init__(target.__name__)
        object.__setattr__(self, "_sandbox_target", target)

    def __getattribute__(self, name: str):
        if name not in _PUBLIC_MOD_DUNDER and name.startswith("_"):
            raise AttributeError(f"Access to '{name}' is restricted on sandbox module")
        target = object.__getattribute__(self, "_sandbox_target")
        val = _ORIG_GETATTR(target, name)
        if isinstance(val, types.ModuleType):
            sub_root = val.__name__.split(".")[0]
            if sub_root != target.__name__.split(".")[0] and sub_root not in _ALLOWED_FROM_MODULES:
                raise AttributeError(f"Access to submodule '{name}' is restricted in sandbox")
            return _FrozenModule(val)
        return val

    def __setattr__(self, name: str, value):
        raise PermissionError(f"Sandbox modules are read-only: cannot modify '{name}'")

    def __delattr__(self, name: str):
        raise PermissionError(f"Sandbox modules are read-only: cannot delete '{name}'")

    def __dir__(self):
        target = object.__getattribute__(self, "_sandbox_target")
        return [k for k in _ORIG_DIR(target) if not k.startswith("_")]


_FROZEN_STDLIB = {mod.__name__: _FrozenModule(mod) for mod in _SHARED_STDLIB_MODULES}


def _safe_pow(base, exp, mod=None):
    if not isinstance(exp, (int, float)):
        raise TypeError("pow() exponent must be int or float in sandbox")
    if not math.isfinite(exp) or abs(exp) > _MAX_POW_EXP:
        raise ValueError(f"Exponent exceeds sandbox limit ({_MAX_POW_EXP})")
    if isinstance(base, int) and not isinstance(base, bool) and isinstance(exp, int) and exp >= 0:
        if mod is None:
            if base != 0 and abs(base) > 1 and base.bit_length() * exp > _MAX_POW_RESULT_BITS:
                raise ValueError("pow() result exceeds sandbox bit-length limit")
        else:
            if not isinstance(mod, int) or isinstance(mod, bool) or mod == 0:
                return _ORIG_POW(base, exp, mod)
            if mod.bit_length() > _MAX_POW_RESULT_BITS or base.bit_length() > _MAX_POW_RESULT_BITS:
                raise ValueError("pow() modulus/base exceeds sandbox bit-length limit")
    return _ORIG_POW(base, exp) if mod is None else _ORIG_POW(base, exp, mod)


def _safe_range(*args):
    r = _ORIG_RANGE(*args)
    if len(r) > _MAX_RANGE_COUNT:
        raise ValueError(f"range() count exceeds sandbox limit ({_MAX_RANGE_COUNT:,})")
    return r


def _safe_bytes(*args):
    if len(args) == 1 and isinstance(args[0], int) and args[0] > _MAX_BYTES_ALLOC:
        raise ValueError(f"bytes() allocation exceeds sandbox limit ({_MAX_BYTES_ALLOC:,})")
    return _ORIG_BYTES(*args)


def _safe_getattr(obj, name, *default):
    name_str = str(name)
    if name_str in _BLOCKED_REFLECTION_ATTRS or (name_str.startswith("__") and name_str.endswith("__")):
        raise AttributeError(f"Sandbox blocks reflection access to '{name_str}'")
    return _ORIG_GETATTR(obj, name_str, *default)


def _safe_setattr(obj, name, value):
    name_str = str(name)
    if inspect.ismodule(obj) or isinstance(obj, type):
        raise PermissionError("Cannot modify module or type attributes in sandbox")
    if name_str in _BLOCKED_REFLECTION_ATTRS or (name_str.startswith("__") and name_str.endswith("__")):
        raise AttributeError(f"Sandbox blocks setting restricted attribute '{name_str}'")
    return _ORIG_SETATTR(obj, name_str, value)


def _safe_delattr(obj, name):
    name_str = str(name)
    if inspect.ismodule(obj) or isinstance(obj, type):
        raise PermissionError("Cannot delete module or type attributes in sandbox")
    if name_str in _BLOCKED_REFLECTION_ATTRS or (name_str.startswith("__") and name_str.endswith("__")):
        raise AttributeError(f"Sandbox blocks deleting restricted attribute '{name_str}'")
    return _ORIG_DELATTR(obj, name_str)


def _safe_hasattr(obj, name):
    try:
        _safe_getattr(obj, name)
        return True
    except AttributeError:
        return False


def _make_sandbox_builtins(module_overrides: dict | None = None, byop_only: bool = False):
    orig_import = builtins.__import__
    safe_sys = _make_safe_sys_proxy()

    def _safe_import(name, globals=None, locals=None, fromlist=(), level=0):
        if level != 0:
            raise ImportError("Relative imports are disallowed in sandbox")
        root_mod = str(name).split(".")[0]
        if byop_only:
            if root_mod not in _ALLOWED_FROM_MODULES:
                raise ImportError(f"Sandbox policy blocks importing '{name}'")
        else:
            if root_mod == "sys":
                return safe_sys
            if module_overrides and root_mod in module_overrides:
                return module_overrides[root_mod]
            if root_mod != "__future__" and (
                root_mod.startswith("_") or root_mod in _BLOCKED_USER_IMPORTS or root_mod not in _SAFE_TRACE_IMPORTS
            ):
                raise ImportError(f"Sandbox policy blocks importing '{name}'")
        mod = orig_import(name, globals, locals, fromlist, level)
        if root_mod in _FROZEN_STDLIB and not fromlist and "." not in str(name):
            return _FROZEN_STDLIB[root_mod]
        if isinstance(mod, types.ModuleType) and root_mod != "__future__":
            return _FrozenModule(mod)
        return mod

    if byop_only:
        byop_names = (
            "abs", "all", "any", "bin", "bool", "chr", "dict", "divmod",
            "enumerate", "filter", "float", "frozenset", "hex", "int",
            "isinstance", "issubclass", "iter", "len", "list", "map",
            "max", "min", "next", "oct", "ord", "reversed", "round",
            "set", "slice", "sorted", "str", "sum", "tuple", "zip",
            "Exception", "ArithmeticError", "LookupError", "IndexError",
            "KeyError", "ValueError", "ZeroDivisionError", "TypeError",
            "StopIteration", "RuntimeError", "OverflowError", "AssertionError",
            "AttributeError", "NameError",
        )
        custom_builtins = {_k: _ORIG_GETATTR(builtins, _k) for _k in byop_names}
        custom_builtins["__import__"] = _safe_import
        custom_builtins["pow"] = _safe_pow
        custom_builtins["range"] = _safe_range
        custom_builtins["getattr"] = _safe_getattr
        return custom_builtins

    custom_builtins = dict(vars(builtins))
    for blocked in (
        "open", "breakpoint", "eval", "exec", "compile",
        "vars", "dir", "globals", "locals", "memoryview", "bytearray",
    ):
        custom_builtins.pop(blocked, None)
    custom_builtins["__import__"] = _safe_import
    custom_builtins["pow"] = _safe_pow
    custom_builtins["range"] = _safe_range
    custom_builtins["bytes"] = _safe_bytes
    custom_builtins["getattr"] = _safe_getattr
    custom_builtins["setattr"] = _safe_setattr
    custom_builtins["delattr"] = _safe_delattr
    custom_builtins["hasattr"] = _safe_hasattr
    return custom_builtins


def _make_sandbox_stdlib_bindings() -> dict[str, object]:
    return {
        "List": typing.List,
        "Dict": typing.Dict,
        "Set": typing.Set,
        "Tuple": typing.Tuple,
        "Optional": typing.Optional,
        "Any": typing.Any,
        "collections": _FROZEN_STDLIB["collections"],
        "deque": collections.deque,
        "Counter": collections.Counter,
        "defaultdict": collections.defaultdict,
        "heapq": _FROZEN_STDLIB["heapq"],
        "bisect": _FROZEN_STDLIB["bisect"],
        "math": _FROZEN_STDLIB["math"],
        "itertools": _FROZEN_STDLIB["itertools"],
        "functools": _FROZEN_STDLIB["functools"],
        "random": _FROZEN_STDLIB["random"],
    }


_HIDDEN_LOCAL_NAMES = frozenset({
    "List", "Dict", "Set", "Tuple", "Optional", "Any",
    "collections", "deque", "Counter", "defaultdict",
    "heapq", "bisect", "math", "itertools", "functools", "random", "time",
})

_DET_TIME_METHODS = frozenset({
    "time", "time_ns", "monotonic", "monotonic_ns",
    "perf_counter", "perf_counter_ns", "process_time", "process_time_ns", "sleep",
})


def _is_hidden_local(ks: str, v) -> bool:
    if (ks.startswith("__") and ks.endswith("__")) or ks.startswith("_viz_") or ks in _HIDDEN_LOCAL_NAMES:
        return True
    return inspect.ismodule(v) or inspect.isfunction(v) or inspect.isbuiltin(v) or inspect.isclass(v) or inspect.ismethod(v)


def _serialize_error_locals(raw_loc: dict) -> list:
    out = []
    for k, v in raw_loc.items():
        ks = str(k)
        if _is_hidden_local(ks, v):
            continue
        out.append([ks[:128], serialize_value(v, {}, {}, 0)])
        if len(out) >= 24:
            break
    return out


def _build_safe_globals(expr_hook, run_seed: int, run_base_ns: int, step_counter_ref: list[int], virtual_sleep_ref: list[int]):
    # Deterministic clock facade (separate from real watchdog, protected against mutation)
    class _DetTime(types.ModuleType):
        def __init__(self):
            super().__init__("time")

        def __getattribute__(self, name: str):
            if name in _DET_TIME_METHODS or name in _PUBLIC_MOD_DUNDER:
                return types.ModuleType.__getattribute__(self, name)
            if name.startswith("_"):
                raise AttributeError(f"Access to '{name}' is restricted on sandbox time facade")
            return _ORIG_GETATTR(time, name)

        def __setattr__(self, name: str, value):
            raise PermissionError("Sandbox time facade is read-only")

        def __delattr__(self, name: str):
            raise PermissionError("Sandbox time facade is read-only")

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

        def process_time(self):
            return self.monotonic()

        def process_time_ns(self):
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
        "__builtins__": _make_sandbox_builtins(module_overrides={"time": det_time}),
        "_viz_expr": expr_hook,
        **_make_sandbox_stdlib_bindings(),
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
    max_steps = min(max(1, int(max_steps)), MAX_STEPS)
    _reset_sandbox_fs()

    static_warnings = detect_static_dsa_warnings(code)

    prebound_args = None
    if entry_function and call_args_json is not None:
        prebound_args = _from_tagged_value(json.loads(call_args_json))

    user_line_count = len(code.splitlines())

    t_parse0 = _REAL_PERF_COUNTER()
    try:
        parsed_raw_user = ast.parse(code, filename="<user_code>", mode="exec")
        _validate_trace_reflection_ast(parsed_raw_user)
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
        parsed = parsed_raw_user
    except (SyntaxError, PermissionError) as se:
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
    instrumented = _ExprInstrumentor(code).visit(parsed)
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
    _time_patch_names = (
        "sleep", "time", "time_ns",
        "monotonic", "monotonic_ns",
        "perf_counter", "perf_counter_ns",
        "process_time", "process_time_ns",
    )
    orig_time_funcs = {name: _ORIG_GETATTR(time, name) for name in _time_patch_names}

    # Patch time module functions globally during execution so `import time; time.*()` also obeys virtual clock
    for name in _time_patch_names:
        _ORIG_SETATTR(time, name, _ORIG_GETATTR(exec_globals["time"], name))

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
            fid = f"f_{idx}_{f.f_code.co_name[:64]}_{id(f)}"[:128]
            raw_loc = dict(f.f_locals)  # PEP 667 FrameLocalsProxy coercion
            if idx == len(chain) - 1:
                last_locals_dict = raw_loc
            locals_entries = []
            for k, v in raw_loc.items():
                if len(locals_entries) >= 64:
                    break
                ks = str(k)
                if _is_hidden_local(ks, v):
                    continue
                ser = serialize_value(v, current_heap, {}, depth=0)
                locals_entries.append([ks[:128], ser])
                if isinstance(ser, dict) and ser.get("__pyType") == "ref" and "id" in ser:
                    ref_counter[ser["id"]] += 1
                elif idx == len(chain) - 1 and len(top_scalar_ids) < 24:
                    top_scalar_ids.append([ks[:64], f"0x{id(v):x}"[-10:]])

            current_frames[fid] = {
                "frameId": fid,
                "name": ("<module>" if f.f_code.co_name == "<module>" else f.f_code.co_name)[:128],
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
        stdout_delta = stdout_step.getvalue()[:16384]
        stdout_step.seek(0)
        stdout_step.truncate(0)

        clean_line = int(chain[-1].f_lineno)
        step_obj = {
            "step": step_idx,
            "cleanLine": clean_line,
            "event": event_kind,
            "frameDelta": frame_delta[:64],
            "heapDelta": heap_delta[:128],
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

        if step_idx % KEYFRAME_INTERVAL == 0 and len(keyframes) < 500:
            keyframes.append({
                "step": step_idx,
                "stdoutSoFar": stdout_full.getvalue()[:65536],
                "frames": [current_frames[fid] for fid in ordered_fids],
                "heap": [[k, v] for k, v in list(current_heap.items())[:500]],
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
        if entry_function and prebound_args is not None:
            target_fn = exec_globals.get(entry_function)
            if not callable(target_fn) and "Solution" in exec_globals and callable(exec_globals["Solution"]):
                sol_obj = exec_globals["Solution"]()
                target_fn = _ORIG_GETATTR(sol_obj, entry_function)
            if callable(target_fn):
                exec_globals["_viz_result"] = target_fn(*prebound_args)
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
            _serialize_error_locals(last_locals_dict),
        )
    except BaseException as exc:
        last_exc = exc
        last_tb = exc.__traceback__
        loc_ser = _serialize_error_locals(last_locals_dict)
        autopsy = translate_error(exc, code, last_tb, loc_ser, last_locals_dict, exec_globals)
    finally:
        sys.settrace(None)
        tracemalloc.stop()
        sys.stdin, sys.stdout, sys.stderr = orig_stdin, orig_stdout, orig_stderr
        for name, orig_fn in orig_time_funcs.items():
            _ORIG_SETATTR(time, name, orig_fn)
        _restore_shared_stdlib_modules()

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
        fa, fb = float(a), float(b)
        if math.isnan(fa) and math.isnan(fb):
            return True
        if math.isinf(fa) or math.isinf(fb):
            return fa == fb
        return abs(fa - fb) <= 1e-6
    if type(a) is not type(b):
        return False
    if isinstance(a, float):
        if math.isnan(a) and math.isnan(b):
            return True
        return a == b
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(_strict_py_equal(x, y, oracle_mode) for x, y in zip(a, b))
    if isinstance(a, dict):
        return len(a) == len(b) and all(k in b and _strict_py_equal(v, b[k], oracle_mode) for k, v in a.items())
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
            **_make_sandbox_stdlib_bindings(),
        }
        try:
            test_steps = [0]
            test_t0 = _REAL_PERF_COUNTER()
            tracemalloc.start()

            def _guard_trace(frame, event, arg):
                test_steps[0] += 1
                if test_steps[0] > 150000:
                    raise ExecutionLimitError("Test step limit reached (possible infinite loop).")
                if test_steps[0] % 16 == 0:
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
                parsed_test_ast = ast.parse(code, "<user_code>", "exec")
                _validate_trace_reflection_ast(parsed_test_ast)
                compiled_test = compile(parsed_test_ast, "<user_code>", "exec")
                sys.settrace(_guard_trace)
                exec(compiled_test, ns, ns)
                fn = ns.get(entry_function)
                if fn is None and "Solution" in ns:
                    sol = ns["Solution"]()
                    fn = _ORIG_GETATTR(sol, entry_function, None)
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
                _restore_shared_stdlib_modules()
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
    ast.Assign, ast.AugAssign, ast.AnnAssign, ast.Delete, ast.Nonlocal,
    ast.If, ast.For, ast.While, ast.Break, ast.Continue, ast.Pass, ast.Expr,
    ast.BinOp, ast.UnaryOp, ast.BoolOp, ast.Compare, ast.IfExp, ast.Call,
    ast.keyword, ast.Subscript, ast.Slice, ast.Attribute, ast.Name, ast.Constant,
    ast.List, ast.Tuple, ast.Set, ast.Dict,
    ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp, ast.comprehension,
    ast.Lambda, ast.Import, ast.ImportFrom, ast.alias,
    ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow,
    ast.BitAnd, ast.BitOr, ast.BitXor, ast.LShift, ast.RShift,
    ast.UAdd, ast.USub, ast.Not, ast.Invert, ast.And, ast.Or,
    ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.Is, ast.IsNot, ast.In, ast.NotIn,
    ast.Load, ast.Store, ast.Del,
)
_ALLOWED_FROM_MODULES = {
    "collections", "heapq", "bisect", "math", "itertools",
    "functools", "typing", "random", "string",
}
_BANNED_NAMES = {
    "eval", "exec", "compile", "open", "input", "getattr", "setattr", "delattr",
    "globals", "locals", "vars", "dir", "type", "object", "memoryview", "bytearray",
    "format", "format_map",
    "print", "js", "pyodide", "ctypes", "gc", "sys", "os", "__import__",
    "gi_frame", "gi_code", "cr_frame", "cr_code", "ag_frame", "ag_code",
    "f_globals", "f_locals", "f_back", "f_builtins", "f_code", "tb_frame", "tb_next",
}
_MAX_BYOP_AST_DEPTH = 48


def _is_safe_delete_target(target: ast.AST) -> bool:
    if isinstance(target, (ast.Name, ast.Subscript)):
        return True
    if isinstance(target, (ast.Tuple, ast.List)):
        return all(_is_safe_delete_target(elt) for elt in target.elts)
    return False


def _validate_pow_lshift_rhs(rhs: ast.AST) -> tuple[bool, str]:
    if not isinstance(rhs, ast.Constant) or isinstance(rhs.value, bool) or not isinstance(rhs.value, (int, float)):
        return False, "Non-constant exponent/shift rejected in BYOP AST"
    if not math.isfinite(rhs.value) or abs(rhs.value) > 64:
        return False, "Exponent/shift exceeds 64"
    return True, "ok"


def validate_safe_byop_ast(code: str) -> tuple[bool, str]:
    if len(code.splitlines()) > 45:
        return False, "Exceeds 45-line limit"
    try:
        tree = ast.parse(code)
    except (SyntaxError, RecursionError, MemoryError, ValueError) as e:
        return False, f"SyntaxError: {e}"

    node_count = 0
    fn_defs = 0
    stack: list[tuple[ast.AST, int]] = [(tree, 0)]
    while stack:
        node, depth = stack.pop()
        if depth > _MAX_BYOP_AST_DEPTH:
            return False, f"AST nesting depth exceeds {_MAX_BYOP_AST_DEPTH}"
        node_count += 1
        if node_count > 400:
            return False, "AST node count exceeds 400"
        if isinstance(node, ast.Starred):
            return False, "Starred unpacking (*) is disallowed in BYOP AST"
        if not isinstance(node, _ALLOWED_AST_NODES):
            return False, f"Disallowed AST node: {type(node).__name__}"

        if isinstance(node, ast.FunctionDef):
            fn_defs += 1
            if fn_defs > 2:
                return False, "Max 2 FunctionDef allowed"
            if node.decorator_list:
                return False, "Decorators are disallowed in BYOP AST"
            if node.name in _BANNED_NAMES or node.name.startswith("_"):
                return False, f"Disallowed function name: {node.name}"
        elif isinstance(node, ast.Import):
            for alias in node.names:
                parts = alias.name.split(".")
                if parts[0] not in _ALLOWED_FROM_MODULES or any(p in _BANNED_NAMES or p.startswith("_") for p in parts):
                    return False, f"Disallowed import module: {alias.name}"
                if alias.asname and (alias.asname in _BANNED_NAMES or (alias.asname != "_" and alias.asname.startswith("_"))):
                    return False, f"Disallowed import alias: {alias.asname}"
        elif isinstance(node, ast.ImportFrom):
            if node.level != 0:
                return False, "Relative imports are disallowed"
            if not node.module:
                return False, "Missing import module"
            mod_parts = node.module.split(".")
            if mod_parts[0] not in _ALLOWED_FROM_MODULES or any(p in _BANNED_NAMES or p.startswith("_") for p in mod_parts):
                return False, f"Disallowed import module: {node.module}"
            for alias in node.names:
                if alias.name == "*":
                    return False, "Wildcard import (*) is disallowed"
                if alias.name in _BANNED_NAMES or alias.name.startswith("_"):
                    return False, f"Disallowed import symbol: {alias.name}"
                if alias.asname and (alias.asname in _BANNED_NAMES or (alias.asname != "_" and alias.asname.startswith("_"))):
                    return False, f"Disallowed import alias: {alias.asname}"
        elif isinstance(node, ast.Name):
            if node.id in _BANNED_NAMES or (node.id != "_" and node.id.startswith("_")):
                return False, f"Disallowed identifier: {node.id}"
        elif isinstance(node, ast.arg):
            if node.arg in _BANNED_NAMES or (node.arg != "_" and node.arg.startswith("_")):
                return False, f"Disallowed parameter: {node.arg}"
        elif isinstance(node, ast.Attribute):
            if node.attr in _BANNED_NAMES or node.attr.startswith("_"):
                return False, f"Disallowed attribute: {node.attr}"
        elif isinstance(node, ast.keyword):
            if node.arg is None:
                return False, "Keyword unpacking (**) rejected in BYOP AST"
            if node.arg in _BANNED_NAMES or node.arg.startswith("_"):
                return False, f"Disallowed keyword argument: {node.arg}"
        elif isinstance(node, ast.Delete):
            if not all(_is_safe_delete_target(t) for t in node.targets):
                return False, "Disallowed delete target in BYOP AST"
        elif isinstance(node, ast.Constant):
            if isinstance(node.value, int) and not isinstance(node.value, bool) and node.value.bit_length() > 256:
                return False, "Integer literal exceeds 256-bit limit"
            if isinstance(node.value, (str, bytes)) and len(node.value) > 10_000:
                return False, "String/bytes literal exceeds length limit"
        elif isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Pow, ast.LShift)):
            ok_rhs, reason_rhs = _validate_pow_lshift_rhs(node.right)
            if not ok_rhs:
                return False, reason_rhs
            if isinstance(node.left, ast.Constant) and isinstance(node.left.value, int) and not isinstance(node.left.value, bool):
                if node.left.value != 0 and abs(node.left.value) > 1 and node.left.value.bit_length() * abs(int(node.right.value)) > _MAX_POW_RESULT_BITS:
                    return False, "Constant power exceeds bit-length limit"
        elif isinstance(node, ast.AugAssign) and isinstance(node.op, (ast.Pow, ast.LShift)):
            ok_rhs, reason_rhs = _validate_pow_lshift_rhs(node.value)
            if not ok_rhs:
                return False, reason_rhs
        elif isinstance(node, ast.BinOp) and isinstance(node.op, ast.Mult):
            for seq_side, cnt_side in ((node.left, node.right), (node.right, node.left)):
                is_seq_lit = isinstance(seq_side, (ast.List, ast.Tuple)) or (
                    isinstance(seq_side, ast.Constant) and isinstance(seq_side.value, (str, bytes))
                )
                if is_seq_lit and isinstance(cnt_side, ast.Constant) and isinstance(cnt_side.value, int) and cnt_side.value > 100_000:
                    return False, "Sequence repetition exceeds 100,000 limit"

        for child in ast.iter_child_nodes(node):
            stack.append((child, depth + 1))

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
    safe_builtins = _make_sandbox_builtins(byop_only=True)

    def _run_one(fn_code: str):
        ok, reason = validate_safe_byop_ast(fn_code)
        if not ok:
            raise ValueError(f"Unsafe code rejected: {reason}")
        random.seed(42)
        ns = {
            "__builtins__": safe_builtins,
            **_make_sandbox_stdlib_bindings(),
            "string": _FROZEN_STDLIB["string"],
            "typing": _FROZEN_STDLIB["typing"],
        }
        p_steps = [0]
        p_t0 = _REAL_PERF_COUNTER()

        def _probe_trace(frame, event, arg):
            p_steps[0] += 1
            if p_steps[0] > 80000:
                raise ExecutionLimitError("Probe step limit exceeded.")
            if p_steps[0] % 16 == 0:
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
                fn = _ORIG_GETATTR(ns["Solution"](), entry_function, None)
            if fn is None:
                raise NameError(f"Missing `{entry_function}`")
            return fn(*copy.deepcopy(probe_args))
        finally:
            sys.settrace(None)
            tracemalloc.stop()
            sys.stdin, sys.stdout, sys.stderr = orig_in, orig_out, orig_err
            _restore_shared_stdlib_modules()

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
        parsed_scale_ast = ast.parse(code, "<scale_probe>", "exec")
        _validate_trace_reflection_ast(parsed_scale_ast)
        compiled = compile(parsed_scale_ast, "<scale_probe>", "exec")
    except (SyntaxError, PermissionError):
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
        random.seed(42)
        ns = {
            "__name__": "__main__",
            "__builtins__": safe_builtins,
            **_make_sandbox_stdlib_bindings(),
        }
        orig_in, orig_out, orig_err = sys.stdin, sys.stdout, sys.stderr
        sys.stdin = io.StringIO("")
        sys.stdout = io.StringIO()
        sys.stderr = io.StringIO()
        try:
            exec(compiled, ns, ns)
            fn = ns.get(entry_function)
            if fn is None and "Solution" in ns:
                fn = _ORIG_GETATTR(ns["Solution"](), entry_function, None)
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
                    if op_count[0] % 64 == 0 and (_REAL_PERF_COUNTER() - call_t0) > 0.6:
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
            _restore_shared_stdlib_modules()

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
