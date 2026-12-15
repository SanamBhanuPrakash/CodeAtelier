export interface SymbolCard {
  token: string;
  name: string;
  plain: string;
  story: string;
  breaks: string;
  example: string;
  misuse: string;
}

export interface CompositeIdiomCard {
  id: string;
  signature: string;
  title: string;
  plain: string;
  story: string;
  breaks: string;
  expandedEquivalent: string;
  commonMistake: string;
}

export interface GlossaryEntry {
  term: string;
  plain: string;
  story: string;
  example: string;
}

export const SYMBOL_DICTIONARY: SymbolCard[] = [
  {
    token: "=",
    name: "Assignment (`=`)",
    plain: "Attaches a name tag on the left to the value or object on the right. It does NOT check equality.",
    story: "Imagine writing a name on a sticky note and sticking it onto a number or jar. Writing `x = 5` puts the sticky note `x` on `5`.",
    breaks: "Unlike a box holding items, moving a sticky note with `b = a` means two notes point to the same jar—if it's a mutable list, changing inside `b` changes `a` too.",
    example: "total = 0\nseen = {}",
    misuse: "Writing `if x = 5:` instead of `if x == 5:` causes a SyntaxError.",
  },
  {
    token: "==",
    name: "Equality Check (`==`)",
    plain: "Asks whether two values are equal and evaluates to `True` or `False`.",
    story: "Like holding up two numbered cards side by side and asking: 'Do these show the exact same number?'",
    breaks: "Values can look equal (`[1, 2] == [1, 2]` is True) even when they are two separate objects (`is` checks whether they are the exact same object).",
    example: "if nums[i] + nums[j] == target:",
    misuse: "Using `=` when you meant to compare two values.",
  },
  {
    token: "!=",
    name: "Not Equal (`!=`)",
    plain: "Checks whether two values are different (`True` if not equal, `False` if equal).",
    story: "Asks: 'Are these two cards showing different values?'",
    breaks: "`1 != True` is `False` in Python because `True` counts as `1` in numeric equality!",
    example: "while left != right:",
    misuse: "Confusing `!=` with `is not None` when testing for `None`.",
  },
  {
    token: "->",
    name: "Return Type Hint (`->`)",
    plain: "Documents what type of value a function promises to return. Python ignores it at runtime—it's a helpful label for humans and editors.",
    story: "Like a sign on a vending machine saying 'Outputs: 2-item list of positions'. The sign doesn't make the juice; it just tells you what comes out.",
    breaks: "Python will NOT stop your function from returning the wrong type just because `-> list[int]` is written in the header.",
    example: "def two_sum(nums: list[int], target: int) -> list[int]:",
    misuse: "Thinking `-> int` automatically converts `" + '"5"' + "` into `5`.",
  },
  {
    token: ".",
    name: "Dot Lookup (`obj.thing`)",
    plain: "Asks the object on the left for a method or attribute it owns on the right.",
    story: "Like knocking on a locker labeled `seen` and asking it to run its built-in `.get(...)` helper.",
    breaks: "Some methods like `nums.sort()` mutate the object in place and hand back `None`—so writing `nums = nums.sort()` throws away your list!",
    example: "counts.get(ch, 0)",
    misuse: "Forgetting `()` when calling a method (`stack.pop` instead of `stack.pop()`).",
  },
  {
    token: ":",
    name: "Block Header / Slice (`:`)",
    plain: "After `if`, `for`, `while`, `def`, or `class`, `:` starts an indented block. Inside `[a:b]`, `:` slices a range.",
    story: "At the end of an `if` line, `:` means 'get ready—the indented steps below belong inside this rule'.",
    breaks: "Inside `[1:4]`, the colon means 'from slot 1 up to (not including) slot 4', completely unrelated to code blocks.",
    example: "for i, x in enumerate(nums):\n    ...",
    misuse: "Forgetting `:` at the end of `def`, `if`, or `for` causes a SyntaxError.",
  },
  {
    token: "[]",
    name: "Brackets (`[...]`)",
    plain: "Creates a list (`[1, 2]`), or reads/updates a position inside a sequence or dictionary (`nums[i]`, `seen[key]`).",
    story: "Right after a name like `nums[0]`, brackets reach into slot number `0`. Alone like `[]`, they build an empty rail with slots.",
    breaks: "Negative numbers like `nums[-1]` count backward from the end rather than crashing.",
    example: "pair = [seen[need], i]",
    misuse: "Writing `nums(i)` with parentheses instead of `nums[i]` causes a TypeError.",
  },
  {
    token: "{}",
    name: "Curly Braces (`{...}`)",
    plain: "Creates an empty dictionary (`{}`), key-value map (`{'a': 1}`), or non-empty set (`{1, 2}`).",
    story: "Labelled drawers (`{'apple': 3}`) where looking up `'apple'` jumps straight to its drawer without scanning every item.",
    breaks: "An empty `{}` is ALWAYS an empty dictionary, NOT an empty set! Use `set()` for an empty set.",
    example: "seen = {}",
    misuse: "Using a mutable list as a key (`seen[[1, 2]]`) raises `TypeError: unhashable type: 'list'`.",
  },
  {
    token: "//",
    name: "Floor Division (`//`)",
    plain: "Divides and rounds DOWN to the nearest whole integer (unlike `/`, which always returns a float decimal).",
    story: "Splits 7 cookies fairly among 2 kids and tells you each gets 3 whole cookies (`7 // 2 == 3`).",
    breaks: "For negative numbers, Python rounds DOWN toward negative infinity (`-3 // 2 == -2`, NOT `-1` like C/Java/JS!).",
    example: "mid = left + (right - left) // 2",
    misuse: "Using `/` instead of `//` for a list index causes `TypeError: list indices must be integers or slices, not float`.",
  },
  {
    token: "def",
    name: "Function Definition (`def`)",
    plain: "Creates a reusable named machine (`def name(inputs):`) without running its body yet—it runs only when called later.",
    story: "Writes down a recipe card on the counter. Nothing gets cooked until someone actually calls `two_sum(...)`.",
    breaks: "Default mutable arguments like `def f(arr=[]):` share that single list across every future call—always default to `None` instead.",
    example: "def solve(nums: list[int]) -> int:",
    misuse: "Indenting code outside `def` or expecting `def` itself to execute immediately.",
  },
  {
    token: "return",
    name: "Return (`return`)",
    plain: "Immediately exits the current function and hands the value back to whoever called it. `print()` only shows text on screen and hands back `None`.",
    story: "Putting the finished sandwich on the pickup counter and closing the order ticket. Once `return` runs, the function stops immediately.",
    breaks: "Putting `return` inside the first loop iteration exits the entire loop and function on step 1!",
    example: "return [seen[need], i]",
    misuse: "Using `print(ans)` instead of `return ans` makes automated tests receive `None`.",
  },
  {
    token: "in",
    name: "Membership / Loop (`in`)",
    plain: "Inside `for x in seq:`, iterates item by item. Inside `if x in container:`, checks membership ($O(1)$ fast in `dict`/`set`, $O(n)$ scan in `list`).",
    story: "'Is key `need` already inside our labelled drawer set `seen`?' Checks in one instant peek for sets/dicts.",
    breaks: "Checking `x in my_list` walks the entire list one by one; checking `x in my_dict` checks KEYS only, not values.",
    example: "if need in seen:",
    misuse: "Using a `list` instead of a `set`/`dict` inside a loop turns $O(n)$ into slow $O(n^2)$.",
  },
  {
    token: "for",
    name: "For Loop (`for`)",
    plain: "Steps through every item in a sequence (or `range`) one at a time, binding the loop variable to each item.",
    story: "Walking down a shelf from slot `0` to the end, picking up one card at a time.",
    breaks: "Reassigning the loop variable (`x = 99`) does NOT modify the list element inside `for x in nums:`—use `nums[i] = 99` instead.",
    example: "for i, num in enumerate(nums):",
    misuse: "Writing `for i in len(nums):` instead of `for i in range(len(nums)):` raises `TypeError: 'int' object is not iterable`.",
  },
  {
    token: "enumerate",
    name: "Index + Value (`enumerate`)",
    plain: "Yields `(index, value)` pairs from any sequence so you get both position and value cleanly without `range(len(...))`.",
    story: "Walks down the row handing you BOTH the seat number (`0, 1, 2...`) AND the card held in that seat.",
    breaks: "Unpacking order is ALWAYS `(index, value)` first—swapping them puts the number card into `i` and the index into `val`.",
    example: "for i, val in enumerate(nums):",
    misuse: "Forgetting that `enumerate(nums)` yields a 2-item tuple and writing `for i in enumerate(nums):`.",
  },
  {
    token: "get",
    name: "Safe Dict Lookup (`dict.get(k, default)`)",
    plain: "Looks up `k` in a dictionary and returns `default` (like `0`) instead of crashing with `KeyError` when `k` is missing.",
    story: "Opens drawer `k` if it exists; if there is no drawer `k` yet, hands you a backup `0` instead of jamming.",
    breaks: "`.get(k)` does NOT save `default` into the dictionary—and if a valid stored value is `0`, `if d.get(k):` treats `0` as False! Use `if k in d:` when `0` is a valid stored index.",
    example: "counts[ch] = counts.get(ch, 0) + 1",
    misuse: "Writing `if seen.get(need):` when `seen[need]` can be index `0` (falsy!).",
  },
  {
    token: "None",
    name: "Absence Value (`None`)",
    plain: "Python's explicit 'no value here' sentinel. Functions without a `return` statement return `None` automatically.",
    story: "An empty tray with a tag saying 'nothing placed here yet'.",
    breaks: "`None` is NOT `0` and NOT `False`, and calling `.append()` or `[0]` on `None` crashes with `AttributeError` / `TypeError`.",
    example: "while curr is not None:",
    misuse: "Accidentally writing `nums = nums.sort()` binds `nums` to `None`.",
  },
];

