export type FoundationCategory = "core_model" | "memory_data" | "control_oop" | "internals";

export type FoundationDepth = "beginner" | "standard" | "deep";

export interface FoundationCategoryMeta {
  id: FoundationCategory | "all";
  label: string;
  shortLabel: string;
  description: string;
}

export interface FoundationPredictCheck {
  prompt: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
}

export interface FoundationTrapVsFix {
  title: string;
  buggyCode: string;
  whyWrong: string;
  fixCode: string;
  fixExplain: string;
}

export interface FoundationModule {
  id: string;
  order: number;
  title: string;
  category: FoundationCategory;
  estimatedMinutes: number;
  prerequisites: string[];
  summary: string;
  keyTakeaway: string;
  misconceptionTags: string[];
  depths: Record<FoundationDepth, string>;
  codeSnippet: string;
  predict: FoundationPredictCheck;
  trap: FoundationTrapVsFix;
  bridgeProblemId: string;
  bridgeProblemTitle: string;
}

export interface MisconceptionDiagnosticItem {
  id: string;
  concept: string;
  code: string;
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
  remediationModuleId: string;
}

export const FOUNDATION_CATEGORIES: readonly FoundationCategoryMeta[] = [
  {
    id: "all",
    label: "All 20",
    shortLabel: "All",
    description: "Complete Pillar I progression from notional machine to CPython bytecode.",
  },
  {
    id: "core_model",
    label: "Core Model",
    shortLabel: "Core",
    description: "Execution pipeline, name binding, types, precedence, and LEGB scoping.",
  },
  {
    id: "memory_data",
    label: "Memory & Data",
    shortLabel: "Memory",
    description: "Mutability, reference graphs, pointers, GC lifetimes, and UTF-8 bytes.",
  },
  {
    id: "control_oop",
    label: "Control & OOP",
    shortLabel: "Control",
    description: "Branches, iteration protocols, call stacks, OOP slots, and closures.",
  },
  {
    id: "internals",
    label: "Internals",
    shortLabel: "Internals",
    description: "Exceptions, debugging, I/O streams, complexity measurement, and bytecode.",
  },
] as const;

export const FOUNDATION_DEPTH_META: readonly {
  id: FoundationDepth;
  label: string;
  hint: string;
}[] = [
  { id: "beginner", label: "Beginner", hint: "Intuition & analogy" },
  { id: "standard", label: "Standard", hint: "Precise mental model" },
  { id: "deep", label: "Deep", hint: "CPython & systems mechanics" },
] as const;

