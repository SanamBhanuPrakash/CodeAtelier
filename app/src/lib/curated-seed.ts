import type { WorkbenchProblem } from "./schemas";
import { ADVANCED_PATTERN_PROBLEMS } from "./advanced-patterns-seed";
import { EXTENDED_PATTERN_PROBLEMS } from "./extended-patterns-seed";

const CORE_STAGE1_PROBLEMS: WorkbenchProblem[] = [
  {
    id: "two-sum-index-lookup",
    title: "Target Pair Index Lookup",
    sourceRef: "Classic Pattern: Complement Map (Ref #1)",
    patternTag: "Arrays & Hashing I",
    difficulty: "easy",
    mode: "function",
    entryFunction: "two_sum",
    oracleMode: "unordered_multiset",
    rawStatement:
      "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input would have exactly one solution, and you may not use the same element twice. You can return the answer in any order.",
    statement: {
      original:
        "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. Assume exactly one valid pair exists, and you may not reuse the same index twice.",
      plain:
        "You get a list of numbers and a target total. Find the two DIFFERENT slot positions whose numbers add up to the target, and return those two positions.",
      story:
        "Imagine lockers numbered 0, 1, 2... each holding one price tag. Walk down the row once with a notebook (`seen`): before storing each locker's tag and slot number in your notebook, check if its missing partner (`target - price`) was already written down earlier.",
      breaks:
        "A real paper notebook takes longer to scan as it grows, whereas Python's dictionary (`seen`) jumps directly to `target - price` in one instant hash lookup—AND unlike human memory, slot `0` is falsy if checked carelessly with `if seen.get(need):`.",
    },
    asked: {
      inputShape: "nums: list[int], target: int",
      outputShape: "list[int] of length 2 (slot indices, any order)",
      hiddenRules: [
        {
          id: "rule-indices",
          clause: "return indices, not values",
          highlightExampleTokens: ["[0, 1]", "2", "7"],
          plainExplain: "Output the 0-based positions `[0, 1]`, NOT the numbers `[2, 7]`.",
          storyExplain: "Give the locker numbers `[0, 1]`, not the dollar tags `[2, 7]` inside them.",
        },
        {
          id: "rule-no-reuse",
          clause: "cannot use the same element twice",
          highlightExampleTokens: ["[3, 2, 4]", "6", "[0, 0]"],
          plainExplain: "Index `0` (`3`) cannot pair with index `0` (`3`) to make `6`—must use `[1, 2]` (`2 + 4`).",
          storyExplain: "Locker 0 cannot shake hands with itself! You need two separate lockers.",
        },
        {
          id: "rule-duplicates-ok",
          clause: "duplicate values at different slots ARE allowed",
          highlightExampleTokens: ["[3, 3]", "6", "[0, 1]"],
          plainExplain: "If `3` appears at slot `0` AND slot `1`, `[0, 1]` is valid (two distinct indices).",
          storyExplain: "Two twin lockers each holding a `3` card CAN pair up because they have different locker numbers (`0` and `1`).",
        },
      ],
      glossaryWords: ["indices", "same element twice"],
    },
    starterCode: `def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, num in enumerate(nums):
        need = target - num
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []
`,
    userCode: `def two_sum(nums: list[int], target: int) -> list[int]:
    seen = {}
    for i, num in enumerate(nums):
        need = target - num
        # Try changing something or trace each step!
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []
`,
    examples: [
      {
        id: "ex-1",
        label: "Basic pair at start",
        input: [{ __pyType: "list", items: [2, 7, 11, 15] }, 9],
        expected: { __pyType: "list", items: [0, 1] },
        explanationPlain: "nums[0] (2) + nums[1] (7) == 9 -> positions [0, 1].",
      },
      {
        id: "ex-2",
        label: "Half-of-target trap",
        input: [{ __pyType: "list", items: [3, 2, 4] }, 6],
        expected: { __pyType: "list", items: [1, 2] },
        explanationPlain: "Cannot reuse index 0 twice (`3+3`); uses slots 1 and 2 (`2+4`).",
      },
      {
        id: "ex-3",
        label: "Duplicate values at distinct indices",
        input: [{ __pyType: "list", items: [3, 3] }, 6],
        expected: { __pyType: "list", items: [0, 1] },
        explanationPlain: "Slot 0 and slot 1 are distinct lockers holding 3.",
      },
    ],
    hiddenTests: [
      {
        id: "hid-neg",
        label: "Negative numbers & zero",
        input: [{ __pyType: "list", items: [-3, 4, 3, 90] }, 0],
        expected: { __pyType: "list", items: [0, 2] },
      },
      {
        id: "hid-late",
        label: "Pair at end of list",
        input: [{ __pyType: "list", items: [1, 5, 8, 12, 7] }, 19],
        expected: { __pyType: "list", items: [3, 4] },
      },
      {
        id: "hid-zero-idx",
        label: "Index 0 lookup trap (falsy 0)",
        input: [{ __pyType: "list", items: [5, 1, 9, 4] }, 9],
        expected: { __pyType: "list", items: [0, 3] },
      },
    ],
    unseenDay3Tests: [
      {
        id: "d3-1",
        label: "Day-3 Unseen: negatives + duplicates",
        input: [{ __pyType: "list", items: [-5, 2, -5, 10] }, -10],
        expected: { __pyType: "list", items: [0, 2] },
      },
      {
        id: "d3-2",
        label: "Day-3 Unseen: zero + positive",
        input: [{ __pyType: "list", items: [0, 7, 11, 0] }, 0],
        expected: { __pyType: "list", items: [0, 3] },
      },
    ],
    chaffs: [
      {
        id: "chaff-values",
        name: "Robot A (Values-Not-Indices)",
        misconceptionSummary: "Returns the two values `[num1, num2]` instead of their indices.",
        buggyPython: `def two_sum(nums, target):
    seen = set()
    for x in nums:
        if target - x in seen:
            return [target - x, x]
        seen.add(x)
    return []`,
        whyCaughtPlain: "Caught! Robot A returned the numbers themselves instead of their 0-based positions.",
        whyCaughtStory: "Caught! Robot A handed back the dollar price tags instead of the locker numbers.",
        violatedRuleId: "rule-indices",
      },
      {
        id: "chaff-reuse",
        name: "Robot B (Same-Index Self-Pair)",
        misconceptionSummary: "Inserts `nums[i]` into `seen` BEFORE checking, letting an index pair with itself (`[0, 0]`).",
        buggyPython: `def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        seen[x] = i
        if target - x in seen:
            return [seen[target - x], i]
    return []`,
        whyCaughtPlain: "Caught! Checking after saving `seen[x] = i` allows `nums[0] = 3` to match itself when `target = 6`.",
        whyCaughtStory: "Caught! Robot B wrote locker 0 into the notebook and immediately shook hands with itself.",
        violatedRuleId: "rule-no-reuse",
      },
      {
        id: "chaff-falsy-zero",
        name: "Robot C (Truthy-Zero Bug)",
        misconceptionSummary: "Uses `if seen.get(need):` which treats stored index `0` as False!",
        buggyPython: `def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        if seen.get(target - x):
            return [seen[target - x], i]
        seen[x] = i
    return []`,
        whyCaughtPlain: "Caught! When the needed partner sits at index `0`, `seen.get(...)` returns `0` which `if` skips as falsy.",
        whyCaughtStory: "Caught! Robot C looked in locker 0, saw the label '0', and thought 'zero means empty!'",
        violatedRuleId: "rule-duplicates-ok",
      },
    ],
    solutions: [
      {
        level: "brute",
        cleanCode: `def two_sum(nums: list[int], target: int) -> list[int]:
    n = len(nums)
    for i in range(n):
        for j in range(i + 1, n):
            if nums[i] + nums[j] == target:
                return [i, j]
    return []`,
        subgoals: [
          {
            label: "1. Pick first index i",
            startLine: 3,
            endLine: 3,
            plainWhy: "Fix the left item of the pair.",
            storyWhy: "Stand at locker i.",
          },
          {
            label: "2. Scan later indices j > i",
            startLine: 4,
            endLine: 6,
            plainWhy: "Starting at `i + 1` avoids reusing `i` or re-checking earlier pairs.",
            storyWhy: "Check every locker to the right so you never pair with yourself.",
          },
        ],
        complexity: {
          time: "O(n^2)",
          space: "O(1)",
          plain: "Nested loop compares all pairs; simple but quadratic as the list grows.",
          story: "For every locker, you walk down the entire rest of the hallway again.",
        },
      },
      {
        level: "best",
        cleanCode: `def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, num in enumerate(nums):
        need = target - num
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []`,
        subgoals: [
          {
            label: "1. Create empty lookup map",
            startLine: 2,
            endLine: 2,
            plainWhy: "Store `{value: index}` for numbers visited so far.",
            storyWhy: "Open an empty notebook mapping price -> locker number.",
          },
          {
            label: "2. Compute partner & check BEFORE insert",
            startLine: 4,
            endLine: 6,
            plainWhy: "Checking `need in seen` before inserting guarantees `i` never pairs with itself and handles index `0` safely.",
            storyWhy: "Look in the notebook first so locker `i` only pairs with earlier lockers.",
          },
          {
            label: "3. Record current value -> index",
            startLine: 7,
            endLine: 7,
            plainWhy: "Save this item for future numbers to match against.",
            storyWhy: "Write down this locker's price and number before moving on.",
          },
        ],
        complexity: {
          time: "O(n)",
          space: "O(n)",
          plain: "Single pass with constant-time dictionary lookups; trades linear extra memory for linear speed.",
          story: "One single walk down the hallway using a fast notebook.",
        },
      },
    ],
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  },
  {
    id: "valid-anagram-counts",
    title: "Exact Letter Inventory Match",
    sourceRef: "Classic Pattern: Frequency Map (Ref #242)",
    patternTag: "Arrays & Hashing II",
    difficulty: "easy",
    mode: "function",
    entryFunction: "is_anagram",
    oracleMode: "exact",
    rawStatement:
      "Given two strings s and t, return True if t is an anagram of s, and False otherwise. An anagram uses all the original letters exactly once.",
    statement: {
      original: "Given two strings s and t, return True if t is an anagram of s, and False otherwise.",
      plain: "Check whether strings `s` and `t` have the exact same letters with the exact same counts (order does not matter).",
      story: "Count how many Scrabble tiles of each letter are in bag `s`, then check whether bag `t` has the exact same tile inventory.",
      breaks: "Counting ignores letter order—if a word is shifted rather than scrambled, tile inventory alone does not tell you how far each letter moved.",
    },
    asked: {
      inputShape: "s: str, t: str",
      outputShape: "bool (`True` or `False`)",
      hiddenRules: [
        {
          id: "rule-counts-match",
          clause: "same letter counts, not just same unique letters",
          highlightExampleTokens: ["'aacc'", "'ccac'", "False"],
          plainExplain: "`'aacc'` and `'ccac'` share the set `{'a', 'c'}`, yet `'a'` appears twice in `s` vs once in `t` -> `False`.",
          storyExplain: "Having the same letter types is not enough—you need the exact same tile count for each letter.",
        },
        {
          id: "rule-length",
          clause: "lengths must match",
          highlightExampleTokens: ["'ab'", "'a'", "False"],
          plainExplain: "Different string lengths can never be anagrams.",
          storyExplain: "Two bags with a different total number of tiles can never match.",
        },
      ],
      glossaryWords: ["anagram"],
    },
    starterCode: `def is_anagram(s: str, t: str) -> bool:
    if len(s) != len(t):
        return False
    counts: dict[str, int] = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    for ch in t:
        counts[ch] = counts.get(ch, 0) - 1
        if counts[ch] < 0:
            return False
    return True
`,
    userCode: `def is_anagram(s: str, t: str) -> bool:
    if len(s) != len(t):
        return False
    counts = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    for ch in t:
        counts[ch] = counts.get(ch, 0) - 1
        if counts[ch] < 0:
            return False
    return True
`,
    examples: [
      { id: "an-1", label: "Valid rearrangement", input: ["anagram", "nagaram"], expected: true },
      { id: "an-2", label: "Mismatched counts", input: ["aacc", "ccac"], expected: false },
    ],
    hiddenTests: [
      { id: "an-h1", label: "Empty strings", input: ["", ""], expected: true },
      { id: "an-h2", label: "Different lengths", input: ["ab", "a"], expected: false },
      { id: "an-h3", label: "Same unique set, wrong counts", input: ["aaab", "abbb"], expected: false },
    ],
    unseenDay3Tests: [
      { id: "an-d3", label: "Day-3 Unseen: repeated pairs", input: ["listen", "silent"], expected: true },
      { id: "an-d3-2", label: "Day-3 Unseen: count mismatch", input: ["abbc", "aabc"], expected: false },
    ],
    chaffs: [
      {
        id: "chaff-set-only",
        name: "Robot A (Set-Only Bug)",
        misconceptionSummary: "Compares `set(s) == set(t)`, ignoring duplicate letter counts!",
        buggyPython: `def is_anagram(s, t):
    return len(s) == len(t) and set(s) == set(t)`,
        whyCaughtPlain: "Caught! `set('aacc') == set('ccac')`, yet their letter counts differ.",
        whyCaughtStory: "Caught! Robot A checked only which letters exist, not how many tiles of each letter you have.",
        violatedRuleId: "rule-counts-match",
      },
      {
        id: "chaff-no-len",
        name: "Robot B (Subset Bug)",
        misconceptionSummary: "Checks only that every char of `s` appears in `t` without checking length or counts.",
        buggyPython: `def is_anagram(s, t):
    for ch in s:
        if ch not in t:
            return False
    return True`,
        whyCaughtPlain: "Caught! `'ab'` and `'a'` fail length parity, or `'aab'` vs `'ab'` misses count balance.",
        whyCaughtStory: "Caught! Robot B never checked whether bag `t` had extra leftover tiles.",
        violatedRuleId: "rule-length",
      },
    ],
    solutions: [
      {
        level: "best",
        cleanCode: `def is_anagram(s: str, t: str) -> bool:
    if len(s) != len(t):
        return False
    counts: dict[str, int] = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    for ch in t:
        counts[ch] = counts.get(ch, 0) - 1
        if counts[ch] < 0:
            return False
    return True`,
        subgoals: [
          { label: "1. Early exit on length mismatch", startLine: 2, endLine: 3, plainWhy: "Different lengths cannot share total counts.", storyWhy: "Count total tiles first." },
          { label: "2. Count characters in s", startLine: 4, endLine: 6, plainWhy: "Tally frequencies using `.get(ch, 0) + 1`.", storyWhy: "Fill letter jars from bag `s`." },
          { label: "3. Spend tallies against t", startLine: 7, endLine: 11, plainWhy: "If any count dips below zero, `t` had a letter `s` lacked.", storyWhy: "Take tiles back out for `t`; if any jar goes negative, fail immediately." },
        ],
        complexity: { time: "O(n)", space: "O(k)", plain: "Linear time; space bounded by unique characters.", story: "Walk each word once." },
      },
    ],
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  },
  {
    id: "longest-unique-window",
    title: "Longest Unique Run Window",
    sourceRef: "Classic Pattern: Variable Sliding Window (Ref #3)",
    patternTag: "Sliding Window",
    difficulty: "medium",
    mode: "function",
    entryFunction: "longest_unique",
    oracleMode: "exact",
    rawStatement:
      "Given a string s, find the length of the longest substring without duplicate characters.",
    statement: {
      original: "Given a string s, find the length of the longest substring without duplicate characters.",
      plain: "Find the length of the longest unbroken slice of `s` where every character appears at most once.",
      story: "Stretch a rubber band (`left` to `right`) over letters on a rail. Whenever the right end touches a repeat already inside the band, slide `left` past the earlier copy—never backward!",
      breaks: "Sliding `left` requires storing each letter's last index and taking `max(left, last[ch] + 1)`, because stale indices outside the current band must never pull `left` backward.",
    },
    asked: {
      inputShape: "s: str",
      outputShape: "int (length of longest contiguous unique substring)",
      hiddenRules: [
        {
          id: "rule-substring",
          clause: "contiguous substring, not subsequence",
          highlightExampleTokens: ["'pwwkew'", "3", "'pwke'"],
          plainExplain: "`'wke'` (length 3) is contiguous; `'pwke'` skips a `w` so it is NOT a substring.",
          storyExplain: "No skipping characters—the band must stay one solid piece.",
        },
        {
          id: "rule-no-backtrack",
          clause: "left pointer must never jump backward",
          highlightExampleTokens: ["'abba'", "2"],
          plainExplain: "On `'abba'`, the second `'a'` sees `last['a'] = 0`, which is already behind `left = 2`.",
          storyExplain: "Once the left clip moved past `'b'`, old memories of `'a'` at index `0` cannot pull it left again.",
        },
      ],
      glossaryWords: ["substring", "contiguous"],
    },
    starterCode: `def longest_unique(s: str) -> int:
    last_seen: dict[str, int] = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen:
            left = max(left, last_seen[ch] + 1)
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best
`,
    userCode: `def longest_unique(s: str) -> int:
    last_seen = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen:
            left = max(left, last_seen[ch] + 1)
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best
`,
    examples: [
      { id: "sw-1", label: "Standard repeat", input: ["abcabcbb"], expected: 3 },
      { id: "sw-2", label: "Palindrome trap 'abba'", input: ["abba"], expected: 2 },
    ],
    hiddenTests: [
      { id: "sw-h1", label: "Empty string", input: [""], expected: 0 },
      { id: "sw-h2", label: "Substring vs subsequence 'pwwkew'", input: ["pwwkew"], expected: 3 },
      { id: "sw-h3", label: "All same chars", input: ["bbbb"], expected: 1 },
    ],
    unseenDay3Tests: [
      { id: "sw-d3", label: "Day-3 Unseen: nested repeats", input: ["dvdf"], expected: 3 },
      { id: "sw-d3-2", label: "Day-3 Unseen: left clamp trap", input: ["tmmzuxt"], expected: 5 },
    ],
    chaffs: [
      {
        id: "chaff-left-backtrack",
        name: "Robot A (Backward-Jump Bug)",
        misconceptionSummary: "Sets `left = last_seen[ch] + 1` without `max(left, ...)`, pulling `left` backward on `'abba'`!",
        buggyPython: `def longest_unique(s):
    last_seen = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen:
            left = last_seen[ch] + 1
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best`,
        whyCaughtPlain: "Caught! On `'abba'`, `left` jumped backward to index `1` on the second `'a'`, counting duplicate `'bb'` inside the window!",
        whyCaughtStory: "Caught! Robot A dragged the left clip backward into old `'bb'` duplicates!",
        violatedRuleId: "rule-no-backtrack",
      },
      {
        id: "chaff-reset-right",
        name: "Robot B (Full-Reset Bug)",
        misconceptionSummary: "Resets window completely to `right` (`dvdf` gives `2` instead of `3`).",
        buggyPython: `def longest_unique(s):
    seen = set()
    best = 0
    for ch in s:
        if ch in seen:
            seen.clear()
        seen.add(ch)
        best = max(best, len(seen))
    return best`,
        whyCaughtPlain: "Caught! On `'dvdf'`, clearing the whole window drops `'v'` when the second `'d'` arrives, missing `'vdf'` (length 3).",
        whyCaughtStory: "Caught! Robot B threw away the whole window instead of keeping the non-repeating tail.",
        violatedRuleId: "rule-substring",
      },
    ],
    solutions: [
      {
        level: "best",
        cleanCode: `def longest_unique(s: str) -> int:
    last_seen: dict[str, int] = {}
    left = 0
    best = 0
    for right, ch in enumerate(s):
        if ch in last_seen:
            left = max(left, last_seen[ch] + 1)
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best`,
        subgoals: [
          { label: "1. Track last index + left clip", startLine: 2, endLine: 4, plainWhy: "Maintain window boundaries and latest character positions.", storyWhy: "Set up notebook + left clip." },
          { label: "2. Advance left monotonically", startLine: 6, endLine: 7, plainWhy: "`max(left, ...)` prevents stale characters outside the window from moving `left` backward.", storyWhy: "Slide left clip right past duplicates—never backward." },
          { label: "3. Record index & max width", startLine: 8, endLine: 9, plainWhy: "Update best span `(right - left + 1)`.", storyWhy: "Measure the longest stretch." },
        ],
        complexity: { time: "O(n)", space: "O(k)", plain: "Each character processed once.", story: "One sweep forward." },
      },
    ],
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  },
  {
    id: "input-replay-concept-demo",
    title: "Interactive Input & Replay Lab",
    sourceRef: "Concept 4 + ADR-014 Determinism Demo",
    patternTag: "Foundations (Input / Loop)",
    difficulty: "easy",
    mode: "script",
    oracleMode: "exact",
    rawStatement:
      "Demonstrates deterministic Python execution with blocking `input()`, `random`, and `time.sleep()`—running identically across Chrome, Firefox, and Safari without SharedArrayBuffer.",
    statement: {
      original: "Read two inputs from stdin and compute their sum alongside deterministic pseudo-random feedback.",
      plain: "Try running a script that asks for interactive `input()`—the sandbox pauses cleanly, prompts you, and replays deterministically.",
      story: "Think of a ticket counter that pauses cleanly to ask your name, then replays from the start with your ticket stamped so randomness and timers stay identical.",
      breaks: "Side effects outside Python's sandboxed virtual filesystem do not persist across replays.",
    },
    starterCode: `import random, time

secret = random.randint(1, 5)
name = input("Your name: ")
guess = int(input("Pick a number 1-5: "))
time.sleep(0.5)
if guess == secret:
    print(f"Nice {name}! Secret was {secret}.")
else:
    print(f"Hi {name}, you picked {guess}; secret was {secret}.")
`,
    userCode: `import random, time

secret = random.randint(1, 5)
name = input("Your name: ")
guess = int(input("Pick a number 1-5: "))
time.sleep(0.5)
if guess == secret:
    print(f"Nice {name}! Secret was {secret}.")
else:
    print(f"Hi {name}, you picked {guess}; secret was {secret}.")
`,
    examples: [],
    hiddenTests: [],
    unseenDay3Tests: [],
    chaffs: [],
    solutions: [],
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  },
];

export const CURATED_SEED_PROBLEMS: WorkbenchProblem[] = [
  ...CORE_STAGE1_PROBLEMS,
  ...EXTENDED_PATTERN_PROBLEMS,
  ...ADVANCED_PATTERN_PROBLEMS,
];

export function getCuratedProblemById(id: string): WorkbenchProblem | undefined {
  return CURATED_SEED_PROBLEMS.find((p) => p.id === id);
}

export function getDefaultCuratedProblem(): WorkbenchProblem {
  return CURATED_SEED_PROBLEMS[0]!;
}