export const COMPOSITE_IDIOMS: CompositeIdiomCard[] = [
  {
    id: "dict-get-counter",
    signature: "counts[k] = counts.get(k, 0) + 1",
    title: "Frequency Counter Update",
    plain: "Reads the current count of key `k` (or `0` if unseen), adds `1`, and writes the updated count back under key `k`.",
    story: "Checks locker `k`: if empty, starts at `0`, adds `1` tally mark, and stores the new total inside locker `k`.",
    breaks: "If `k` isn't hashable (like a `list`), Python refuses to open a locker (`TypeError: unhashable type`).",
    expandedEquivalent: "if k in counts:\n    counts[k] = counts[k] + 1\nelse:\n    counts[k] = 1",
    commonMistake: "Writing `counts[k] += 1` before `k` exists in `counts` raises `KeyError`.",
  },
  {
    id: "for-enumerate",
    signature: "for i, val in enumerate(seq):",
    title: "Paired Index + Item Loop",
    plain: "Loops over `seq` giving you both the zero-based position `i` and the item `val` on each step.",
    story: "Walks past each numbered bin carrying two sticky notes: `i` for the bin number and `val` for what is inside.",
    breaks: "Modifying `val` never changes `seq[i]` inside the list.",
    expandedEquivalent: "i = 0\nfor val in seq:\n    # body uses i and val\n    i += 1",
    commonMistake: "Writing `for val, i in enumerate(seq):` swaps index and value.",
  },
  {
    id: "dict-lookup-zero-trap",
    signature: "if need in seen:",
    title: "Safe Membership Check (Index-0 Safe)",
    plain: "Tests whether `need` exists as a key in `seen`—safe even when `seen[need]` stores `0` or `False`.",
    story: "Checks whether a drawer labeled `need` exists at all, rather than peeking inside and mistaking card `0` for 'missing'.",
    breaks: "Checking `need in my_list` scans linearly ($O(n)$), whereas `need in my_dict` is $O(1)$ hash lookup.",
    expandedEquivalent: "if seen.get(need) is not None:",
    commonMistake: "Writing `if seen.get(need):` silently skips index `0` because `0` is falsy in Python!",
  },
  {
    id: "slice-step",
    signature: "seq[a:b:c]",
    title: "Slice Window / Reverse (`seq[::-1]`)",
    plain: "Creates a shallow copy from index `a` up to (excluding) index `b`, advancing by step `c`. `seq[::-1]` reverses cleanly.",
    story: "Photocopies cards starting at position `a` and stopping right before position `b`.",
    breaks: "Slicing allocates a brand-new list copy ($O(k)$ memory and time)—inside a tight loop, repeated slicing slows $O(n)$ down to $O(n^2)$.",
    expandedEquivalent: "out = []\n# copies elements from a toward b stepping by c",
    commonMistake: "Expecting `seq[1:3]` to include index `3`, or `seq[3:0]` without `-1` step to walk backward.",
  },
];