export const FOUNDATION_MODULES: FoundationModule[] = [
  {
    id: "notional-machine",
    order: 1,
    title: "Computer Execution & Notional Machine",
    category: "core_model",
    estimatedMinutes: 12,
    prerequisites: [],
    summary:
      "Trace every program through Lex -> AST -> Bytecode -> Frame Stack -> Heap -> Stdout so execution stops feeling like magic.",
    keyTakeaway:
      "Assignment evaluates the right-hand side into a value once; variables do not behave like live spreadsheet formulas.",
    misconceptionTags: ["spreadsheet-assignment", "execution-order"],
    depths: {
      beginner:
        "Think of Python as a careful chef reading a recipe one line at a time. When you write `y = x + 5`, Python looks at what `x` holds right now (`10`), computes `15`, and sticks the label `y` onto `15`. Changing `x` later never reaches back to rewrite `y`.",
      standard:
        "Every script passes through a deterministic pipeline: source characters are tokenized (lexed), parsed into an Abstract Syntax Tree (AST), compiled to bytecode instructions, and stepped by the virtual machine. The frame stack tracks active names, while the heap stores actual objects. Statements execute sequentially top-to-bottom unless control flow redirects the instruction pointer.",
      deep:
        "In CPython, `compile()` emits a `code` object executed inside `_PyEval_EvalFrameDefault`, a bytecode dispatch loop pushing and popping object pointers on the evaluation value stack. Assignments emit `STORE_FAST` or `STORE_NAME` pointing at heap `PyObject*` addresses—never symbolic AST links—which is why `x = 20` simply replaces the slot pointer while `y` retains its pointer to `15`.",
    },
    codeSnippet: `x = 10
y = x + 5
x = 20
print(x, y)`,
    predict: {
      prompt: "What does `print(x, y)` output after `x` is updated on line 3?",
      options: ["20 25", "20 15", "10 15"],
      correctIndex: 1,
      explanation:
        "Line 2 evaluates `x + 5` immediately to `15` and binds `y` to that integer object. Rebinding `x` to `20` on line 3 never re-evaluates line 2.",
    },
    trap: {
      title: "Expecting assignment to act like a spreadsheet formula",
      buggyCode: `price = 100
total = price * 1.1
price = 200
# Expecting total to become 220.0 automatically
print(round(total, 1))`,
      whyWrong:
        "Programmers coming from spreadsheets assume `total` tracks `price` dynamically. In imperative execution, `total` holds the result `110.0` computed at line 2.",
      fixCode: `def calc_total(price: float) -> float:
    return round(price * 1.1, 1)

print(calc_total(100), calc_total(200))`,
      fixExplain:
        "Encapsulate derived formulas inside a function so every new input triggers a fresh frame evaluation.",
    },
    bridgeProblemId: "input-replay-concept-demo",
    bridgeProblemTitle: "Interactive Input & Replay Lab",
  },
  {
    id: "variables-name-binding",
    order: 2,
    title: "Variables & Name Binding",
    category: "core_model",
    estimatedMinutes: 15,
    prerequisites: ["notional-machine"],
    summary:
      "Separate stack-frame name labels from heap object identity (`id()`), catching `b = a` aliasing vs rebinding immediately.",
    keyTakeaway:
      "Names in Python are sticky notes attached to heap objects, not boxes containing values.",
    misconceptionTags: ["box-metaphor", "aliasing-vs-rebinding"],
    depths: {
      beginner:
        "Imagine objects as parcels sitting in a warehouse (the heap), and variable names like `a` and `b` as luggage tags clipped onto them. Writing `b = a` clips a second tag onto the exact same parcel. Mutating the parcel changes what both tags see, whereas writing `a = [99]` moves only tag `a` to a brand-new parcel.",
      standard:
        "Python variables store references to heap objects—never embedded raw structs inside the local frame. Two names alias the same object whenever `a is b` (`id(a) == id(b)`). Method calls like `a.append(3)` mutate the underlying object in place, visible through every alias. Reassignment `a = [99]` only repoints name `a`.",
      deep:
        "Local bindings live in `f_localsplus` slots pointing to `PyObject*` headers containing `ob_refcnt` and `ob_type`. The assignment `b = a` executes `Py_INCREF` on the target object without duplicating its backing buffer. Only copying constructors (`list(a)`, `a.copy()`) allocate a distinct `PyListObject` container with a fresh identity.",
    },
    codeSnippet: `a = [1, 2]
b = a
a.append(3)
a = [99]
print(b)`,
    predict: {
      prompt: "What does `print(b)` display after line 4 rebinds `a`?",
      options: ["[99]", "[1, 2]", "[1, 2, 3]"],
      correctIndex: 2,
      explanation:
        "`b = a` aliases both names to the same list. `a.append(3)` mutates that shared list in place. `a = [99]` only rebinds `a` to a new list, leaving `b` attached to `[1, 2, 3]`.",
    },
    trap: {
      title: "Assuming `b = a` creates an independent snapshot",
      buggyCode: `seen = [10, 20]
backup = seen
seen.append(30)
print(backup)  # [10, 20, 30] — unexpected mutation!`,
      whyWrong:
        "Using plain assignment `backup = seen` does not copy elements; both names share one heap list, so every later append alters `backup` too.",
      fixCode: `seen = [10, 20]
backup = seen.copy()
seen.append(30)
print(backup, seen)  # [10, 20] [10, 20, 30]`,
      fixExplain:
        "Call `.copy()` or `list(seen)` when you need a separate outer container before mutating.",
    },
    bridgeProblemId: "two-sum-index-lookup",
    bridgeProblemTitle: "Target Pair Index Lookup",
  },
  {
    id: "types-truthiness",
    order: 3,
    title: "Types & Truthiness",
    category: "core_model",
    estimatedMinutes: 15,
    prerequisites: ["variables-name-binding"],
    summary:
      "Master `None`, `bool`, arbitrary-precision `int`, IEEE 754 `float` (`-0.0`, `NaN`), `str`, `bytes`, and container truthiness rules.",
    keyTakeaway:
      "In Python, truthiness checks emptiness or zero—not whether a string looks like a word meaning false.",
    misconceptionTags: ["string-truthiness", "ieee754-float"],
    depths: {
      beginner:
        "Values carry their own type tag, and Python lets any value answer yes or no inside an `if`. Empty things (`0`, `\"\"`, `[]`, `None`, `False`) count as falsey. Almost everything else—even the string `\"0\"` or a list `[0]` containing one zero—counts as truthy because it is not empty.",
      standard:
        "`bool` is a subclass of `int` (`True == 1`, `False == 0`). Integers grow to arbitrary precision automatically, whereas `float` follows IEEE 754 64-bit binary floating point where `0.1 + 0.2 != 0.3` and `float('nan') != float('nan')`. Truthiness evaluates `__bool__()` first, then `__len__() != 0`, defaulting to `True`.",
      deep:
        "Under CPython, `None`, `True`, and `False` are process-wide immortal singletons (`is None` is a single pointer comparison avoiding `__eq__` dispatch). Small `int` objects use base-$2³⁰$ digit arrays (`ob_digit`), whereas `float` wraps a C `double` where `-0.0 == 0.0` evaluates `True` and `math.isnan(x)` is mandatory because IEEE 754 orders `NaN` unordered against itself.",
    },
    codeSnippet: `values = [0, "", "0", [], [0], False]
truthy_count = sum(1 for v in values if v)
print(truthy_count)`,
    predict: {
      prompt: "How many items in `values` evaluate as truthy?",
      options: ["0", "2", "3"],
      correctIndex: 1,
      explanation:
        "Only `\"0\"` (non-empty `str`, length 1) and `[0]` (non-empty `list`, length 1) are truthy. `0`, `\"\"`, `[]`, and `False` are all falsy.",
    },
    trap: {
      title: "Testing `if val:` when `0` is a valid numeric answer",
      buggyCode: `idx = 0  # Valid found index!
if not idx:
    print("not found")`,
      whyWrong:
        "Integer `0` is falsy in Python, so `if not idx:` silently misclassifies a legitimate match at index `0` as missing.",
      fixCode: `idx: int | None = 0
if idx is None:
    print("not found")
else:
    print("found at", idx)`,
      fixExplain:
        "Always check sentinel absence explicitly with `is None` whenever `0`, `\"\"`, or `[]` are valid outcomes.",
    },
    bridgeProblemId: "contains-duplicate-check",
    bridgeProblemTitle: "Detect Duplicate Values",
  },
  {
    id: "operators-precedence",
    order: 4,
    title: "Operators & Precedence",
    category: "core_model",
    estimatedMinutes: 14,
    prerequisites: ["types-truthiness"],
    summary:
      "Read arithmetic (`/`, `//`, `%`, `**`), short-circuiting `and`/`or`, comparison chaining, and bitwise ops without precedence bugs.",
    keyTakeaway:
      "Logical `and` and `or` return one of their actual operands—not necessarily a `bool`—and bind looser than `==`.",
    misconceptionTags: ["or-equality-bug", "floor-div-negative"],
    depths: {
      beginner:
        "English lets you say 'if role is admin or owner', so beginners write `role == \"admin\" or \"owner\"`. Python splits that into two separate questions around `or`: first `role == \"admin\"`, then just `\"owner\"`. Because `\"owner\"` is non-empty text, Python treats it as always true!",
      standard:
        "Precedence binds arithmetic (`**`, then `* / // %`, then `+ -`) tighter than bitwise shifts and masks, tighter than chained comparisons (`0 <= i < n`), tighter than `not`, `and`, `or`. Crucially, `a or b` returns `a` if truthy else `b` without casting to `bool`, and short-circuits evaluation if `a` decides the outcome.",
      deep:
        "Comparison chaining like `a < b < c` compiles to a single evaluation of `b` duplicated on the operand stack with a `JUMP_IF_FALSE_OR_POP` branch—matching math semantics while avoiding redundant calls. Note that integer floor division `//` rounds toward −∞ (`-7 // 2 == -4`), whereas C/Java/Go truncate toward zero (`-3`).",
    },
    codeSnippet: `role = "guest"
allowed = (role == "admin" or "owner")
print(bool(allowed), allowed)`,
    predict: {
      prompt: "What does `print(bool(allowed), allowed)` output?",
      options: ["False False", "True owner", "False guest"],
      correctIndex: 1,
      explanation:
        "`==` binds tighter than `or`, so `(role == \"admin\")` is `False`, and `False or \"owner\"` short-circuits to returning the operand `\"owner\"` (truthy).",
    },
    trap: {
      title: "The classic `x == 1 or 2` always-truthy bug",
      buggyCode: `code = 500
if code == 200 or 201:
    print("OK")  # Always runs!`,
      whyWrong:
        "Python parses `code == 200 or 201` as `(code == 200) or 201`. Non-zero integer `201` is always truthy, so the error path becomes unreachable.",
      fixCode: `code = 500
if code in (200, 201):
    print("OK")`,
      fixExplain:
        "Use membership testing `in (200, 201)` (or repeat the equality check) so each allowed value is compared cleanly against `code`.",
    },
    bridgeProblemId: "single-unique-xor",
    bridgeProblemTitle: "Odd Parity Beacon (XOR)",
  },
  {
    id: "conditionals-control-flow",
    order: 5,
    title: "Conditionals & Control-Flow AST",
    category: "control_oop",
    estimatedMinutes: 14,
    prerequisites: ["operators-precedence"],
    summary:
      "Structure `if`/`elif`/`else` decision trees and early guard clauses so branches never shadow or mask tighter rules.",
    keyTakeaway:
      "In an `if`/`elif`/`else` ladder, condition order defines behavior: the first matching branch wins and skips all below it.",
    misconceptionTags: ["shadowed-elif", "deep-nesting"],
    depths: {
      beginner:
        "Imagine sorting packages down a chute with side gates. The first gate whose label matches grabs the package and sends it away; later gates never even see it. Put the strictest, most specific rule near the top so broad rules do not swallow everything early.",
      standard:
        "A Python `if`/`elif`/`else` chain forms mutually exclusive branches evaluated top-to-bottom. Once a guard succeeds, all downstream `elif` and `else` suites are bypassed. Prefer flat guard clauses (`if invalid: return ...`) over deeply nested pyramids to keep branch invariants easy to verify.",
      deep:
        "The AST represents `elif` as an `If` node nested inside the parent node's `orelse` list. Bytecode lowers each test into `POP_JUMP_IF_FALSE` jumping past the suite, ending each taken branch with an unconditional `JUMP_FORWARD` past the tail—guaranteeing at most one taken arm per pass.",
    },
    codeSnippet: `score = 88
if score >= 70:
    grade = "C"
elif score >= 85:
    grade = "A"
else:
    grade = "F"
print(grade)`,
    predict: {
      prompt: "What letter grade does this snippet print for `score = 88`?",
      options: ["A", "C", "F"],
      correctIndex: 1,
      explanation:
        "Because `88 >= 70` is checked first and evaluates to `True`, Python assigns `\"C\"` and skips the `elif score >= 85:` branch completely.",
    },
    trap: {
      title: "Broad condition shadowing a stricter `elif` threshold",
      buggyCode: `def classify(n: int) -> str:
    if n % 3 == 0:
        return "Fizz"
    if n % 15 == 0:
        return "FizzBuzz"  # Dead code!
    return str(n)`,
      whyWrong:
        "Every multiple of `15` is also divisible by `3`, so the first guard returns `\"Fizz\"` before execution ever reaches `n % 15 == 0`.",
      fixCode: `def classify(n: int) -> str:
    if n % 15 == 0:
        return "FizzBuzz"
    if n % 3 == 0:
        return "Fizz"
    return str(n)`,
      fixExplain:
        "Order mutually overlapping guards from most specific (`% 15`) to most general (`% 3`).",
    },
    bridgeProblemId: "best-time-stock-window",
    bridgeProblemTitle: "Max Single-Trade Stock Profit",
  },
  {
    id: "loops-iteration-protocols",
    order: 6,
    title: "Loops & Iteration Protocols",
    category: "control_oop",
    estimatedMinutes: 16,
    prerequisites: ["conditionals-control-flow"],
    summary:
      "Master `for`/`range`/`enumerate`/`zip`, `while` invariants, `break`/`continue`/`else`, and safe iteration without mutating sources.",
    keyTakeaway:
      "A loop's `else:` block means 'no `break` happened'—think of it as 'no match found', not 'if the loop never ran'.",
    misconceptionTags: ["for-else-meaning", "mutating-while-iterating"],
    depths: {
      beginner:
        "Python's `for item in items:` asks the list for one element at a time using a hidden bookmark. If you attach an `else:` block to a `for` loop, Python only enters `else:` when the search finishes cleanly without hitting `break`.",
      standard:
        "Every `for` loop drives the iterator protocol: call `iter(obj)` once to obtain an iterator, then repeatedly call `next(it)` until `StopIteration` terminates iteration. Pair `enumerate(xs)` for `(index, value)` and `zip(a, b)` for lockstep traversal. For `while` loops, state a clear loop invariant and ensure every path shrinks the variant toward termination.",
      deep:
        "Bytecode executes `GET_ITER` once, followed by `FOR_ITER` checking exhaustion on each cycle. Removing elements from a `list` while iterating shifts trailing items left into already-visited indices while the C `listiterobject` blindly increments `it_index`, skipping neighbors silently. Build a filtered copy or iterate backward when pruning in place.",
    },
    codeSnippet: `nums = [2, 4, 6]
for n in nums:
    if n == 5:
        print("found")
        break
else:
    print("exhausted")`,
    predict: {
      prompt: "What does this `for ... else` construct print?",
      options: ["Nothing", "found", "exhausted"],
      correctIndex: 2,
      explanation:
        "No element equals `5`, so `break` never executes. When the iterator completes normally, Python enters the loop's `else` clause and prints `exhausted`.",
    },
    trap: {
      title: "Removing items from a list while looping forward over it",
      buggyCode: `nums = [1, 2, 2, 3, 4]
for x in nums:
    if x == 2:
        nums.remove(x)
print(nums)  # [1, 2, 3, 4] — skipped second 2!`,
      whyWrong:
        "Deleting index `1` shifts the second `2` into index `1`, while the list iterator advances straight to index `2` (`3`), skipping it.",
      fixCode: `nums = [1, 2, 2, 3, 4]
nums = [x for x in nums if x != 2]
print(nums)  # [1, 3, 4]`,
      fixExplain:
        "Use a list comprehension to build a clean result in $O(N)$ time without shifting elements under an active iterator.",
    },
    bridgeProblemId: "sum-range-loop-basics",
    bridgeProblemTitle: "Prefix Sum Query Range",
  },
  {
    id: "functions-call-stack",
    order: 7,
    title: "Functions & Call Stack Mechanics",
    category: "control_oop",
    estimatedMinutes: 16,
    prerequisites: ["loops-iteration-protocols"],
    summary:
      "Distinguish parameters vs arguments, frame push/pop lifetimes, `return` vs `print`, `*args`/`**kwargs`, and mutable default traps.",
    keyTakeaway:
      "Default parameter expressions are evaluated once when `def` executes—never freshly on every function call.",
    misconceptionTags: ["mutable-default-arg", "print-vs-return"],
    depths: {
      beginner:
        "Every time you call a function, Python writes a temporary scratchpad (a stack frame) and tears it up when `return` runs. The surprise is default values like `bucket=[]`: Python builds that single empty list on the day the function is defined, so future calls without `bucket` keep sharing it!",
      standard:
        "Call invocations push a new frame holding local parameters and return-address offset onto the call stack; returning pops it and hands a single object reference back to the caller. Functions lacking an explicit `return` yield `None`. Always remember `print()` writes text to stdout for humans while `return` delivers a value to the caller expression.",
      deep:
        "CPython evaluates default argument expressions during `MAKE_FUNCTION` and caches the resulting tuple directly on `func.__defaults__`. Each omitted call copies the same `PyListObject*` pointer into the fresh frame's local slot. Using `None` as a sentinel guarantees per-call allocation inside the function body.",
    },
    codeSnippet: `def add_tag(tag, bucket=[]):
    bucket.append(tag)
    return bucket

first = add_tag("a")
second = add_tag("b")
print(first, second, first is second)`,
    predict: {
      prompt: "What does `print(first, second, first is second)` output?",
      options: [
        "['a'] ['b'] False",
        "['a', 'b'] ['a', 'b'] True",
        "['a'] ['a', 'b'] False",
      ],
      correctIndex: 1,
      explanation:
        "Both calls omit `bucket`, so both append into the exact same list stored in `add_tag.__defaults__`.",
    },
    trap: {
      title: "Mutable list default leaking state across calls",
      buggyCode: `def collect(item, out=[]):
    out.append(item)
    return out

assert collect(1) == [1]
assert collect(2) == [2]  # AssertionError: [1, 2]`,
      whyWrong:
        "`out=[]` allocates one list at module load time, so unrelated calls accumulate old items forever.",
      fixCode: `def collect(item: int, out: list[int] | None = None) -> list[int]:
    if out is None:
        out = []
    out.append(item)
    return out`,
      fixExplain:
        "Default to immutable `None` and allocate a fresh list inside the call frame whenever the caller omits it.",
    },
    bridgeProblemId: "tree-max-depth-dfs",
    bridgeProblemTitle: "Binary Tree Max Depth",
  },
  {
    id: "scope-legb",
    order: 8,
    title: "Scope & LEGB Resolution",
    category: "core_model",
    estimatedMinutes: 15,
    prerequisites: ["functions-call-stack"],
    summary:
      "Predict every variable lookup and rebinding cleanly across Local, Enclosing (`nonlocal`), Global, and Built-in scopes.",
    keyTakeaway:
      "Any assignment inside a function marks that name local for the entire function body unless declared `global` or `nonlocal`.",
    misconceptionTags: ["unbound-local-error", "legb-order"],
    depths: {
      beginner:
        "When Python reads a name, it searches four concentric rings from inside out: Local (this function), Enclosing (an outer function wrapping it), Global (the file), and Built-in (`len`, `max`). Writing `x = ...` inside a function tells Python to create a brand-new local `x` unless you say `nonlocal x` or `global x`.",
      standard:
        "Python resolves scope statically at compile time, not dynamically at runtime. If a name is bound anywhere in a function body, the compiler classifies it as local everywhere in that frame. Reading it before local assignment raises `UnboundLocalError` even when a global with the same name exists. Use `nonlocal` to rebind an enclosing closure cell and `global` for module state.",
      deep:
        "During bytecode compilation, the symbol table assigns local names to `LOAD_FAST`/`STORE_FAST` slot indices, captured outer names to shared `PyCellObject` slots (`LOAD_DEREF`/`STORE_DEREF`), and module names to dictionary lookups (`LOAD_GLOBAL`). Because `STORE_DEREF` updates the shared cell directly, `outer()` observes the mutated binding immediately after `inner()` returns.",
    },
    codeSnippet: `x = "global"
def outer():
    x = "enclosing"
    def inner():
        nonlocal x
        x = "mutated"
    inner()
    return x
print(outer(), x)`,
    predict: {
      prompt: "What does `print(outer(), x)` display?",
      options: ["mutated mutated", "enclosing global", "mutated global"],
      correctIndex: 2,
      explanation:
        "`nonlocal x` targets the nearest enclosing function scope (`outer`), updating its binding to `\"mutated\"` while leaving module-level `x` as `\"global\"`.",
    },
    trap: {
      title: "Reading and incrementing an outer counter without `nonlocal`",
      buggyCode: `def make_counter():
    count = 0
    def step():
        count += 1  # UnboundLocalError!
        return count
    return step`,
      whyWrong:
        "Augmented assignment `count += 1` marks `count` as local inside `step`, so reading `count` on the same line fails before initialization.",
      fixCode: `def make_counter():
    count = 0
    def step():
        nonlocal count
        count += 1
        return count
    return step`,
      fixExplain:
        "Declare `nonlocal count` so `step` writes directly into the enclosing frame's closure cell instead of creating a shadowy local.",
    },
    bridgeProblemId: "subset-combinations-dfs",
    bridgeProblemTitle: "Power-Set State Explorer",
  },
  {
    id: "mutability-immutability",
    order: 9,
    title: "Mutability vs Immutability",
    category: "memory_data",
    estimatedMinutes: 16,
    prerequisites: ["scope-legb"],
    summary:
      "Contrast mutable `list`/`dict`/`set` in-place methods (returning `None`) and `[[0]*m]*n` row-alias bugs against immutable `tuple`/`str`.",
    keyTakeaway:
      "In-place Python mutators like `list.append()` and `list.sort()` intentionally return `None` to signal mutation rather than copy creation.",
    misconceptionTags: ["append-returns-none", "row-aliasing-grid"],
    depths: {
      beginner:
        "A `list` is like a whiteboard you can erase and rewrite; a `str` or `tuple` is like printed ink you can only replace with a new sheet. Multiplying a list of lists (`[[0]*2]*3`) photocopies the link to the exact same inner whiteboard three times, so writing on row 0 shows up on rows 1 and 2!",
      standard:
        "Mutable built-ins (`list`, `dict`, `set`, `bytearray`) allow state updates without changing object `id()`. Immutable built-ins (`int`, `float`, `str`, `tuple`, `frozenset`, `bytes`) guarantee stable contents and hashability for dict keys/set members. Operations like `items.sort()` mutate in place and return `None`, whereas `sorted(items)` returns a fresh list.",
      deep:
        "The repetition expression `[[0] * 2] * 3` constructs one 2-element inner `PyListObject`, then fills a 3-element outer array with three pointers to that single `PyListObject*` (`ob_refcnt == 3`). A nested list comprehension `[[0] * 2 for _ in range(3)]` re-executes the inner list allocation on every iteration, yielding distinct heap addresses per row.",
    },
    codeSnippet: `grid = [[0] * 2] * 3
grid[0][1] = 7
print(grid)`,
    predict: {
      prompt: "What does `print(grid)` output after assigning `grid[0][1] = 7`?",
      options: [
        "[[0, 7], [0, 0], [0, 0]]",
        "[[0, 7], [0, 7], [0, 7]]",
        "TypeError: object does not support assignment",
      ],
      correctIndex: 1,
      explanation:
        "Outer multiplication `* 3` repeats the exact same inner list reference three times, so mutating row `0` mutates all three rows simultaneously.",
    },
    trap: {
      title: "Overwriting a list with the `None` returned by `.sort()` or `.append()`",
      buggyCode: `nums = [3, 1, 2]
nums = nums.sort()
print(nums)  # None!`,
      whyWrong:
        "`.sort()` sorts the existing list in place and returns `None`. Reassigning `nums = nums.sort()` discards your sorted list reference.",
      fixCode: `nums = [3, 1, 2]
nums.sort()
# Or allocate a new sorted list:
ordered = sorted([3, 1, 2])
print(nums, ordered)`,
      fixExplain:
        "Call mutating methods as standalone statements, or use `sorted(...)` when you want a newly returned list.",
    },
    bridgeProblemId: "unique-grid-paths-dp",
    bridgeProblemTitle: "Lattice Route Counter",
  },
  {
    id: "references-shallow-deep-copy",
    order: 10,
    title: "References, Shallow & Deep Copies",
    category: "memory_data",
    estimatedMinutes: 16,
    prerequisites: ["mutability-immutability"],
    summary:
      "Map nested heap reference graphs, compare aliasing vs `.copy()` vs `copy.deepcopy()`, and track `refs: xN` shared nodes.",
    keyTakeaway:
      "Shallow copies (`a[:]`, `a.copy()`, `list(a)`) duplicate only the outer shell; nested mutable objects remain shared.",
    misconceptionTags: ["shallow-vs-deep", "nested-aliasing"],
    depths: {
      beginner:
        "A shallow copy buys a new binder folder and drops photocopied pointers to the exact same inner notebooks inside it. Adding a brand-new notebook to the binder leaves the original binder's count unchanged, yet scribbling inside notebook #0 shows up in both binders. `copy.deepcopy` clones every notebook all the way down.",
      standard:
        "Three copy tiers exist: (1) Alias (`b = a`) shares the outer and all inner objects; (2) Shallow copy (`a.copy()`, `a[:]`, `dict(a)`) allocates a new top-level container populated with the same inner references; (3) Deep copy (`copy.deepcopy(a)`) recursively clones nested mutable graphs while handling reference cycles via a `memo` dictionary.",
      deep:
        "In backtracking (`result.append(path)`), forgetting to snapshot `path.copy()` stores repeated pointers to the same mutating buffer, ending with a list of empty `[]` lists. For flat primitives (`list[int]`), shallow copy costs $O(N)$ and suffices completely; `deepcopy` adds Python-level graph traversal overhead and should only run on nested mutable trees.",
    },
    codeSnippet: `orig = [[1, 2], [3, 4]]
dup = orig.copy()
dup[0].append(9)
dup.append([5])
print(len(orig), orig[0])`,
    predict: {
      prompt: "What does `print(len(orig), orig[0])` output?",
      options: ["2 [1, 2]", "3 [1, 2, 9]", "2 [1, 2, 9]"],
      correctIndex: 2,
      explanation:
        "`orig.copy()` is shallow: `dup.append([5])` modifies only the new outer list (`len(orig)` remains `2`), while `dup[0].append(9)` mutates the shared inner list `[1, 2]`.",
    },
    trap: {
      title: "Appending a live mutable buffer into backtracking results",
      buggyCode: `results = []
path = []
path.append(1)
results.append(path)
path.pop()
print(results)  # [[]] — empty!`,
      whyWrong:
        "`results` stores a reference to `path` itself, so popping `path` during backtrack erases the entry already recorded in `results`.",
      fixCode: `results = []
path = []
path.append(1)
results.append(path.copy())
path.pop()
print(results)  # [[1]]`,
      fixExplain:
        "Snapshot mutable traversal state with `path.copy()` (or `list(path)`) at the moment you record a solution.",
    },
    bridgeProblemId: "merge-overlapping-intervals",
    bridgeProblemTitle: "Coalesce Time Windows",
  },
  {
    id: "pointers-indirection",
    order: 11,
    title: "Memory Pointers & Indirection",
    category: "memory_data",
    estimatedMinutes: 18,
    prerequisites: ["references-shallow-deep-copy"],
    summary:
      "Connect C/C++ memory addresses (`&`, `*`, contiguous buffers) to Python object references and linked-node pointer rewiring.",
    keyTakeaway:
      "Moving a cursor variable (`cur = cur.nxt`) shifts which node you are looking at; mutating `cur.nxt = ...` rewires the graph itself.",
    misconceptionTags: ["cursor-vs-field-mutation", "pointer-indirection"],
    depths: {
      beginner:
        "Picture treasure-hunt clues sitting at numbered locker addresses. A variable like `cur` holds a slip of paper saying 'look inside locker 402'. Writing `cur = cur.nxt` scratches out `402` on your slip and writes `518`. Writing `cur.nxt = None` actually walks to locker 402 and rips out its next clue!",
      standard:
        "In C/C++, `&x` takes a raw byte address, `*p` dereferences the value stored there, and `arr + i` advances by `i * sizeof(T)` bytes across contiguous RAM—risking dangling pointers if memory is freed. Python hides raw pointer arithmetic for safety, yet linked lists (`node.next`) use the exact same indirection semantics: always save `nxt = cur.next` before overwriting `cur.next`.",
      deep:
        "CPython `list` objects wrap a contiguous C array of `PyObject*` pointers (`ob_item`)—giving $O(1)$ indexed pointer arithmetic while storing heterogeneous objects indirectly on the heap. By contrast, C++ `std::vector<int>` packs raw 4-byte integers inline for spatial CPU cache locality, explaining why contiguous arrays dramatically outperform pointer-chasing linked lists in L1/L2 cache hit rate.",
    },
    codeSnippet: `class Node:
    def __init__(self, val, nxt=None):
        self.val = val
        self.nxt = nxt

head = Node(10, Node(20))
cur = head
cur = cur.nxt
print(head.val, cur.val)`,
    predict: {
      prompt: "What does `print(head.val, cur.val)` output?",
      options: ["20 20", "10 20", "10 10"],
      correctIndex: 1,
      explanation:
        "Rebinding `cur = cur.nxt` moves only the local reference `cur` to the second node (`20`); `head` continues pointing at node `10`.",
    },
    trap: {
      title: "Overwriting `cur.nxt` before saving the rest of the chain",
      buggyCode: `prev = None
# Inside reversal loop:
cur.nxt = prev       # Lost original cur.nxt forever!
prev = cur
cur = cur.nxt        # Jumps backward to prev instead of forward`,
      whyWrong:
        "Rewiring `cur.nxt` first drops the only reference to the remaining unvisited suffix of the linked list, terminating or looping erroneously.",
      fixCode: `prev = None
while cur is not None:
    saved = cur.nxt  # Preserve lookahead address first
    cur.nxt = prev   # Now safely reverse link
    prev = cur
    cur = saved`,
      fixExplain:
        "Save the forward pointer `saved = cur.nxt` before redirecting `cur.nxt` backward to `prev`.",
    },
    bridgeProblemId: "reverse-linked-chain",
    bridgeProblemTitle: "Rewire Linked Node Chain",
  },
  {
    id: "memory-layout-gc",
    order: 12,
    title: "Memory Layout & Garbage Collection",
    category: "memory_data",
    estimatedMinutes: 17,
    prerequisites: ["pointers-indirection"],
    summary:
      "Contrast call-stack unwinding vs heap fragmentation, CPython refcounting + cyclic GC, and Rust/C++ ownership models.",
    keyTakeaway:
      "Reference counting frees acyclic objects the instant their refcount hits zero; a generational collector exists solely to break reference cycles.",
    misconceptionTags: ["del-frees-object", "gc-cycles"],
    depths: {
      beginner:
        "Every object keeps a tally of how many name tags or containers still point to it. Deleting one name tag with `del b` lowers the tally by 1—it does not destroy the object if `a` is still holding on. When the tally hits zero, Python cleans up immediately.",
      standard:
        "Local frame slots unwind automatically in LIFO order when a function returns, while heap objects persist as long as something references them. CPython uses immediate reference counting (`ob_refcnt`) as its primary reclamation path, backed by a 3-generation cyclic GC (`gc` module) for self-referencing cycles (`a.self = a`). Compare this to Rust's compile-time borrow checker or C++ RAII (`std::unique_ptr`), which require zero runtime GC pause.",
      deep:
        "The keyword `del x` emits `DELETE_FAST` or `DELETE_NAME`: it removes the binding and calls `Py_DECREF`, freeing the object only if `ob_refcnt` reaches 0. Using `tracemalloc.start()` exposes peak heap byte deltas per allocation traceback so you can verify $O(1)$ auxiliary space versus accidental $O(N)$ temporary list copies inside tight loops.",
    },
    codeSnippet: `import sys
a = [1, 2, 3]
b = a
before = sys.getrefcount(a)
del b
after = sys.getrefcount(a)
print(before - after)`,
    predict: {
      prompt: "What number does `print(before - after)` display?",
      options: ["0", "1", "2"],
      correctIndex: 1,
      explanation:
        "Unbinding `b` drops the list's reference count by exactly `1`. The temporary argument ref created by `getrefcount(a)` exists in both calls and cancels out.",
    },
    trap: {
      title: "Assuming `del` destroys an object even while aliases exist",
      buggyCode: `cache = {}
big_data = [0] * 1000
cache["k"] = big_data
del big_data  # Memory is NOT freed!`,
      whyWrong:
        "`cache[\"k\"]` still holds a live reference to the list, so `del big_data` only removes the local name while the heap buffer remains pinned.",
      fixCode: `cache = {}
big_data = [0] * 1000
cache["k"] = big_data
cache.pop("k", None)
del big_data`,
      fixExplain:
        "Clear every retaining container entry (or store `weakref.ref` for caches) so `ob_refcnt` genuinely drops to zero.",
    },
    bridgeProblemId: "merge-sorted-chains",
    bridgeProblemTitle: "Merge Two Sorted Lists",
  },
  {
    id: "errors-exception-handling",
    order: 13,
    title: "Errors & Exception Handling",
    category: "internals",
    estimatedMinutes: 15,
    prerequisites: ["functions-call-stack"],
    summary:
      "Read Python tracebacks bottom-up calmly, apply `try`/`except`/`else`/`finally`/`raise`, and avoid swallowing failures blindly.",
    keyTakeaway:
      "A `return` inside `finally` silently overrides any pending return value or exception raised inside `try` or `except`.",
    misconceptionTags: ["bare-except", "finally-return-override"],
    depths: {
      beginner:
        "Read a traceback from the bottom line up: the last line tells you what broke (`KeyError`, `IndexError`), and the lines above show the exact path of calls that led there. Put only the single risky line inside `try:`, catch the specific error you expect, and reserve `finally:` for cleanup.",
      standard:
        "Structured exception handling offers four distinct zones: `try` (guarded risky operation), `except SpecificError` (recovery), `else` (runs strictly when `try` raised nothing), and `finally` (always runs for resource release before returning or re-raising). Never use bare `except:`—it swallows `KeyboardInterrupt` and hides real bugs.",
      deep:
        "In CPython 3.11+, zero-cost exception handling stores bytecode offset tables (`co_exceptiontable`) rather than pushing runtime block frames on entry to `try`. When a `finally` block executes its own `return`, it explicitly clears the pending exception/return slot on the frame evaluation stack—masking failures invisibly.",
    },
    codeSnippet: `def check(x):
    try:
        return 10 // x
    except ZeroDivisionError:
        return -1
    finally:
        return 99

print(check(2))`,
    predict: {
      prompt: "What does `print(check(2))` output?",
      options: ["5", "-1", "99"],
      correctIndex: 2,
      explanation:
        "`try` computes `10 // 2 = 5`, yet `finally` always runs before the frame exits. Returning `99` inside `finally` discards the pending return value `5`.",
    },
    trap: {
      title: "Bare `except:` hiding typos and real bugs",
      buggyCode: `def parse_int(text: str) -> int:
    try:
        return int(txet)  # Typo masked!
    except:
        return 0`,
      whyWrong:
        "Bare `except:` catches `NameError` from the typo `txet`, silently returning `0` on every valid input with zero diagnostic clue.",
      fixCode: `def parse_int(text: str) -> int:
    try:
        return int(text)
    except ValueError:
        return 0`,
      fixExplain:
        "Catch only the narrow exception type (`ValueError`) that represents invalid input format so programmer mistakes surface loudly.",
    },
    bridgeProblemId: "valid-brackets-stack",
    bridgeProblemTitle: "Balanced Brackets Inspector",
  },
  {
    id: "interactive-debugging",
    order: 14,
    title: "Interactive Debugging Mastery",
    category: "internals",
    estimatedMinutes: 16,
    prerequisites: ["errors-exception-handling"],
    summary:
      "Replace guess-and-print editing with breakpoints, Step-Into/Over/Out, watch expressions, invariant assertions, and binary-search bug hunts.",
    keyTakeaway:
      "Every bug hunt starts with a single failing invariant: compare what you expected the state to be against what the trace actually holds.",
    misconceptionTags: ["off-by-one-boundary", "shotgun-debugging"],
    depths: {
      beginner:
        "When code misbehaves, pause it like a video instead of guessing. Step one line at a time, watch the variables change, and ask at every line: 'Does this match my prediction?' The very first line where reality differs from your expectation is where the bug lives.",
      standard:
        "Master four controls: Step Over (execute callee silently), Step Into (descend into callee frame), Step Out (finish current frame back to caller), and Conditional Breakpoint (pause only when `lo == hi` or `i == target`). Add `assert` statements for loop invariants to catch boundary drift (`lo <= hi` vs `lo < hi`) immediately.",
      deep:
        "Debuggers install line-event hooks via `sys.settrace` (or PEP 669 `sys.monitoring` in Python 3.12+ with near-zero overhead). When debugging binary search or two-pointer algorithms, verify three boundary proofs: (1) initialization covers the full candidate domain, (2) every iteration strictly shrinks `hi - lo`, and (3) loop exit guarantees no uninspected element remains.",
    },
    codeSnippet: `def bisect_idx(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

print(bisect_idx([10, 20, 30], 30))`,
    predict: {
      prompt: "What does this buggy binary search return for `target = 30`?",
      options: ["2", "-1", "1"],
      correctIndex: 1,
      explanation:
        "After checking `mid = 1` (`20 < 30`), `lo` becomes `2` and `hi` is `2`. The guard `while lo < hi:` exits immediately before inspecting `nums[2] == 30`, returning `-1`.",
    },
    trap: {
      title: "Off-by-one loop guard skipping a 1-element search window",
      buggyCode: `lo, hi = 0, len(nums) - 1
while lo < hi:  # Skips the final candidate when lo == hi!
    mid = (lo + hi) // 2`,
      whyWrong:
        "When `[lo, hi]` is an inclusive closed interval, `lo == hi` still contains 1 unchecked element (`nums[lo]`).",
      fixCode: `lo, hi = 0, len(nums) - 1
while lo <= hi:  # Matches closed interval [lo, hi]
    mid = lo + (hi - lo) // 2`,
      fixExplain:
        "Align the loop guard strictly to your interval convention: inclusive `[lo, hi]` uses `lo <= hi`, half-open `[lo, hi)` uses `lo < hi`.",
    },
    bridgeProblemId: "binary-search-boundary",
    bridgeProblemTitle: "Exact Target Bisector",
  },
  {
    id: "io-streams-structured-text",
    order: 15,
    title: "I/O, Streams & Structured Text",
    category: "internals",
    estimatedMinutes: 14,
    prerequisites: ["types-truthiness", "errors-exception-handling"],
    summary:
      "Handle deterministic `input()` replay buffers, `stdout`, f-string formatting specs, and clean JSON/CSV serialization.",
    keyTakeaway:
      "Streams and `input()` always return raw `str` text—explicit parsing at the boundary prevents silent concatenation bugs.",
    misconceptionTags: ["input-returns-string", "json-vs-repr"],
    depths: {
      beginner:
        "When a user types `07` at the keyboard, `input()` hands you the two characters `'0'` and `'7'`, not the number seven. Adding `'07' + '3'` glues text into `'073'`. Convert inputs with `int()` or `float()` right away at the door.",
      standard:
        "Standard streams (`sys.stdin`, `sys.stdout`, `sys.stderr`) carry buffered text separated by newlines. Parse at the system boundary: strip whitespace, coerce numeric strings explicitly, and serialize structured data using `json.dumps()` (standard double-quoted wire format) rather than Python `str(dict)` repr. Format telemetry cleanly with f-strings (`f\"{ratio:.2%}\"`).",
      deep:
        "Deterministic replay harnesses replace `sys.stdin` with an in-memory `io.StringIO` or custom buffer reader, ensuring every run consumes identical tokens without blocking on OS pipes. Prefer `encoding=\"utf-8\"` explicitly on `open()` calls so Windows CP1252 defaults never corrupt non-ASCII text.",
    },
    codeSnippet: `raw = "07"
print(raw + "3", int(raw) + 3)`,
    predict: {
      prompt: "What does `print(raw + \"3\", int(raw) + 3)` display?",
      options: ["10 10", "073 10", "TypeError"],
      correctIndex: 1,
      explanation:
        "`raw` is a `str`, so `+` performs string concatenation (`\"073\"`), whereas `int(raw)` parses decimal `7` and performs integer addition (`10`).",
    },
    trap: {
      title: "Comparing or sorting numbers while still stored as strings",
      buggyCode: `scores = ["9", "10", "2"]
print(max(scores))  # "9" — lexicographic order!`,
      whyWrong:
        "String comparison checks characters left-to-right (`'9' > '2' > '1'`), treating `\"10\"` as smaller than `\"9\"`.",
      fixCode: `scores = ["9", "10", "2"]
nums = [int(s) for s in scores]
print(max(nums))  # 10`,
      fixExplain:
        "Coerce stream tokens into `int` immediately upon ingest so sorting, `min`, `max`, and arithmetic reflect true numeric order.",
    },
    bridgeProblemId: "input-replay-concept-demo",
    bridgeProblemTitle: "Interactive Input & Replay Lab",
  },
  {
    id: "oop-and-slots",
    order: 16,
    title: "Object-Oriented Programming & __slots__",
    category: "control_oop",
    estimatedMinutes: 18,
    prerequisites: ["functions-call-stack", "references-shallow-deep-copy"],
    summary:
      "Design clean `class`, `__init__`, `self`, `__repr__`, composition vs inheritance, and compact `__slots__` node layouts (`ListNode`, `TreeNode`, `TrieNode`).",
    keyTakeaway:
      "Defining `__slots__` eliminates each instance's per-object `__dict__` hash table, cutting memory footprint sharply for millions of graph/tree nodes.",
    misconceptionTags: ["class-vs-instance-attr", "self-binding"],
    depths: {
      beginner:
        "A `class` is a blueprint and each object you create is a house built from it. `self` is simply the house referring to itself inside its methods. Adding `__slots__ = (\"x\", \"y\")` locks down the floor plan so each house holds only `x` and `y` without wasting extra room for a sticky-note drawer.",
      standard:
        "Declare instance attributes inside `__init__(self, ...)`—never put mutable lists/dicts directly on the class body where all instances would share one copy. Implement `__repr__` for crisp trace readability. Prefer composition (`node.children`) over deep inheritance hierarchies, and use `__slots__` on high-volume node classes (`ListNode`, `TreeNode`, `TrieNode`).",
      deep:
        "Normally every Python instance allocates a dynamic `__dict__` hash table (`~104+` bytes extra per object). Declaring `__slots__` suppresses `__dict__` creation (so `hasattr(obj, \"__dict__\")` is `False`) and compiles fixed C-struct pointer offsets with member descriptor objects, accelerating attribute lookup and shrinking `TrieNode` memory dramatically.",
    },
    codeSnippet: `class Point:
    __slots__ = ("x", "y")
    def __init__(self, x, y):
        self.x = x
        self.y = y

p = Point(3, 4)
print(hasattr(p, "__dict__"), p.x + p.y)`,
    predict: {
      prompt: "What does `print(hasattr(p, \"__dict__\"), p.x + p.y)` output?",
      options: ["True 7", "False 7", "AttributeError"],
      correctIndex: 1,
      explanation:
        "Because `Point` declares `__slots__ = (\"x\", \"y\")`, CPython skips allocating a per-instance `__dict__` hash table while storing `x` and `y` in fixed slots.",
    },
    trap: {
      title: "Sharing a mutable class attribute across every instance",
      buggyCode: `class TrieNode:
    children = {}  # Shared across ALL nodes!

a, b = TrieNode(), TrieNode()
a.children["x"] = TrieNode()
print("x" in b.children)  # True — corrupted trie!`,
      whyWrong:
        "Attributes defined directly on the class body live once on the class object, so mutating `a.children` silently mutates `b.children` too.",
      fixCode: `class TrieNode:
    __slots__ = ("children", "is_end")
    def __init__(self) -> None:
        self.children: dict[str, TrieNode] = {}
        self.is_end: bool = False`,
      fixExplain:
        "Allocate mutable per-instance containers inside `__init__`, and add `__slots__` for lean memory layout.",
    },
    bridgeProblemId: "trie-prefix-match",
    bridgeProblemTitle: "Prefix Directory Router",
  },
  {
    id: "functional-closures-generators",
    order: 17,
    title: "Functional Programming, Closures & Generators",
    category: "control_oop",
    estimatedMinutes: 17,
    prerequisites: ["scope-legb", "loops-iteration-protocols"],
    summary:
      "Use pure functions, `lambda`, closures, decorators, and lazy `yield` generators—while avoiding late-binding loop closure bugs.",
    keyTakeaway:
      "Closures capture variable cells by reference, not snapshots of their value at the moment the `lambda` was created.",
    misconceptionTags: ["late-binding-closure", "generator-exhaustion"],
    depths: {
      beginner:
        "If you build three sticky-note reminders inside a loop saying 'print whatever `i` is right now', none of them read `i` until later—when the loop has already finished and `i` sits at `2`. All three print `2`! To freeze each step's number, pass it in as a default value `i=i`.",
      standard:
        "Pure functions avoid mutating external state, making them trivial to compose and cache. Generators replace `return [...]` with `yield item` to produce values lazily in $O(1)$ memory—crucial for large streams—though a generator can only be exhausted once. Watch for late-binding closures whenever lambdas or nested functions capture a changing loop variable.",
      deep:
        "Each closure references a `PyCellObject` inside `func.__closure__`. All lambdas synthesized inside the same comprehension loop share the exact same cell for `i`; calling them post-loop invokes `LOAD_DEREF`, reading the final integer `2`. A generator function compiles with `CO_GENERATOR` so invoking it returns a suspended frame object resumed across calls via `next()` until `StopIteration`.",
    },
    codeSnippet: `funcs = [lambda: i for i in range(3)]
print([f() for f in funcs])`,
    predict: {
      prompt: "What does `print([f() for f in funcs])` output?",
      options: ["[0, 1, 2]", "[2, 2, 2]", "[0, 0, 0]"],
      correctIndex: 1,
      explanation:
        "All three lambdas close over the same loop variable cell `i`. By the time they are called, the loop has completed with `i == 2`.",
    },
    trap: {
      title: "Late-binding lambda capturing the final loop counter",
      buggyCode: `adders = [lambda x: x + n for n in range(3)]
print([fn(10) for fn in adders])  # [12, 12, 12]!`,
      whyWrong:
        "Every lambda looks up `n` dynamically after the comprehension finishes, so all three add `2` instead of `0`, `1`, `2`.",
      fixCode: `adders = [lambda x, n=n: x + n for n in range(3)]
print([fn(10) for fn in adders])  # [10, 11, 12]`,
      fixExplain:
        "Bind `n=n` as a default argument so each iteration captures its current integer eagerly at function-creation time.",
    },
    bridgeProblemId: "group-anagrams-buckets",
    bridgeProblemTitle: "Group Anagram Families",
  },
  {
    id: "strings-encodings-utf8",
    order: 18,
    title: "Strings, Encodings & UTF-8 Internals",
    category: "memory_data",
    estimatedMinutes: 16,
    prerequisites: ["mutability-immutability"],
    summary:
      "Separate Unicode code points (`str`) from raw encoded `bytes`, measure slicing $O(k)$ costs, and eliminate $O(N²)$ concatenation loops.",
    keyTakeaway:
      "`len(s)` counts Unicode code points, whereas `len(s.encode(\"utf-8\"))` counts actual bytes on disk or over the network.",
    misconceptionTags: ["utf8-char-vs-byte", "string-concat-quadratic"],
    depths: {
      beginner:
        "Human letters are not always 1 byte wide. Standard English letters like `c`, `a`, `f` take 1 byte each in UTF-8, yet accented letters like `é` take 2 bytes and emojis take 4 bytes. So `\"café\"` has 4 letters but needs 5 bytes to transmit.",
      standard:
        "Python `str` is an immutable sequence of Unicode code points; `bytes` is an immutable sequence of raw integers `0..255`. Crossing between them requires explicit `.encode(\"utf-8\")` and `.decode(\"utf-8\")`. Because strings are immutable, slicing `s[l:r]` allocates a new $O(k)$ copy, and repeated `out += ch` inside a loop scales toward $O(N²)$ when references prevent in-place growth—use `\"\".join(parts)` instead.",
      deep:
        "CPython implements PEP 393 flexible string representation: a string internally chooses 1-byte Latin-1, 2-byte UCS-2, or 4-byte UCS-4 storage matching its highest code point, giving $O(1)$ indexing even for non-ASCII text. UTF-8 wire encoding uses variable-width 1-to-4-byte prefix bit patterns (`0xxxxxxx`, `110xxxxx 10xxxxxx`, etc.) for full ASCII backwards compatibility.",
    },
    codeSnippet: `word = "café"
print(len(word), len(word.encode("utf-8")))`,
    predict: {
      prompt: "What does `print(len(word), len(word.encode(\"utf-8\")))` print?",
      options: ["4 4", "5 5", "4 5"],
      correctIndex: 2,
      explanation:
        "`\"café\"` contains 4 Unicode code points (`len(word) == 4`), and `é` (U+00E9) encodes to 2 bytes in UTF-8 (`3 + 2 = 5` bytes total).",
    },
    trap: {
      title: "Building a long string via repeated `+=` concatenation in a loop",
      buggyCode: `out = ""
for ch in chars:
    out = out + ch  # Copies growing prefix on every iteration`,
      whyWrong:
        "Because `str` is immutable, `out = out + ch` allocates and copies a brand-new string on each step—degrading toward $O(N²)$ total work.",
      fixCode: `parts: list[str] = []
for ch in chars:
    parts.append(ch)
out = "".join(parts)  # Single O(N) final allocation`,
      fixExplain:
        "Accumulate pieces inside a mutable `list[str]` and merge them in one linear pass via `\"\".join(parts)`.",
    },
    bridgeProblemId: "valid-palindrome-clean",
    bridgeProblemTitle: "AlphaNumeric Palindrome Mirror",
  },
  {
    id: "modules-namespaces-complexity",
    order: 19,
    title: "Modules, Namespaces & Complexity Measurement",
    category: "internals",
    estimatedMinutes: 17,
    prerequisites: ["scope-legb", "oop-and-slots"],
    summary:
      "Leverage `heapq` and `collections` cleanly, prevent circular/shadowed imports, and measure asymptotic growth over wall-clock noise.",
    keyTakeaway:
      "Never judge algorithmic scaling from one small $N=10$ benchmark—count growth as $N$ doubles (e.g., $O(N log K)$ bounded heap vs $O(N log N)$ full sort).",
    misconceptionTags: ["shadowing-stdlib", "single-point-benchmark"],
    depths: {
      beginner:
        "Standard library modules like `heapq` and `collections` are battle-tested tools sitting ready in your workshop. Watch out for naming your own file `heapq.py`—Python will accidentally open your file instead of the real library! And when checking speed, test how runtime grows as input doubles, not just one tiny run.",
      standard:
        "Each module forms an isolated namespace cached inside `sys.modules` on first import so repeated imports execute zero top-level code. Prefer `collections.deque` ($O(1)$ `popleft`) over `list.pop(0)` ($O(N)$ shift), `collections.Counter` for frequencies, and `heapq` for bounded Top-K queries ($O(N log K)$ vs full $O(N log N)$ sorting). Measure empirical complexity using `time.perf_counter()` across doubling sizes.",
      deep:
        "`heapq` implements a zero-wrapper binary min-heap directly inside a contiguous Python `list`: child indices sit at `2*i + 1` and `2*i + 2`, parent at `(i - 1) // 2`. Bottom-up `heapify()` runs in strict $O(N)$ time (dominated by leaves sifting near zero steps), and `heappop()` restores the heap invariant in $O(log N)$ swaps.",
    },
    codeSnippet: `import heapq
nums = [9, 3, 7, 1, 5]
heapq.heapify(nums)
print(nums[0], heapq.heappop(nums), heapq.heappop(nums))`,
    predict: {
      prompt: "What does `print(nums[0], heapq.heappop(nums), heapq.heappop(nums))` output?",
      options: ["9 9 7", "1 1 3", "1 3 5"],
      correctIndex: 1,
      explanation:
        "`heapify` establishes a min-heap where `nums[0]` is always the smallest item (`1`). The first `heappop()` pops `1`, and the second pops the next minimum `3`.",
    },
    trap: {
      title: "Using `list.pop(0)` as a BFS queue instead of `collections.deque`",
      buggyCode: `queue = list(range(10000))
while queue:
    item = queue.pop(0)  # O(N) shift EVERY pop -> O(N^2) total!`,
      whyWrong:
        "Removing index `0` from a contiguous Python `list` shifts all remaining $N - 1$ pointers leftward on every single step.",
      fixCode: `from collections import deque
queue = deque(range(10000))
while queue:
    item = queue.popleft()  # True O(1) amortized!`,
      fixExplain:
        "Import `collections.deque` (a doubly-linked block ring buffer) whenever you need fast FIFO pops from the front.",
    },
    bridgeProblemId: "kth-largest-heap",
    bridgeProblemTitle: "Top-K Telemetry Gauge",
  },
  {
    id: "cpython-ast-bytecode",
    order: 20,
    title: "CPython AST & Bytecode Internals",
    category: "internals",
    estimatedMinutes: 20,
    prerequisites: ["modules-namespaces-complexity", "memory-layout-gc"],
    summary:
      "Inspect `ast.parse()`, `dis.dis()`, `co_names`/`co_consts`, int/string interning, dict hash perturbation, and the GIL conceptually.",
    keyTakeaway:
      "Always use `==` for value equality and reserve `is` strictly for singletons (`None`, `True`, `False`)—interning is an implementation optimization, never a semantic contract.",
    misconceptionTags: ["is-vs-equals-interning", "gil-parallelism"],
    depths: {
      beginner:
        "`==` asks 'do these two objects hold the same value?' while `is` asks 'are these literally the exact same object in memory?' Python quietly recycles small integers (`-5` to `256`), which tricks people into thinking `is` works on numbers—until they test `1000` and it suddenly says `False`!",
      standard:
        "CPython compiles every function into a `CodeType` holding immutable tuples (`co_consts`, `co_names`, `co_varnames`) alongside stack-machine bytecode inspectable via `dis.dis()`. Compact `dict` objects split dense index arrays from insertion-ordered entry tables using hash perturbation on collision. The Global Interpreter Lock (GIL) protects CPython's refcounting against multi-thread races, making multiprocessing or free-threaded builds necessary for CPU-bound parallelism.",
      deep:
        "Small integers `[-5, 256]` are pre-allocated as static immortal singletons (`_PyLong_SMALL_INTS`), so `int(\"256\")` returns the cached pointer (`a is b` is `True`). Parsing `int(\"1000\")` at runtime calls `_PyLong_FromDigits`, allocating a distinct heap address even when the value equals `1000`. Note: two identical integer literals `x = 1000; y = 1000` inside the same module can still share a single `co_consts` slot—another reason `is` on numbers yields brittle bugs.",
    },
    codeSnippet: `a = 256
b = int("256")
x = 1000
y = int("1000")
print(a is b, x is y)`,
    predict: {
      prompt: "What does `print(a is b, x is y)` output in standard CPython?",
      options: ["True True", "True False", "False False"],
      correctIndex: 1,
      explanation:
        "CPython caches singleton integers from `-5` to `256`, making `a is b` evaluate to `True`. `int(\"1000\")` allocates a fresh integer object outside the cache, so `x is y` is `False`.",
    },
    trap: {
      title: "Using identity `is` instead of equality `==` for numbers or strings",
      buggyCode: `status = int("200")
user_id = int("4040")
if user_id is 4040:  # SyntaxWarning & fragile False!
    print("found")`,
      whyWrong:
        "`is` tests memory address equality (`id(a) == id(b)`), which breaks unpredictably whenever values come from runtime parsing, slicing, or math outside intern caches.",
      fixCode: `user_id = int("4040")
if user_id == 4040:
    print("found")`,
      fixExplain:
        "Use `==` for all value comparisons and keep `is` exclusively for singletons (`is None`, `is not None`).",
    },
    bridgeProblemId: "valid-anagram-counts",
    bridgeProblemTitle: "Exact Letter Inventory Match",
  },
];

