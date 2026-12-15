# 13 — Misconceptions, error translation, and explain-back grading

## A. The misconception map (progmiscon.org)

progmiscon.org (Chiodini, Hauswirth et al., ITiCSE 2021) is a curated inventory of programming-language misconceptions with a static JSON API (`/json/data.json`: `name, pl, shortDescription, concepts, status`). The Python page lists **30** misconceptions. No reuse license is stated, so we **link and attribute** each one and write our own explanations, diagnostics and visuals; we do not copy their text.

How the app uses them:

- Every concept page's **Mistakes** section is seeded from the misconceptions tagged with that concept.
- Each misconception gets a **diagnostic item** (predict-the-output or be-the-computer step) that only someone holding the misconception gets wrong. A wrong answer sets a `misconception_suspected` flag, which picks the visualization type that *refutes* it (e.g. `VariablesHoldObjects` → memory diagram; `OutsideInFunctionNesting` → expression zoom).
- The skill map shows "suspected misconceptions" as small red marks on the concept node until a later diagnostic clears them.

The 30 Python entries and the concept each attaches to:

| Misconception | Attach to | Refuting type |
|---|---|---|
| AssignCompares (`=` compares) | Variables | 17 expression zoom |
| AssignmentCopiesObject | Lists / references | 1 memory diagram |
| CannotChainAttributeAccesses | The dot | 17 |
| CannotChainAttributeToObjectInstantiation | Classes | 17 |
| ComparisonWithBoolLiteral (`== True`) | Booleans | 17 |
| ConditionalIsSequence (if-else ≡ two ifs) | if/elif/else | 3 flow map, 11 predict |
| DeferredReturn | return | 3, 9 call tree |
| IfIsLoop | if vs while | 3, 11 |
| InitCreates / InitReturnsObject / NoEmptyInit | Classes | 1, 9 |
| MapToBooleanWithIf / …TernaryOperator | Booleans | 17 |
| MultipleValuesReturn | Tuples / return | 1 |
| NoAtomicExpression | Expressions | 17 |
| NoReservedWords | Variables | 20 error autopsy |
| NoShortCircuit | Booleans | 17 |
| NoSingleLogicAnd (`&`) | Operators | 17 |
| ObjectsMustBeNamed | Classes | 1 |
| OutsideInFunctionNesting | Functions / nesting | 17 |
| ParenthesesOnlyIfArgument | Functions | 20 |
| RecursiveFunctionNeedsIfElse | Recursion | 9 |
| ReturnCall (`return(x)`) | return | 17 |
| ReturnUnwindsMultipleFrames | Recursion / call stack | 9, 6 |
| RightToLeftChaining | The dot | 17 |
| SelfAssignable / SelfNoExpression | Classes | 1 |
| StringLiteralNoObject | Strings | 1 |
| VariablesHoldExpressions | Variables | 2 projection boxes, 17 |
| VariablesHoldObjects | Variables / references | 1 |

Plus our own list for things the inventory doesn't cover (not "language" misconceptions but beginner traps): `=` vs `==` confusion in conditions, off-by-one with `range`, mutating a list while iterating, integer vs string from `input()`, indentation as structure, `print` vs `return`, shallow copy, `is` vs `==`, float rounding, mutable default arguments.

## B. Error translation (rule-first, AI last)

Built on what already works in the browser:

| Layer | Tool | What it adds |
|---|---|---|
| Exact failing piece | `executing` | highlights the failing *sub-expression*, not just the line |
| Context | `stack_data` | the full multi-line statement around the error |
| Values at failure | `pure_eval` | a table of local variables and sub-expression values at the moment of the error (no side effects) |
| Beginner explanation | `friendly-traceback` | plain-language "what / why / how to fix" for common exceptions (English; used by Thonny since 3.2.5) |
| Suggestions | `DidYouMean` | "did you mean `lenght` → `length`?" |
| Our layer | `error-rules.ts` + both voices | kid + plain rewrites of the ~40 most common beginner errors; links to the misconception; opens type 20 Error autopsy |
| Fallback | Claude | only when no rule matches; must cite line + fix; logged and reviewed (LLM error messages were ineffective in a 2024 field trial, so we measure time-to-fix with vs without) |

All of these are pure Python and run inside the Pyodide worker (futurecoder ships the same stack in the browser).

The 40-rule starter list: NameError (typo / not defined yet / defined inside function), TypeError (str + int, int not subscriptable, missing argument, too many arguments, NoneType has no attribute, unsupported operand), IndexError (list index out of range, pop from empty), KeyError, ValueError (invalid literal for int, unpack), AttributeError (list has no attribute X, str has no attribute X), SyntaxError (missing colon, unmatched bracket, `=` in condition, missing quotes, invalid indent), IndentationError (expected an indented block, unexpected indent), ZeroDivisionError, RecursionError, UnboundLocalError, infinite loop (timeout), returning None by accident, comparing list to int, off-by-one `range(len(x)+1)`, modifying list during iteration, `input()` returns str, mutable default argument, integer division surprise, float equality, `is` vs `==`, shadowing a built-in (`list = …`), missing `self`, calling a method without `()`, `print` vs `return` confusion.

## C. Explain-back grading (validated rubric)

Use the 7-point EiPE rubric from Chen, Azad, Haldar, West & Zilles (SIGCSE 2020; validated on 10,024 responses; inter-rater α = 0.775; survey consistency α = 0.954). The scale is **level of abstraction × correctness × ambiguity**:

| Score | Meaning (paraphrased) | Example from the paper (code: subtract `y` from every element of `x`) |
|---|---|---|
| 6 | All key ideas, correct, at a high level; nothing confusing | "Decreases every value in x by y." |
| 5 | High-level and correct, but awkward or incorrect English | "Decrease every x in the array by y." |
| 4 | Key ideas present, but imprecise wording or not quite high-level enough; probably understood | "Every element in x[] minus y and the result is stored in previous position." |
| 3 | Not enough to judge right or wrong; some key ideas missing, nothing clearly wrong | "This function decreases scale of vector x by y." |
| 2 | Mostly high-level and right, but at least one thing clearly wrong | "Sets all the elements in the vector x equal to -y." |
| 1 | Some understanding beyond statement types, but low-level or multiple errors | "Subtracts a vector into another vector." |
| 0 | No understanding beyond "it's code"; transliteration of statements | "Create a vector named x and each element of x is y-1." |

How the app uses it:

- **Prompt design** (per the follow-up "How should we EiPE?" study): ask for the *purpose* in one or two sentences, explicitly "not line by line"; show one example of a relational (purpose-level) answer the first few times.
- **Socratic scaffold first** (59% vs 30% gains): "What goes in? What comes out? What is the trick?" then the free sentence.
- **Framing that raises effort**: the ledger says "you will re-read this in 3 days" (telling learners someone will read it increased gains).
- **Mastery mapping**: 5–6 → *Explained*; 3–4 → partial (one more prompt); 0–2 → the refuting visualization type for the mistake, then retry.
- **Calibration**: monthly you re-grade 10 of your own answers blind; the app reports agreement with the AI grader.