export const GLOSSARY_ENTRIES: GlossaryEntry[] = [
  {
    term: "indices",
    plain: "The zero-based slot positions `[0, 1, 2, ...]` where matching items live, NOT the values inside the slots.",
    story: "Which chair numbers the people sit in (`seat 0` and `seat 1`), not the numbers written on their shirts (`2` and `7`).",
    example: "nums = [2, 7, 11], target = 9 -> return [0, 1], not [2, 7]",
  },
  {
    term: "same element twice",
    plain: "You cannot pair a single array index `i` with itself (`[i, i]`), even if `nums[i] + nums[i] == target`. Two DIFFERENT indices holding equal numbers (like `[3, 3]`) ARE allowed.",
    story: "One kid cannot shake their own left and right hand to count as two kids. Two twin kids holding `3` cards in different seats CAN pair up.",
    example: "nums = [3, 2, 4], target = 6 -> [0, 0] is INVALID; nums = [3, 3], target = 6 -> [0, 1] is VALID",
  },
  {
    term: "anagram",
    plain: "Two strings containing the exact same characters with the exact same frequencies, possibly rearranged.",
    story: "Taking Scrabble tiles from word A and rearranging every single tile to spell word B—no leftovers, no missing letters.",
    example: "'anagram' vs 'nagaram' -> True; 'aacc' vs 'ccac' -> False",
  },
  {
    term: "substring",
    plain: "A contiguous (unbroken, touching) slice of characters inside a string. Subsequences can skip letters; substrings CANNOT.",
    story: "Snipping out one unbroken piece of a ribbon with scissors—you cannot cut out gaps and glue separate letters together.",
    example: "In 'abcabcbb': 'abc' is a substring; 'acb' is NOT a substring",
  },
  {
    term: "contiguous",
    plain: "Adjacent elements sitting next to each other with zero skipped items between them.",
    story: "Neighbors standing shoulder to shoulder in a line with no empty gaps.",
    example: "Subarray [1, 2] in [1, 2, 3] is contiguous; [1, 3] is not",
  },
  {
    term: "strictly greater",
    plain: "Must be larger (`>`), NEVER equal (`==`). Equal values do NOT trigger the rule.",
    story: "Tomorrow must actually be warmer—the exact same temperature does not count as warmer.",
    example: "[73, 73, 74] -> day 0 (73) waits 2 days for 74, not 1 day for 73",
  },
];