export const MISCONCEPTION_DIAGNOSTIC_ITEMS: MisconceptionDiagnosticItem[] = [
  {
    id: "diag-aliasing-list",
    concept: "Aliasing vs Copy",
    code: `a = [1, 2]\nb = a\nb.append(3)\nprint(a)`,
    question: "What gets printed to stdout?",
    options: ["[1, 2]", "[1, 2, 3]", "[3]"],
    correctIndex: 1,
    explanation:
      "`b = a` creates an alias pointing to the exact same heap list. Mutating through `b` changes what `a` sees.",
    remediationModuleId: "variables-name-binding",
  },
  {
    id: "diag-mutable-default",
    concept: "Mutable Default Argument",
    code: `def push(x, acc=[]):\n    acc.append(x)\n    return acc\n\npush(1)\nprint(push(2))`,
    question: "What does the second call print?",
    options: ["[2]", "[1, 2]", "TypeError"],
    correctIndex: 1,
    explanation:
      "Default argument `acc=[]` is evaluated once when `def` runs, so both calls share the same persistent list.",
    remediationModuleId: "functions-call-stack",
  },
  {
    id: "diag-or-precedence",
    concept: "Operator Precedence & Truthiness",
    code: `cmd = "quit"\nif cmd == "start" or "run":\n    print("GO")\nelse:\n    print("STOP")`,
    question: "Which branch executes?",
    options: ["GO", "STOP", "SyntaxError"],
    correctIndex: 0,
    explanation:
      "`==` binds tighter than `or`, parsing as `(cmd == \"start\") or \"run\"`. Non-empty string `\"run\"` is always truthy.",
    remediationModuleId: "operators-precedence",
  },
  {
    id: "diag-late-closure",
    concept: "Late-Binding Closure",
    code: `fns = [lambda x: x + i for i in range(3)]\nprint([f(10) for f in fns])`,
    question: "What list is printed?",
    options: ["[10, 11, 12]", "[12, 12, 12]", "[10, 10, 10]"],
    correctIndex: 1,
    explanation:
      "Each lambda captures the shared loop variable cell `i`, which equals `2` when the lambdas run after the loop finishes.",
    remediationModuleId: "functional-closures-generators",
  },
  {
    id: "diag-append-none",
    concept: "In-Place Mutator Return",
    code: `items = [1, 2]\nitems = items.append(3)\nprint(items)`,
    question: "What value is bound to `items`?",
    options: ["[1, 2, 3]", "3", "None"],
    correctIndex: 2,
    explanation:
      "`list.append()` mutates in place and returns `None`. Reassigning `items` discards the list reference.",
    remediationModuleId: "mutability-immutability",
  },
  {
    id: "diag-row-aliasing",
    concept: "Nested Grid Aliasing",
    code: `m = [[0] * 3] * 3\nm[0][0] = 5\nprint(m[2][0])`,
    question: "What is printed for `m[2][0]`?",
    options: ["0", "5", "IndexError"],
    correctIndex: 1,
    explanation:
      "`* 3` copies references to the same inner row list three times, so writing `m[0][0]` updates `m[1][0]` and `m[2][0]` too.",
    remediationModuleId: "mutability-immutability",
  },
  {
    id: "diag-shallow-copy",
    concept: "Shallow Copy Depth",
    code: `a = [[1], [2]]\nb = a[:]\nb[0].append(9)\nprint(a[0])`,
    question: "What does `print(a[0])` output?",
    options: ["[1]", "[1, 9]", "[9]"],
    correctIndex: 1,
    explanation:
      "Slicing `a[:]` creates a shallow copy: outer lists differ, but inner nested lists remain shared references.",
    remediationModuleId: "references-shallow-deep-copy",
  },
  {
    id: "diag-is-interning",
    concept: "Identity `is` vs Equality `==`",
    code: `x = int("300")\ny = int("300")\nprint(x == y, x is y)`,
    question: "What does standard CPython print?",
    options: ["True True", "True False", "False False"],
    correctIndex: 1,
    explanation:
      "Values are equal (`300 == 300`), yet `300` sits outside CPython's small-int cache (`-5..256`), so two runtime parses produce distinct objects.",
    remediationModuleId: "cpython-ast-bytecode",
  },
  {
    id: "diag-for-else",
    concept: "Loop `else` Protocol",
    code: `for k in [1, 2, 3]:\n    if k == 2:\n        break\nelse:\n    print("done")\nprint("end")`,
    question: "Which line(s) print?",
    options: ["done then end", "end", "done"],
    correctIndex: 1,
    explanation:
      "Hitting `break` exits the loop abnormally and skips the loop's `else` suite; only `end` prints.",
    remediationModuleId: "loops-iteration-protocols",
  },
  {
    id: "diag-finally-return",
    concept: "`finally` Return Override",
    code: `def f():\n    try:\n        return 1\n    finally:\n        return 2\nprint(f())`,
    question: "What does `print(f())` display?",
    options: ["1", "2", "1 then 2"],
    correctIndex: 1,
    explanation:
      "`finally` executes unconditionally before exiting the frame, and its `return 2` overrides the pending `return 1`.",
    remediationModuleId: "errors-exception-handling",
  },
];

export const LEARN_COMPLETED_STORAGE_KEY = "codeatelier.learn.completed.v1";

export function getFoundationCategoryLabel(cat: FoundationCategory): string {
  return FOUNDATION_CATEGORIES.find((c) => c.id === cat)?.label ?? cat;
}