export function matchSymbolOrIdiom(lineText: string, tokenText: string): {
  symbol?: SymbolCard;
  idioms: CompositeIdiomCard[];
} {
  const cleanTok = tokenText.trim();
  const symbol = SYMBOL_DICTIONARY.find((s) => s.token === cleanTok || s.token === cleanTok.replace(/^\./, ""));
  const idioms: CompositeIdiomCard[] = [];
  if (/\.get\([^,]+,\s*0\)\s*\+\s*1/.test(lineText)) {
    const c = COMPOSITE_IDIOMS.find((x) => x.id === "dict-get-counter");
    if (c) idioms.push(c);
  }
  if (/enumerate\(/.test(lineText)) {
    const c = COMPOSITE_IDIOMS.find((x) => x.id === "for-enumerate");
    if (c) idioms.push(c);
  }
  if (/if\s+\w+\s+in\s+\w+\s*:/.test(lineText) || /\.get\(/.test(lineText)) {
    const c = COMPOSITE_IDIOMS.find((x) => x.id === "dict-lookup-zero-trap");
    if (c) idioms.push(c);
  }
  if (/\[[^\]]*:[^\]]*:[^\]]*\]/.test(lineText)) {
    const c = COMPOSITE_IDIOMS.find((x) => x.id === "slice-step");
    if (c) idioms.push(c);
  }
  return { ...(symbol ? { symbol } : {}), idioms };
}
