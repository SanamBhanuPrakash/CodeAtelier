import type {
  ChaffRobotSchema,
  HiddenRuleSchema,
  TaggedPyValue,
  TestCaseSchema,
  WorkbenchProblem,
} from "./schemas";
import type { z } from "zod";

type HiddenRule = z.infer<typeof HiddenRuleSchema>;
type ChaffRobot = z.infer<typeof ChaffRobotSchema>;
type TestCase = z.infer<typeof TestCaseSchema>;

interface AdvancedProblemDef {
  id: string;
  title: string;
  patternTag: string;
  difficulty: "easy" | "medium" | "hard";
  oracleMode?: "exact" | "unordered_multiset" | "unordered_nested" | "float_close" | undefined;
  entryFunction: string;
  starterCode: string;
  wheatSolution: string;
  bruteSolution?: { code: string; time: string; space: string; note: string } | undefined;
  inputShape: string;
  outputShape: string;
  original: string;
  plain: string;
  story: string;
  breaks: string;
  hiddenRules: HiddenRule[];
  chaffs: ChaffRobot[];
  examples: TestCase[];
  hiddenTests: TestCase[];
  unseenDay3Tests: TestCase[];
  timeComplexity: string;
  spaceComplexity: string;
}

const L = (items: TaggedPyValue[]): TaggedPyValue => ({ __pyType: "list", items });

function buildAdvProblem(d: AdvancedProblemDef): WorkbenchProblem {
  const lineCount = Math.max(2, d.wheatSolution.split(/\r?\n/).length);
  const solutions: WorkbenchProblem["solutions"] = [];

  if (d.bruteSolution) {
    solutions.push({
      level: "brute",
      cleanCode: d.bruteSolution.code,
      subgoals: [
        {
          label: "Brute Force Baseline",
          startLine: 1,
          endLine: Math.max(2, d.bruteSolution.code.split(/\r?\n/).length),
          plainWhy: d.bruteSolution.note,
          storyWhy: d.bruteSolution.note,
        },
      ],
      complexity: {
        time: d.bruteSolution.time,
        space: d.bruteSolution.space,
        plain: d.bruteSolution.note,
        story: d.bruteSolution.note,
      },
    });
  }

  solutions.push({
    level: "best",
    cleanCode: d.wheatSolution,
    subgoals: [
      {
        label: `Optimal ${d.patternTag} Pass`,
        startLine: 1,
        endLine: lineCount,
        plainWhy: d.plain,
        storyWhy: d.story,
      },
    ],
    complexity: {
      time: d.timeComplexity,
      space: d.spaceComplexity,
      plain: d.plain,
      story: d.story,
    },
  });

  return {
    id: d.id,
    title: d.title,
    sourceRef: `CodeAtelier Mastery · ${d.patternTag}`,
    patternTag: d.patternTag,
    difficulty: d.difficulty,
    mode: "function",
    entryFunction: d.entryFunction,
    oracleMode: d.oracleMode ?? "exact",
    rawStatement: d.original,
    starterCode: d.starterCode,
    userCode: d.starterCode,
    statement: {
      original: d.original,
      plain: d.plain,
      story: d.story,
      breaks: d.breaks,
    },
    asked: {
      inputShape: d.inputShape,
      outputShape: d.outputShape,
      hiddenRules: d.hiddenRules,
      glossaryWords: [],
    },
    chaffs: d.chaffs,
    examples: d.examples,
    hiddenTests: d.hiddenTests,
    unseenDay3Tests: d.unseenDay3Tests,
    solutions,
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  };
}

export const ADVANCED_PATTERN_PROBLEMS: WorkbenchProblem[] = [
  buildAdvProblem({
    id: "contains-duplicate-check",
    title: "Detect Duplicate Values",
    patternTag: "Arrays & Hashing I",
    difficulty: "easy",
    entryFunction: "has_duplicate",
    starterCode: `def has_duplicate(nums: list[int]) -> bool:
    seen = set()
    for val in nums:
        if val in seen:
            return True
        seen.add(val)
    return False
`,
    wheatSolution: `def has_duplicate(nums: list[int]) -> bool:
    seen = set()
    for val in nums:
        if val in seen:
            return True
        seen.add(val)
    return False
`,
    bruteSolution: {
      code: `def has_duplicate(nums: list[int]) -> bool:
    for i in range(len(nums)):
        for j in range(i + 1, len(nums)):
            if nums[i] == nums[j]:
                return True
    return False`,
      time: "O(n^2)",
      space: "O(1)",
      note: "Compares every distinct index pair; nested loops stall at large n.",
    },
    inputShape: "`nums: list[int]`",
    outputShape: "`bool` (`True` if any number appears 2+ times)",
    original: "Given an integer array `nums`, return `True` if any value appears at least twice, else `False`.",
    plain: "Insert items one-by-one into a hash set and short-circuit immediately on collision.",
    story: "Stamp each guest onto your clipboard at the door; if a name is already stamped, ring the duplicate bell immediately.",
    breaks: "Hash sets require extra O(n) RAM; if memory is locked to O(1) and mutation is permitted, sort first instead.",
    hiddenRules: [
      {
        id: "dup-short-circuit",
        clause: "return True immediately when colliding with prior elements",
        highlightExampleTokens: ["val in seen", "True"],
        plainExplain: "Checking set membership takes O(1) average per element.",
        storyExplain: "Don't count everything first—buzz as soon as the second copy walks in.",
      },
    ],
    chaffs: [
      {
        id: "dup-adjacent-only",
        name: "Robot A (Adjacent-Only Bug)",
        misconceptionSummary: "Checks only `nums[i] == nums[i-1]` on an unsorted array.",
        buggyPython: `def has_duplicate(nums):
    for i in range(1, len(nums)):
        if nums[i] == nums[i - 1]:
            return True
    return False`,
        whyCaughtPlain: "Misses separated duplicates like `[1, 2, 3, 1]`.",
        whyCaughtStory: "Only notices identical twins standing side-by-side.",
        violatedRuleId: "dup-short-circuit",
      },
      {
        id: "dup-last-index-skip",
        name: "Robot B (Skips Tail Element)",
        misconceptionSummary: "Stops loop at `len(nums) - 1`, missing final duplicate.",
        buggyPython: `def has_duplicate(nums):
    seen = set()
    for i in range(max(0, len(nums) - 1)):
        if nums[i] in seen: return True
        seen.add(nums[i])
    return False`,
        whyCaughtPlain: "Misses duplicate appearing only at the very last index.",
        whyCaughtStory: "Stopped checking right before the last guest.",
        violatedRuleId: "dup-short-circuit",
      },
    ],
    examples: [
      { id: "cd-1", input: [L([1, 2, 3, 1])], expected: true, label: "Separated duplicate" },
      { id: "cd-2", input: [L([1, 2, 3, 4])], expected: false, label: "All unique" },
    ],
    hiddenTests: [
      { id: "cd-h1", input: [L([])], expected: false, label: "Empty array" },
      { id: "cd-h2", input: [L([-5, 0, -5])], expected: true, label: "Negative duplicate" },
    ],
    unseenDay3Tests: [
      { id: "cd-u1", input: [L([9])], expected: false, label: "Single item" },
      { id: "cd-u2", input: [L([4, 5, 6, 4])], expected: true, label: "Tail duplicate" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "group-anagrams-buckets",
    title: "Group Anagram Families",
    patternTag: "Arrays & Hashing I",
    difficulty: "medium",
    oracleMode: "unordered_nested",
    entryFunction: "group_anagrams",
    starterCode: `def group_anagrams(strs: list[str]) -> list[list[str]]:
    buckets: dict[str, list[str]] = {}
    for word in strs:
        sig = "".join(sorted(word))
        if sig not in buckets:
            buckets[sig] = []
        buckets[sig].append(word)
    return list(buckets.values())
`,
    wheatSolution: `def group_anagrams(strs: list[str]) -> list[list[str]]:
    buckets: dict[str, list[str]] = {}
    for word in strs:
        sig = "".join(sorted(word))
        if sig not in buckets:
            buckets[sig] = []
        buckets[sig].append(word)
    return list(buckets.values())
`,
    inputShape: "`strs: list[str]` lowercase words",
    outputShape: "`list[list[str]]` anagram groups in any order",
    original: "Given an array of strings `strs`, group all anagrams together into sublists and return them in any order.",
    plain: "Map every word to its sorted canonical signature key inside a dict, appending original words to shared buckets.",
    story: "Sort each Scrabble tray alphabetically so `'eat'`, `'tea'`, and `'ate'` all file into drawer `'aet'`.",
    breaks: "Notice the key `'aet'` guarantees invariant equivalence without comparing pairs letter-by-letter.",
    hiddenRules: [
      {
        id: "ga-canonical-key",
        clause: "use sorted string as immutable dict key while keeping original strings as values",
        highlightExampleTokens: ["sorted(word)", "buckets[sig].append(word)"],
        plainExplain: "Sorted strings turn variable anagrams into identical O(1) dictionary keys.",
        storyExplain: "File the original word into the sorted-tag drawer—never overwrite the original spelling.",
      },
    ],
    chaffs: [
      {
        id: "ga-len-only",
        name: "Robot A (Length-Only Grouping)",
        misconceptionSummary: "Groups by `len(word)` instead of letter frequencies.",
        buggyPython: `def group_anagrams(strs):
    g = {}
    for w in strs:
        g.setdefault(len(w), []).append(w)
    return list(g.values())`,
        whyCaughtPlain: "Merges `'bat'` and `'tan'` into one group simply because both have length 3.",
        whyCaughtStory: "Puts every 3-letter word in one bin regardless of letters.",
        violatedRuleId: "ga-canonical-key",
      },
      {
        id: "ga-set-dedup",
        name: "Robot B (Unique Set Key Bug)",
        misconceptionSummary: "Uses `frozenset(word)` collapsing `'aab'` and `'abb'` together.",
        buggyPython: `def group_anagrams(strs):
    g = {}
    for w in strs:
        k = "".join(sorted(set(w)))
        g.setdefault(k, []).append(w)
    return list(g.values())`,
        whyCaughtPlain: "Merges `'aab'` and `'abb'` even though their letter counts differ.",
        whyCaughtStory: "Used letter types without counting repeated tiles.",
        violatedRuleId: "ga-canonical-key",
      },
    ],
    examples: [
      {
        id: "ga-1",
        input: [L(["eat", "tea", "tan", "ate", "nat", "bat"])],
        expected: L([L(["eat", "tea", "ate"]), L(["tan", "nat"]), L(["bat"])]),
        label: "Three anagram families",
      },
    ],
    hiddenTests: [
      { id: "ga-h1", input: [L([""])], expected: L([L([""])]), label: "Single empty string" },
      { id: "ga-h2", input: [L(["ab", "ba", "abc"])], expected: L([L(["ab", "ba"]), L(["abc"])]), label: "Mixed lengths" },
    ],
    unseenDay3Tests: [
      { id: "ga-u1", input: [L(["cab", "tin", "pew", "duh", "ill", "may", "buy", "bar", "max", "doc"])], expected: L([L(["cab"]), L(["tin"]), L(["pew"]), L(["duh"]), L(["ill"]), L(["may"]), L(["buy"]), L(["bar"]), L(["max"]), L(["doc"])]), label: "All distinct words" },
      { id: "ga-u2", input: [L(["aab", "aba", "abb"])], expected: L([L(["aab", "aba"]), L(["abb"])]), label: "Different letter multiplicity" },
    ],
    timeComplexity: "O(N * K log K)",
    spaceComplexity: "O(N * K)",
  }),

  buildAdvProblem({
    id: "container-most-water",
    title: "Max Water Reservoir",
    patternTag: "Two Pointers",
    difficulty: "medium",
    entryFunction: "max_water_area",
    starterCode: `def max_water_area(heights: list[int]) -> int:
    l, r = 0, len(heights) - 1
    best = 0
    while l < r:
        area = (r - l) * min(heights[l], heights[r])
        best = max(best, area)
        if heights[l] < heights[r]:
            l += 1
        else:
            r -= 1
    return best
`,
    wheatSolution: `def max_water_area(heights: list[int]) -> int:
    l, r = 0, len(heights) - 1
    best = 0
    while l < r:
        best = max(best, (r - l) * min(heights[l], heights[r]))
        if heights[l] < heights[r]:
            l += 1
        else:
            r -= 1
    return best
`,
    bruteSolution: {
      code: `def max_water_area(heights: list[int]) -> int:
    best = 0
    for i in range(len(heights)):
        for j in range(i + 1, len(heights)):
            best = max(best, (j - i) * min(heights[i], heights[j]))
    return best`,
      time: "O(n^2)",
      space: "O(1)",
      note: "Tries every pair of walls even when narrower gaps have shorter limiting sides.",
    },
    inputShape: "`heights: list[int]` vertical wall heights",
    outputShape: "`int` max trapped rectangular area",
    original: "Given non-negative `heights`, pick two lines that with the x-axis hold the most water `(r - l) * min(h[l], h[r])`.",
    plain: "Start calipers widest (`l=0, r=n-1`) and step inward only from the shorter limiting wall.",
    story: "Since the shorter wall sets the water ceiling, moving the taller wall can only shrink width without raising height.",
    breaks: "Does not track uneven basin floors between walls (that's Trapping Rain Water).",
    hiddenRules: [
      {
        id: "cmw-move-shorter",
        clause: "always advance the pointer pointing to the shorter wall",
        highlightExampleTokens: ["heights[l] < heights[r]", "l += 1", "r -= 1"],
        plainExplain: "Moving the taller wall inward can never exceed the shorter wall's bottleneck.",
        storyExplain: "Replace the leaky short plank first—replacing the tall plank leaves the puddle just as low.",
      },
    ],
    chaffs: [
      {
        id: "cmw-move-taller",
        name: "Robot A (Moves Taller Wall)",
        misconceptionSummary: "Moves whichever pointer has the LARGER height.",
        buggyPython: `def max_water_area(heights):
    l, r, best = 0, len(heights) - 1, 0
    while l < r:
        best = max(best, (r - l) * min(heights[l], heights[r]))
        if heights[l] > heights[r]:
            l += 1
        else:
            r -= 1
    return best`,
        whyCaughtPlain: "Abandons optimal interior tall pairs on `[1, 8, 6, 2, 5, 4, 8, 3, 7]`.",
        whyCaughtStory: "Walks away from strong tall walls while keeping weak short planks.",
        violatedRuleId: "cmw-move-shorter",
      },
      {
        id: "cmw-adjacent-only",
        name: "Robot B (Adjacent Pairs Only)",
        misconceptionSummary: "Only checks adjacent columns `(i, i+1)` instead of wide converging bounds.",
        buggyPython: `def max_water_area(heights):
    return max((min(heights[i], heights[i+1]) for i in range(len(heights)-1)), default=0)`,
        whyCaughtPlain: "Forces width `1` everywhere, returning `7` instead of `49`.",
        whyCaughtStory: "Only builds 1-foot-wide puddles instead of spanning across towers.",
        violatedRuleId: "cmw-move-shorter",
      },
    ],
    examples: [
      { id: "cw-1", input: [L([1, 8, 6, 2, 5, 4, 8, 3, 7])], expected: 49, label: "Classic 8-to-7 tank" },
    ],
    hiddenTests: [
      { id: "cw-h1", input: [L([1, 1])], expected: 1, label: "Two unit walls" },
      { id: "cw-h2", input: [L([4, 3, 2, 1, 4])], expected: 16, label: "Outer pair wins" },
    ],
    unseenDay3Tests: [
      { id: "cw-u1", input: [L([2, 3, 10, 5, 7, 8, 9])], expected: 36, label: "Asymmetric rising right" },
      { id: "cw-u2", input: [L([1, 2, 1])], expected: 2, label: "Outer 1-to-1 span" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "trapping-rain-water-hard",
    title: "Trapping Rain Water",
    patternTag: "Two Pointers",
    difficulty: "hard",
    entryFunction: "trap_rain_water",
    starterCode: `def trap_rain_water(height: list[int]) -> int:
    if not height:
        return 0
    l, r = 0, len(height) - 1
    left_max, right_max = height[l], height[r]
    water = 0
    while l < r:
        if left_max < right_max:
            l += 1
            left_max = max(left_max, height[l])
            water += left_max - height[l]
        else:
            r -= 1
            right_max = max(right_max, height[r])
            water += right_max - height[r]
    return water
`,
    wheatSolution: `def trap_rain_water(height: list[int]) -> int:
    if not height:
        return 0
    l, r = 0, len(height) - 1
    left_max, right_max = height[l], height[r]
    water = 0
    while l < r:
        if left_max < right_max:
            l += 1
            left_max = max(left_max, height[l])
            water += left_max - height[l]
        else:
            r -= 1
            right_max = max(right_max, height[r])
            water += right_max - height[r]
    return water
`,
    bruteSolution: {
      code: `def trap_rain_water(height: list[int]) -> int:
    total = 0
    n = len(height)
    for i in range(n):
        lm = max(height[:i + 1])
        rm = max(height[i:])
        total += min(lm, rm) - height[i]
    return total`,
      time: "O(n^2)",
      space: "O(n)",
      note: "Re-scans prefix and suffix maximums cleanly per index (`O(n^2)`).",
    },
    inputShape: "`height: list[int]` elevation bars",
    outputShape: "`int` total trapped water units",
    original: "Given `n` non-negative integers representing an elevation map where width of each bar is 1, compute how much water it traps after raining.",
    plain: "Each column `i` traps `min(left_max, right_max) - height[i]`. Advancing the pointer with smaller running max resolves exact depth in O(1) space.",
    story: "Stand two water-level gauges on outer edges; whenever the left rim is lower than the right rim, the trapped depth just inside `l` depends purely on `left_max`.",
    breaks: "Notice why sliding `l` never needs exact knowledge of middle peaks: `right_max >= left_max` already proves right support exists!",
    hiddenRules: [
      {
        id: "trap-lower-rim",
        clause: "only commit column water on the side with strictly smaller max boundary",
        highlightExampleTokens: ["left_max < right_max", "left_max - height[l]"],
        plainExplain: "The minimum of left/right max determines trapped ceiling whenever one rim is guaranteed smaller.",
        storyExplain: "Don't guess the far wall if yours isn't lower.",
      },
    ],
    chaffs: [
      {
        id: "trap-global-ends",
        name: "Robot A (Ends-Only Min)",
        misconceptionSummary: "Uses `min(height[0], height[-1])` instead of monotonic running maxes.",
        buggyPython: `def trap_rain_water(height):
    if len(height) < 3:
        return 0
    cap = min(height[0], height[-1])
    return sum(max(0, cap - h) for h in height[1:-1])`,
        whyCaughtPlain: "Fails completely when outer edges are `0` around deep inner peaks like `[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]`.",
        whyCaughtStory: "Drains the valley down to sea level `0` ignoring mountains inside.",
        violatedRuleId: "trap-lower-rim",
      },
      {
        id: "trap-prefix-only",
        name: "Robot B (Ignores Right Boundary)",
        misconceptionSummary: "Subtracts running left max without bounding by right max.",
        buggyPython: `def trap_rain_water(height):
    lm, total = 0, 0
    for h in height:
        lm = max(lm, h)
        total += lm - h
    return total`,
        whyCaughtPlain: "Overflows off the open right downhill slope.",
        whyCaughtStory: "Built a dam on the left side and forgot to wall off the right edge.",
        violatedRuleId: "trap-lower-rim",
      },
    ],
    examples: [
      { id: "tr-1", input: [L([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1])], expected: 6, label: "Classic elevation valley" },
      { id: "tr-2", input: [L([4, 2, 0, 3, 2, 5])], expected: 9, label: "Deep center basin" },
    ],
    hiddenTests: [
      { id: "tr-h1", input: [L([])], expected: 0, label: "Empty map" },
      { id: "tr-h2", input: [L([1, 2, 3, 4])], expected: 0, label: "Monotonic uphill" },
    ],
    unseenDay3Tests: [
      { id: "tr-u1", input: [L([5, 0, 5])], expected: 5, label: "Single pit" },
      { id: "tr-u2", input: [L([3, 0, 2, 0, 4])], expected: 7, label: "Double stepped valley" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "best-time-stock-window",
    title: "Max Single-Trade Stock Profit",
    patternTag: "Sliding Window",
    difficulty: "easy",
    entryFunction: "max_stock_profit",
    starterCode: `def max_stock_profit(prices: list[int]) -> int:
    min_buy = float("inf")
    best = 0
    for p in prices:
        if p < min_buy:
            min_buy = p
        elif p - min_buy > best:
            best = p - min_buy
    return best
`,
    wheatSolution: `def max_stock_profit(prices: list[int]) -> int:
    if not prices:
        return 0
    min_buy = prices[0]
    best = 0
    for p in prices:
        if p < min_buy:
            min_buy = p
        elif p - min_buy > best:
            best = p - min_buy
    return best
`,
    inputShape: "`prices: list[int]` chronological daily quotes",
    outputShape: "`int` non-negative maximum profit",
    original: "Choose one buy day and a later sell day to maximize profit. Return `0` if no profitable trade exists.",
    plain: "Slide `min_buy` forward across new lows while testing `(price - min_buy)` on every day.",
    story: "Carry the cheapest purchase receipt you've seen so far; each day ask 'if I sold today, does it beat my record?'",
    breaks: "Never sell before buying—you cannot subtract global min after a peak.",
    hiddenRules: [
      {
        id: "stk-order",
        clause: "buy day must strictly precede sell day (no global max - min across reversed order)",
        highlightExampleTokens: ["min_buy = p", "p - min_buy"],
        plainExplain: "Always update `min_buy` left-to-right before comparing later sell prices.",
        storyExplain: "Time only ticks forward; yesterday's high cannot follow today's low.",
      },
    ],
    chaffs: [
      {
        id: "stk-global-diff",
        name: "Robot A (Time-Travel Bug)",
        misconceptionSummary: "Returns `max(prices) - min(prices)` ignoring chronological buy < sell.",
        buggyPython: `def max_stock_profit(prices):
    return max(prices) - min(prices) if prices else 0`,
        whyCaughtPlain: "Fails falling market `[7, 6, 4, 3, 1]` by returning `6` instead of `0`.",
        whyCaughtStory: "Bought on Friday at $1 and sold on Monday at $7 using a time machine.",
        violatedRuleId: "stk-order",
      },
      {
        id: "stk-adjacent-delta",
        name: "Robot B (Sum All Jumps)",
        misconceptionSummary: "Accumulates multiple trades instead of single optimal buy/sell window.",
        buggyPython: `def max_stock_profit(prices):
    return sum(max(0, prices[i] - prices[i-1]) for i in range(1, len(prices)))`,
        whyCaughtPlain: "Overcounts multi-trade rebounds on `[1, 4, 2, 6]` returning `7` instead of `5`.",
        whyCaughtStory: "Flipped stocks twice when spec strictly allowed one trade.",
        violatedRuleId: "stk-order",
      },
    ],
    examples: [
      { id: "bs-1", input: [L([7, 1, 5, 3, 6, 4])], expected: 5, label: "Buy at 1 sell at 6" },
      { id: "bs-2", input: [L([7, 6, 4, 3, 1])], expected: 0, label: "Decreasing prices" },
    ],
    hiddenTests: [
      { id: "bs-h1", input: [L([2, 4, 1])], expected: 2, label: "Late min after peak" },
    ],
    unseenDay3Tests: [
      { id: "bs-u1", input: [L([5])], expected: 0, label: "Single quote" },
      { id: "bs-u2", input: [L([1, 4, 2, 6])], expected: 5, label: "Single transaction peak" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "min-window-substring-hard",
    title: "Minimum Window Substring",
    patternTag: "Sliding Window",
    difficulty: "hard",
    entryFunction: "min_window_sub",
    starterCode: `def min_window_sub(s: str, t: str) -> str:
    if not t or not s or len(t) > len(s):
        return ""
    need: dict[str, int] = {}
    for ch in t:
        need[ch] = need.get(ch, 0) + 1
    window: dict[str, int] = {}
    have, required = 0, len(need)
    best_len, best_l, best_r = len(s) + 1, 0, -1
    l = 0
    for r, ch in enumerate(s):
        window[ch] = window.get(ch, 0) + 1
        if ch in need and window[ch] == need[ch]:
            have += 1
        while have == required:
            if (r - l + 1) < best_len:
                best_len = r - l + 1
                best_l, best_r = l, r
            drop = s[l]
            window[drop] -= 1
            if drop in need and window[drop] < need[drop]:
                have -= 1
            l += 1
    return "" if best_r < 0 else s[best_l:best_r + 1]
`,
    wheatSolution: `def min_window_sub(s: str, t: str) -> str:
    if not t or not s or len(t) > len(s):
        return ""
    need: dict[str, int] = {}
    for ch in t:
        need[ch] = need.get(ch, 0) + 1
    window: dict[str, int] = {}
    have, required = 0, len(need)
    best_len, best_l, best_r = len(s) + 1, 0, -1
    l = 0
    for r, ch in enumerate(s):
        window[ch] = window.get(ch, 0) + 1
        if ch in need and window[ch] == need[ch]:
            have += 1
        while have == required:
            if (r - l + 1) < best_len:
                best_len = r - l + 1
                best_l, best_r = l, r
            drop = s[l]
            window[drop] -= 1
            if drop in need and window[drop] < need[drop]:
                have -= 1
            l += 1
    return "" if best_r < 0 else s[best_l:best_r + 1]
`,
    inputShape: "`s: str`, `t: str`",
    outputShape: "`str` smallest contiguous slice of `s` containing every character of `t` with multiplicity",
    original: "Return the shortest substring of `s` containing every letter in `t` (including duplicate counts). Return `\"\"` if impossible.",
    plain: "Expand `r` until `have == required` distinct satisfied counts, then shrink `l` inside a `while` loop until validity breaks.",
    story: "Grow a rubber band rightward until all grocery items (with exact counts) fit inside, then cinch the left end tightest without losing a required item.",
    breaks: "Only increment `have` when `window[ch] == need[ch]` exact equality is crossed—not on extra surplus copies!",
    hiddenRules: [
      {
        id: "mws-multiplicity",
        clause: "respect duplicate counts in `t` (e.g. `t = 'AA'` requires two 'A's inside the window)",
        highlightExampleTokens: ["window[ch] == need[ch]", "window[drop] < need[drop]"],
        plainExplain: "Tracking `have == len(need)` increments only when exact multiplicity is first satisfied.",
        storyExplain: "One 'A' doesn't check off a shopping list asking for two 'A's.",
      },
    ],
    chaffs: [
      {
        id: "mws-set-dup-bug",
        name: "Robot A (Unique-Char Only Bug)",
        misconceptionSummary: "Treats `t` as a set ignoring duplicate character requirements (`t = 'AA'`).",
        buggyPython: `def min_window_sub(s, t):
    req = set(t)
    l, best = 0, ""
    counts = {}
    for r, ch in enumerate(s):
        counts[ch] = counts.get(ch, 0) + 1
        while req.issubset(counts.keys()):
            sub = s[l:r+1]
            if not best or len(sub) < len(best):
                best = sub
            counts[s[l]] -= 1
            if counts[s[l]] == 0:
                del counts[s[l]]
            l += 1
    return best`,
        whyCaughtPlain: "Returns `'A'` on `s='AA', t='AA'` instead of `'AA'`!",
        whyCaughtStory: "Returned 1 `'A'` when the recipe explicitly demanded two.",
        violatedRuleId: "mws-multiplicity",
      },
      {
        id: "mws-no-contract",
        name: "Robot B (No Left Shrink Bug)",
        misconceptionSummary: "Returns first right-endpoint slice `s[0:r+1]` without shrinking `l`.",
        buggyPython: `def min_window_sub(s, t):
    need = {}
    for c in t: need[c] = need.get(c, 0) + 1
    win, have = {}, 0
    for r, c in enumerate(s):
        win[c] = win.get(c, 0) + 1
        if c in need and win[c] == need[c]: have += 1
        if have == len(need): return s[:r+1]
    return ""`,
        whyCaughtPlain: "Fails `'ADOBECODEBANC', 'ABC'` by returning `'ADOBEC'` instead of shortest `'BANC'`.",
        whyCaughtStory: "Never slid the left end tight once the tail contained a shorter answer.",
        violatedRuleId: "mws-multiplicity",
      },
    ],
    examples: [
      { id: "mw-1", input: ["ADOBECODEBANC", "ABC"], expected: "BANC", label: "Shortest 4-char window" },
      { id: "mw-2", input: ["a", "aa"], expected: "", label: "Insufficient duplicate count" },
    ],
    hiddenTests: [
      { id: "mw-h1", input: ["aa", "aa"], expected: "aa", label: "Exact full match with duplicate" },
      { id: "mw-h2", input: ["bbaa", "aba"], expected: "baa", label: "Repeated chars in target" },
    ],
    unseenDay3Tests: [
      { id: "mw-u1", input: ["cabwefgewcwaefgcf", "cae"], expected: "cwae", label: "Late tighter slice" },
      { id: "mw-u2", input: ["xyzab", "ba"], expected: "ab", label: "Shrinking trailing suffix" },
    ],
    timeComplexity: "O(|s| + |t|)",
    spaceComplexity: "O(|s| + |t|)",
  }),

  buildAdvProblem({
    id: "daily-temperatures-stack",
    title: "Daily Warmer Forecast Wait",
    patternTag: "Stack",
    difficulty: "medium",
    entryFunction: "daily_temps",
    starterCode: `def daily_temps(temps: list[int]) -> list[int]:
    ans = [0] * len(temps)
    stack: list[int] = []
    for i, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            prev = stack.pop()
            ans[prev] = i - prev
        stack.append(i)
    return ans
`,
    wheatSolution: `def daily_temps(temps: list[int]) -> list[int]:
    ans = [0] * len(temps)
    stack: list[int] = []
    for i, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            prev = stack.pop()
            ans[prev] = i - prev
        stack.append(i)
    return ans
`,
    bruteSolution: {
      code: `def daily_temps(temps: list[int]) -> list[int]:
    ans = [0] * len(temps)
    for i in range(len(temps)):
        for j in range(i + 1, len(temps)):
            if temps[j] > temps[i]:
                ans[i] = j - i
                break
    return ans`,
      time: "O(n^2)",
      space: "O(n)",
      note: "Scans forward from every single cold day.",
    },
    inputShape: "`temps: list[int]` daily temperatures",
    outputShape: "`list[int]` days to wait per index (`0` if never warmer)",
    original: "For each day `i`, return how many days until a strictly warmer temperature. Put `0` if none occurs later.",
    plain: "Push indices onto a monotonic decreasing stack; when a hotter temperature arrives, pop unresolved cooler days and fill `i - prev`.",
    story: "Cold days wait in an unresolved stack tower; a warm spike pops every cooler day shorter than itself off the top and stamps `(today - day)`.",
    breaks: "Equal temperatures do NOT count as warmer (`>` vs `>=`).",
    hiddenRules: [
      {
        id: "dt-strictly-warmer",
        clause: "strictly greater `temps[i] > temps[prev]` required; equal temperatures continue waiting",
        highlightExampleTokens: ["temps[stack[-1]] < t"],
        plainExplain: "Use `<` so identical days stay on the stack waiting for a genuinely warmer day.",
        storyExplain: "70° followed by 70° isn't warmer yet—keep waiting.",
      },
    ],
    chaffs: [
      {
        id: "dt-lte-bug",
        name: "Robot A (Counts Equal Temp as Warmer)",
        misconceptionSummary: "Uses `temps[stack[-1]] <= t` instead of `<`.",
        buggyPython: `def daily_temps(temps):
    ans = [0] * len(temps)
    st = []
    for i, t in enumerate(temps):
        while st and temps[st[-1]] <= t:
            p = st.pop()
            ans[p] = i - p
        st.append(i)
    return ans`,
        whyCaughtPlain: "Outputs `1` instead of `0` on flat sequences `[70, 70]`.",
        whyCaughtStory: "Celebrates flat weather as a warm spike.",
        violatedRuleId: "dt-strictly-warmer",
      },
      {
        id: "dt-val-not-idx",
        name: "Robot B (Stores Temp Instead of Diff)",
        misconceptionSummary: "Writes temperature delta instead of waiting day count.",
        buggyPython: `def daily_temps(temps):
    ans = [0] * len(temps)
    st = []
    for i, t in enumerate(temps):
        while st and temps[st[-1]] < t:
            p = st.pop()
            ans[p] = t - temps[p]
        st.append(i)
    return ans`,
        whyCaughtPlain: "Stores degrees difference instead of wait duration `i - prev`.",
        whyCaughtStory: "Reported the thermometer spike instead of counting days.",
        violatedRuleId: "dt-strictly-warmer",
      },
    ],
    examples: [
      { id: "dt-1", input: [L([73, 74, 75, 71, 69, 72, 76, 73])], expected: L([1, 1, 4, 2, 1, 1, 0, 0]), label: "Standard weekly trace" },
    ],
    hiddenTests: [
      { id: "dt-h1", input: [L([70, 70, 71])], expected: L([2, 1, 0]), label: "Equal temperatures wait" },
    ],
    unseenDay3Tests: [
      { id: "dt-u1", input: [L([80, 75, 70])], expected: L([0, 0, 0]), label: "Monotonic cooling" },
      { id: "dt-u2", input: [L([30, 40, 50, 60])], expected: L([1, 1, 1, 0]), label: "Strict daily rise" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "largest-histogram-rect-hard",
    title: "Largest Histogram Rectangle",
    patternTag: "Stack",
    difficulty: "hard",
    entryFunction: "largest_histogram",
    starterCode: `def largest_histogram(heights: list[int]) -> int:
    stack: list[tuple[int, int]] = []
    max_area = 0
    for i, h in enumerate(heights):
        start = i
        while stack and stack[-1][1] > h:
            idx, height = stack.pop()
            max_area = max(max_area, height * (i - idx))
            start = idx
        stack.append((start, h))
    n = len(heights)
    for idx, height in stack:
        max_area = max(max_area, height * (n - idx))
    return max_area
`,
    wheatSolution: `def largest_histogram(heights: list[int]) -> int:
    stack: list[list[int]] = []
    max_area = 0
    for i, h in enumerate(heights):
        start = i
        while stack and stack[-1][1] > h:
            pair = stack.pop()
            idx, height = pair[0], pair[1]
            max_area = max(max_area, height * (i - idx))
            start = idx
        stack.append([start, h])
    n = len(heights)
    for pair in stack:
        max_area = max(max_area, pair[1] * (n - pair[0]))
    return max_area
`,
    inputShape: "`heights: list[int]` histogram bar heights (width 1 each)",
    outputShape: "`int` largest rectangular area under contiguous bars",
    original: "Given non-negative bar heights of width 1, return the area of the largest rectangle fitting inside the histogram.",
    plain: "Maintain a monotonic increasing stack of `[start_idx, height]`. When a shorter bar closes a taller bar, settle its area `(i - start_idx) * height` and inherit `start_idx` leftward.",
    story: "Extend every bar rightward like an elastic shelf until blocked by a shorter neighbor; when cropped, inherit the cropped shelf's earlier start coordinate!",
    breaks: "Storing `start` (inherited from popped taller neighbors) avoids losing left extension on valleys.",
    hiddenRules: [
      {
        id: "hist-inherit-left",
        clause: "when popping taller bars, inherit their earliest `start` index leftward for the current shorter bar",
        highlightExampleTokens: ["start = idx", "stack.append([start, h])"],
        plainExplain: "The shorter incoming bar extends backward over every taller bar it pops.",
        storyExplain: "A short plank slides cleanly under popped tall roofs all the way back to their left start.",
      },
    ],
    chaffs: [
      {
        id: "hist-no-extend",
        name: "Robot A (Forgets Left Extension)",
        misconceptionSummary: "Pushes `[i, h]` instead of `[start, h]` after popping taller neighbors.",
        buggyPython: `def largest_histogram(heights):
    st = []
    best = 0
    for i, h in enumerate(heights):
        while st and st[-1][1] > h:
            idx, ht = st.pop()
            best = max(best, ht * (i - idx))
        st.append([i, h])
    for idx, ht in st:
        best = max(best, ht * (len(heights) - idx))
    return best`,
        whyCaughtPlain: "On `[2, 1, 5, 6, 2, 3]`, fails to stretch bar `2` left over `5, 6` or `1` left over `2`.",
        whyCaughtStory: "Stopped short bars from stretching backward over cleared taller roofs.",
        violatedRuleId: "hist-inherit-left",
      },
      {
        id: "hist-skip-flush",
        name: "Robot B (Forgets Tail Stack Flush)",
        misconceptionSummary: "Returns `max_area` without draining ascending survivors remaining on the stack.",
        buggyPython: `def largest_histogram(heights):
    st, best = [], 0
    for i, h in enumerate(heights):
        start = i
        while st and st[-1][1] > h:
            idx, ht = st.pop()
            best = max(best, ht * (i - idx)); start = idx
        st.append([start, h])
    return best`,
        whyCaughtPlain: "Returns `0` on purely rising `[1, 2, 3, 4]` because nothing ever pops mid-loop!",
        whyCaughtStory: "Left the surviving staircase unmeasured at closing time.",
        violatedRuleId: "hist-inherit-left",
      },
    ],
    examples: [
      { id: "lh-1", input: [L([2, 1, 5, 6, 2, 3])], expected: 10, label: "5x2 rectangle" },
      { id: "lh-2", input: [L([2, 4])], expected: 4, label: "Height 4 single bar" },
    ],
    hiddenTests: [
      { id: "lh-h1", input: [L([6, 2, 5, 4, 5, 1, 6])], expected: 12, label: "Left-inherited 4x3 valley" },
      { id: "lh-h2", input: [L([0])], expected: 0, label: "Zero bar" },
    ],
    unseenDay3Tests: [
      { id: "lh-u1", input: [L([2, 1, 2])], expected: 3, label: "Full-width base floor 1x3" },
      { id: "lh-u2", input: [L([1, 2, 3, 4])], expected: 6, label: "Pure rising staircase" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "koko-eating-bananas",
    title: "Minimum Speed Schedule (Binary Search)",
    patternTag: "Binary Search",
    difficulty: "medium",
    entryFunction: "min_eating_speed",
    starterCode: `def min_eating_speed(piles: list[int], h: int) -> int:
    lo, hi = 1, max(piles)
    ans = hi
    while lo <= hi:
        mid = (lo + hi) // 2
        hours = 0
        for p in piles:
            hours += (p + mid - 1) // mid
        if hours <= h:
            ans = mid
            hi = mid - 1
        else:
            lo = mid + 1
    return ans
`,
    wheatSolution: `def min_eating_speed(piles: list[int], h: int) -> int:
    lo, hi = 1, max(piles)
    ans = hi
    while lo <= hi:
        mid = (lo + hi) // 2
        hours = 0
        for p in piles:
            hours += (p + mid - 1) // mid
        if hours <= h:
            ans = mid
            hi = mid - 1
        else:
            lo = mid + 1
    return ans
`,
    inputShape: "`piles: list[int]`, `h: int` hours budget",
    outputShape: "`int` minimum hourly rate k finishing all piles in `<= h` hours",
    original: "Given piles and deadline `h` hours (`h >= len(piles)`), find minimum integer speed `k` per hour such that ceiling division sum fits in `h`.",
    plain: "Binary search the monotonic rate range `[1, max(piles)]`, accumulating `ceil(p / mid) = (p + mid - 1) // mid`.",
    story: "Binary-search the speed dial between `1` and `max(piles)`. Whenever speed `mid` finishes on time, save it as candidate `ans` and probe slower speeds!",
    breaks: "Ceiling integer rounding `(p + k - 1) // k` avoids float precision drift on huge inputs.",
    hiddenRules: [
      {
        id: "koko-ceil",
        clause: "leftover partial bananas consume a full remaining hour (ceiling division)",
        highlightExampleTokens: ["(p + mid - 1) // mid"],
        plainExplain: "A pile smaller than speed `k` still occupies the rest of that hour.",
        storyExplain: "Even 1 leftover banana ends the hour before moving to the next pile.",
      },
    ],
    chaffs: [
      {
        id: "koko-floor",
        name: "Robot A (Floor Division Bug)",
        misconceptionSummary: "Sums `sum(piles) // h` forgetting one-pile-per-hour ceiling boundaries.",
        buggyPython: `def min_eating_speed(piles, h):
    total = sum(piles)
    return max(1, (total + h - 1) // h)`,
        whyCaughtPlain: "Fails `[30, 11, 23, 4, 20], h=6`: pile stalls waste hours so total/6 underestimates `23` vs `15`!",
        whyCaughtStory: "Assumes spare leftover minutes carry over across piles.",
        violatedRuleId: "koko-ceil",
      },
      {
        id: "koko-greedy-first",
        name: "Robot B (Returns First Passing Midpoint)",
        misconceptionSummary: "Exits as soon as `hours <= h` without searching smaller speeds.",
        buggyPython: `def min_eating_speed(piles, h):
    lo, hi = 1, max(piles)
    while lo <= hi:
        mid = (lo + hi) // 2
        if sum((p + mid - 1) // mid for p in piles) <= h:
            return mid
        lo = mid + 1
    return hi`,
        whyCaughtPlain: "Stops early on high valid speed (`6` instead of minimal `4`)!",
        whyCaughtStory: "Stopped testing slower dials the second one worked.",
        violatedRuleId: "koko-ceil",
      },
    ],
    examples: [
      { id: "kk-1", input: [L([3, 6, 7, 11]), 8], expected: 4, label: "4 piles in 8 hours" },
      { id: "kk-2", input: [L([30, 11, 23, 4, 20]), 5], expected: 30, label: "Tight deadline h == len" },
    ],
    hiddenTests: [
      { id: "kk-h1", input: [L([30, 11, 23, 4, 20]), 6], expected: 23, label: "Exact 1-hour slack" },
    ],
    unseenDay3Tests: [
      { id: "kk-u1", input: [L([100]), 10], expected: 10, label: "Single large pile" },
      { id: "kk-u2", input: [L([312884470]), 312884469], expected: 2, label: "Minimum bump by 1 hour" },
    ],
    timeComplexity: "O(n log M)",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "median-two-sorted-hard",
    title: "Median of Two Sorted Arrays",
    patternTag: "Binary Search",
    difficulty: "hard",
    oracleMode: "float_close",
    entryFunction: "find_median_sorted",
    starterCode: `def find_median_sorted(a: list[int], b: list[int]) -> float:
    if len(a) > len(b):
        a, b = b, a
    m, n = len(a), len(b)
    half = (m + n + 1) // 2
    lo, hi = 0, m
    while lo <= hi:
        i = (lo + hi) // 2
        j = half - i
        a_left = a[i - 1] if i > 0 else float("-inf")
        a_right = a[i] if i < m else float("inf")
        b_left = b[j - 1] if j > 0 else float("-inf")
        b_right = b[j] if j < n else float("inf")
        if a_left <= b_right and b_left <= a_right:
            if (m + n) % 2 == 1:
                return float(max(a_left, b_left))
            return (max(a_left, b_left) + min(a_right, b_right)) / 2.0
        elif a_left > b_right:
            hi = i - 1
        else:
            lo = i + 1
    return 0.0
`,
    wheatSolution: `def find_median_sorted(a: list[int], b: list[int]) -> float:
    if len(a) > len(b):
        a, b = b, a
    m, n = len(a), len(b)
    half = (m + n + 1) // 2
    lo, hi = 0, m
    while lo <= hi:
        i = (lo + hi) // 2
        j = half - i
        a_left = a[i - 1] if i > 0 else -1000000000
        a_right = a[i] if i < m else 1000000000
        b_left = b[j - 1] if j > 0 else -1000000000
        b_right = b[j] if j < n else 1000000000
        if a_left <= b_right and b_left <= a_right:
            if (m + n) % 2 == 1:
                return float(max(a_left, b_left))
            return (max(a_left, b_left) + min(a_right, b_right)) / 2.0
        elif a_left > b_right:
            hi = i - 1
        else:
            lo = i + 1
    return 0.0
`,
    bruteSolution: {
      code: `def find_median_sorted(a: list[int], b: list[int]) -> float:
    merged = sorted(a + b)
    n = len(merged)
    mid = n // 2
    if n % 2 == 1:
        return float(merged[mid])
    return (merged[mid - 1] + merged[mid]) / 2.0`,
      time: "O((m+n) log(m+n))",
      space: "O(m+n)",
      note: "Concatenates and re-sorts both already-sorted lists instead of O(log min(m, n)) partitioning.",
    },
    inputShape: "`a: list[int]`, `b: list[int]` sorted arrays",
    outputShape: "`float` exact median",
    original: "Given two sorted arrays `a` and `b`, return the median in `O(log(min(m, n)))` logarithmic time without merging.",
    plain: "Binary-search partition index `i` in the smaller array (`j = half - i`) until `a_left <= b_right` and `b_left <= a_right`.",
    story: "Slice the smaller deck at `i` so left halves hold `half` cards total; adjust the cut `O(log m)` times until every left card is smaller than every right card!",
    breaks: "Ensure `len(a) <= len(b)` first so derived index `j = half - i` stays safely inside `0..len(b)`.",
    hiddenRules: [
      {
        id: "med-cross-check",
        clause: "partition smaller array `a` so `a_left <= b_right` and `b_left <= a_right`",
        highlightExampleTokens: ["len(a) > len(b)", "a_left <= b_right"],
        plainExplain: "Cross-comparing boundaries checks partition order without materializing a combined array.",
        storyExplain: "Both left piles must sit cleanly below both right piles before computing the center average.",
      },
    ],
    chaffs: [
      {
        id: "med-int-div",
        name: "Robot A (Integer Truncation Bug)",
        misconceptionSummary: "Uses `// 2` integer floor instead of `/ 2.0` on even-length totals.",
        buggyPython: `def find_median_sorted(a, b):
    merged = sorted(a + b)
    n = len(merged)
    if n % 2 == 1:
        return merged[n // 2]
    return (merged[n // 2 - 1] + merged[n // 2]) // 2`,
        whyCaughtPlain: "Returns `2` instead of `2.5` on `[1, 2], [3, 4]`!",
        whyCaughtStory: "Chops off `.5` halves between adjacent center values.",
        violatedRuleId: "med-cross-check",
      },
      {
        id: "med-mean-average",
        name: "Robot B (Arithmetic Mean Bug)",
        misconceptionSummary: "Computes arithmetic mean instead of order-statistic median.",
        buggyPython: `def find_median_sorted(a, b):
    m = a + b
    return sum(m) / len(m) if m else 0.0`,
        whyCaughtPlain: "Skewed outliers ruin mean (`[1, 2], [100]` mean `34.3` vs true median `2.0`).",
        whyCaughtStory: "Averaged card values instead of picking the middle card.",
        violatedRuleId: "med-cross-check",
      },
    ],
    examples: [
      { id: "md-1", input: [L([1, 3]), L([2])], expected: 2.0, label: "Odd combined total" },
      { id: "md-2", input: [L([1, 2]), L([3, 4])], expected: 2.5, label: "Even fractional median" },
    ],
    hiddenTests: [
      { id: "md-h1", input: [L([]), L([1])], expected: 1.0, label: "One empty array" },
      { id: "md-h2", input: [L([0, 0]), L([0, 0])], expected: 0.0, label: "All zeroes" },
    ],
    unseenDay3Tests: [
      { id: "md-u1", input: [L([1, 2, 3, 4, 5]), L([6, 7, 8, 9, 10, 11])], expected: 6.0, label: "Disjoint ranges" },
      { id: "md-u2", input: [L([1, 2]), L([100])], expected: 2.0, label: "Skewed outlier safety" },
    ],
    timeComplexity: "O(log(min(m, n)))",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "merge-sorted-chains",
    title: "Merge Two Sorted Lists",
    patternTag: "Linked List Pointers",
    difficulty: "easy",
    entryFunction: "merge_sorted_lists",
    starterCode: `def merge_sorted_lists(a: list[int], b: list[int]) -> list[int]:
    i, j = 0, 0
    out: list[int] = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    while i < len(a):
        out.append(a[i])
        i += 1
    while j < len(b):
        out.append(b[j])
        j += 1
    return out
`,
    wheatSolution: `def merge_sorted_lists(a: list[int], b: list[int]) -> list[int]:
    i, j = 0, 0
    out: list[int] = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i])
            i += 1
        else:
            out.append(b[j])
            j += 1
    while i < len(a):
        out.append(a[i])
        i += 1
    while j < len(b):
        out.append(b[j])
        j += 1
    return out
`,
    inputShape: "`a: list[int]`, `b: list[int]` sorted streams",
    outputShape: "`list[int]` merged non-decreasing sequence",
    original: "Merge two already-sorted lists/linked streams `a` and `b` in linear `O(n + m)` time preserving duplicates.",
    plain: "Advance whichever front pointer `a[i]` or `b[j]` holds the smaller value, then drain any leftover tail.",
    story: "Zipper-merge two sorted train tracks front-to-back, then attach whichever tail still has cars left.",
    breaks: "Skipping the tail-drain loop silently truncates uneven-length lists.",
    hiddenRules: [
      {
        id: "msl-tail-drain",
        clause: "preserve equal duplicates and attach remaining tail once one pointer reaches the end",
        highlightExampleTokens: ["while i < len(a)", "while j < len(b)"],
        plainExplain: "Only one stream finishes first inside the `and` loop; the survivor tail still needs appending.",
        storyExplain: "Don't leave the remaining rail cars behind after the shorter track finishes!",
      },
    ],
    chaffs: [
      {
        id: "msl-drop-tail",
        name: "Robot A (Forgets Remaining Tail)",
        misconceptionSummary: "Returns right after `while i < len(a) and j < len(b)` without draining leftovers.",
        buggyPython: `def merge_sorted_lists(a, b):
    i, j, out = 0, 0, []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            out.append(a[i]); i += 1
        else:
            out.append(b[j]); j += 1
    return out`,
        whyCaughtPlain: "Drops tail items `[4, 5]` on `[1, 2], [3, 4, 5]`.",
        whyCaughtStory: "Shut the zipper before reaching the end of the longer side.",
        violatedRuleId: "msl-tail-drain",
      },
      {
        id: "msl-dedup-bug",
        name: "Robot B (Skips Equal Values)",
        misconceptionSummary: "Advances BOTH pointers on `a[i] == b[j]`, deleting duplicates.",
        buggyPython: `def merge_sorted_lists(a, b):
    i, j, out = 0, 0, []
    while i < len(a) and j < len(b):
        if a[i] == b[j]: out.append(a[i]); i += 1; j += 1
        elif a[i] < b[j]: out.append(a[i]); i += 1
        else: out.append(b[j]); j += 1
    return out + a[i:] + b[j:]`,
        whyCaughtPlain: "Loses second duplicate `1` and `4` on `[1, 2, 4], [1, 3, 4]`.",
        whyCaughtStory: "Threw away twin items when both queues matched.",
        violatedRuleId: "msl-tail-drain",
      },
    ],
    examples: [
      { id: "ms-1", input: [L([1, 2, 4]), L([1, 3, 4])], expected: L([1, 1, 2, 3, 4, 4]), label: "Equal + interleaved" },
    ],
    hiddenTests: [
      { id: "ms-h1", input: [L([]), L([0, 5])], expected: L([0, 5]), label: "One empty stream" },
    ],
    unseenDay3Tests: [
      { id: "ms-u1", input: [L([1, 2]), L([3, 4, 5])], expected: L([1, 2, 3, 4, 5]), label: "Uneven lengths" },
      { id: "ms-u2", input: [L([2, 2]), L([2, 2])], expected: L([2, 2, 2, 2]), label: "All duplicates preserved" },
    ],
    timeComplexity: "O(n + m)",
    spaceComplexity: "O(n + m)",
  }),

  buildAdvProblem({
    id: "merge-k-sorted-streams-hard",
    title: "Merge K Sorted Lists",
    patternTag: "Heap / Priority Queue",
    difficulty: "hard",
    entryFunction: "merge_k_lists",
    starterCode: `def merge_k_lists(lists: list[list[int]]) -> list[int]:
    if not lists:
        return []
    def merge_two(x: list[int], y: list[int]) -> list[int]:
        i, j, out = 0, 0, []
        while i < len(x) and j < len(y):
            if x[i] <= y[j]:
                out.append(x[i])
                i += 1
            else:
                out.append(y[j])
                j += 1
        while i < len(x):
            out.append(x[i])
            i += 1
        while j < len(y):
            out.append(y[j])
            j += 1
        return out

    cur = lists
    while len(cur) > 1:
        nxt: list[list[int]] = []
        for i in range(0, len(cur), 2):
            l1 = cur[i]
            l2 = cur[i + 1] if i + 1 < len(cur) else []
            nxt.append(merge_two(l1, l2))
        cur = nxt
    return cur[0]
`,
    wheatSolution: `def merge_k_lists(lists: list[list[int]]) -> list[int]:
    if not lists:
        return []
    def merge_two(x: list[int], y: list[int]) -> list[int]:
        i, j, out = 0, 0, []
        while i < len(x) and j < len(y):
            if x[i] <= y[j]:
                out.append(x[i])
                i += 1
            else:
                out.append(y[j])
                j += 1
        while i < len(x):
            out.append(x[i])
            i += 1
        while j < len(y):
            out.append(y[j])
            j += 1
        return out

    cur = lists
    while len(cur) > 1:
        nxt: list[list[int]] = []
        for i in range(0, len(cur), 2):
            l1 = cur[i]
            l2 = cur[i + 1] if i + 1 < len(cur) else []
            nxt.append(merge_two(l1, l2))
        cur = nxt
    return cur[0]
`,
    inputShape: "`lists: list[list[int]]` `k` sorted streams",
    outputShape: "`list[int]` unified sorted sequence",
    original: "Given `k` individually sorted streams/lists, merge them into one sorted output in `O(N log k)`.",
    plain: "Pairwise divide-and-conquer merges `k` streams across `log2(k)` tournament rounds in exact `O(N log k)` time.",
    story: "Run a bracket tournament folding lists 2-at-a-time cleanly down to 1 champion stream in `log k` rounds.",
    breaks: "Sequential 1-by-1 accumulation degenerates to O(N * k) whenever early lists grow huge.",
    hiddenRules: [
      {
        id: "mk-pairwise",
        clause: "fold sorted pairs in log2(k) tournament rounds avoiding O(N * k) serial buildup",
        highlightExampleTokens: ["range(0, len(cur), 2)"],
        plainExplain: "Handling odd counts cleanly via empty identity `[]` handles arbitrary `k` without index errors.",
        storyExplain: "Give odd-numbered teams a clean bye (`[]`) each bracket round.",
      },
    ],
    chaffs: [
      {
        id: "mk-only-two",
        name: "Robot A (Drops Lists Beyond Index 1)",
        misconceptionSummary: "Merges only `lists[0]` and `lists[1]` ignoring remaining k - 2 sorted lists.",
        buggyPython: `def merge_k_lists(lists):
    if len(lists) <= 1:
        return lists[0] if lists else []
    a, b = lists[0], lists[1]
    return sorted(a + b)`,
        whyCaughtPlain: "Drops `lists[2:]` on `[[1,4,5],[1,3,4],[2,6]]`.",
        whyCaughtStory: "Stopped after merging just the first two streams.",
        violatedRuleId: "mk-pairwise",
      },
      {
        id: "mk-round-odd-drop",
        name: "Robot B (Drops Odd Bye List)",
        misconceptionSummary: "Forgets odd trailing list `lists[-1]` when `len(cur)` is odd.",
        buggyPython: `def merge_k_lists(lists):
    if not lists: return []
    cur = lists
    while len(cur) > 1:
        nxt = [sorted(cur[i] + cur[i+1]) for i in range(0, len(cur) - 1, 2)]
        cur = nxt
    return cur[0]`,
        whyCaughtPlain: "Silently drops the last odd stream `[2, 6]` on 3 streams!",
        whyCaughtStory: "Eliminated the odd-numbered team instead of giving them a bye.",
        violatedRuleId: "mk-pairwise",
      },
    ],
    examples: [
      { id: "mk-1", input: [L([L([1, 4, 5]), L([1, 3, 4]), L([2, 6])])], expected: L([1, 1, 2, 3, 4, 4, 5, 6]), label: "3 sorted streams" },
    ],
    hiddenTests: [
      { id: "mk-h1", input: [L([])], expected: L([]), label: "Zero lists" },
      { id: "mk-h2", input: [L([L([]), L([1])])], expected: L([1]), label: "Contains empty sublist" },
    ],
    unseenDay3Tests: [
      { id: "mk-u1", input: [L([L([5, 10]), L([1, 2]), L([3, 7]), L([0])])], expected: L([0, 1, 2, 3, 5, 7, 10]), label: "4 uneven streams" },
      { id: "mk-u2", input: [L([L([2, 9]), L([1]), L([3, 4])])], expected: L([1, 2, 3, 4, 9]), label: "Odd 3-way bye check" },
    ],
    timeComplexity: "O(N log k)",
    spaceComplexity: "O(N)",
  }),

  buildAdvProblem({
    id: "invert-binary-tree",
    title: "Mirror Invert Binary Tree",
    patternTag: "Trees DFS",
    difficulty: "easy",
    entryFunction: "invert_tree_bfs",
    starterCode: `def invert_tree_bfs(level_order: list[int | None]) -> list[int | None]:
    n = len(level_order)
    if n == 0:
        return []
    out = [None] * n
    def mirror(src: int, dst: int) -> None:
        if src >= n or level_order[src] is None or dst >= n:
            return
        out[dst] = level_order[src]
        mirror(2 * src + 1, 2 * dst + 2)
        mirror(2 * src + 2, 2 * dst + 1)
    mirror(0, 0)
    return out
`,
    wheatSolution: `def invert_tree_bfs(level_order: list[int | None]) -> list[int | None]:
    n = len(level_order)
    if n == 0:
        return []
    out = [None] * n
    def mirror(src: int, dst: int) -> None:
        if src >= n or level_order[src] is None or dst >= n:
            return
        out[dst] = level_order[src]
        mirror(2 * src + 1, 2 * dst + 2)
        mirror(2 * src + 2, 2 * dst + 1)
    mirror(0, 0)
    return out
`,
    inputShape: "`level_order: list[int | None]` binary tree level array",
    outputShape: "`list[int | None]` horizontally mirrored tree level array",
    original: "Invert a complete-indexed binary tree level array so every node's left subtree becomes its right subtree recursively.",
    plain: "DFS sends `src` left child `2*src + 1` into mirrored right slot `2*dst + 2` and vice versa.",
    story: "Flip every branch at the mirror line: left children step right across the reflection plane, carrying their whole subtrees with them.",
    breaks: "Wait: reversing each power-of-two slice fails if subtrees shift when missing intermediate nulls—full recursive index mapping guarantees exact subtree symmetry.",
    hiddenRules: [
      {
        id: "inv-subtree-preserve",
        clause: "swap whole left & right subtrees recursively, not just shallow top-level children",
        highlightExampleTokens: ["2 * src + 1, 2 * dst + 2", "2 * src + 2, 2 * dst + 1"],
        plainExplain: "Crossing `left -> right` recursively at all levels mirrors deep grandchildren as well.",
        storyExplain: "Don't just swap branches near the trunk—mirror every twig down to the leaves.",
      },
    ],
    chaffs: [
      {
        id: "inv-flat-reverse",
        name: "Robot A (Flat Array Reverse Bug)",
        misconceptionSummary: "Returns `list(reversed(level_order))`, flipping parent-child depth.",
        buggyPython: `def invert_tree_bfs(level_order):
    return list(reversed(level_order))`,
        whyCaughtPlain: "Places leaf nodes at root `[0]` on `[4, 2, 7, 1, 3, 6, 9]`!",
        whyCaughtStory: "Turned the whole tree upside-down instead of left-to-right mirror.",
        violatedRuleId: "inv-subtree-preserve",
      },
      {
        id: "inv-shallow-only",
        name: "Robot B (Swaps Depth-1 Children Only)",
        misconceptionSummary: "Swaps indices 1 and 2 only, leaving grandchildren unflipped.",
        buggyPython: `def invert_tree_bfs(level_order):
    res = list(level_order)
    if len(res) >= 3: res[1], res[2] = res[2], res[1]
    return res`,
        whyCaughtPlain: "Fails `[4, 2, 7, 1, 3, 6, 9]` because depth-2 subtrees stay anchored to old parents!",
        whyCaughtStory: "Swapped the two big branches without flipping their smaller twigs.",
        violatedRuleId: "inv-subtree-preserve",
      },
    ],
    examples: [
      { id: "ib-1", input: [L([4, 2, 7, 1, 3, 6, 9])], expected: L([4, 7, 2, 9, 6, 3, 1]), label: "Balanced 7-node mirror" },
    ],
    hiddenTests: [
      { id: "ib-h1", input: [L([2, 1, 3])], expected: L([2, 3, 1]), label: "Height 2 tree" },
      { id: "ib-h2", input: [L([])], expected: L([]), label: "Empty tree" },
    ],
    unseenDay3Tests: [
      { id: "ib-u1", input: [L([10])], expected: L([10]), label: "Root-only leaf" },
      { id: "ib-u2", input: [L([1, 2, 3, 4, 5, 6, 7])], expected: L([1, 3, 2, 7, 6, 5, 4]), label: "3-tier mirror" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "binary-tree-level-order",
    title: "Level-Order Tree Traversal",
    patternTag: "Trees DFS",
    difficulty: "medium",
    entryFunction: "level_order_values",
    starterCode: `def level_order_values(level_order: list[int | None]) -> list[list[int]]:
    if not level_order or level_order[0] is None:
        return []
    res: list[list[int]] = []
    q: list[int] = [0]
    n = len(level_order)
    while q:
        level_size = len(q)
        row: list[int] = []
        nxt_q: list[int] = []
        for idx in q:
            val = level_order[idx]
            if val is not None:
                row.append(val)
                li, ri = 2 * idx + 1, 2 * idx + 2
                if li < n and level_order[li] is not None:
                    nxt_q.append(li)
                if ri < n and level_order[ri] is not None:
                    nxt_q.append(ri)
        if row:
            res.append(row)
        q = nxt_q
    return res
`,
    wheatSolution: `def level_order_values(level_order: list[int | None]) -> list[list[int]]:
    if not level_order or level_order[0] is None:
        return []
    res: list[list[int]] = []
    q: list[int] = [0]
    n = len(level_order)
    while q:
        row: list[int] = []
        nxt_q: list[int] = []
        for idx in q:
            val = level_order[idx]
            if val is not None:
                row.append(val)
                li, ri = 2 * idx + 1, 2 * idx + 2
                if li < n and level_order[li] is not None:
                    nxt_q.append(li)
                if ri < n and level_order[ri] is not None:
                    nxt_q.append(ri)
        if row:
            res.append(row)
        q = nxt_q
    return res
`,
    inputShape: "`level_order: list[int | None]`",
    outputShape: "`list[list[int]]` grouped depth-by-depth",
    original: "Return node values grouped into sublists level-by-level from top to bottom (omitting `None` gaps).",
    plain: "Step BFS frontier by frozen snapshot per depth wave so children enqueue into the next depth list cleanly.",
    story: "Capture one whole floor at a time in a camera wave (`row`), queuing occupied left/right stairs for the floor below.",
    breaks: "Appending children to `q` while iterating without separating generations flattens levels together.",
    hiddenRules: [
      {
        id: "lot-skip-null",
        clause: "skip `None` placeholders while grouping each depth cleanly into sublists",
        highlightExampleTokens: ["if val is not None", "res.append(row)"],
        plainExplain: "Empty node gaps do not belong inside output value rows.",
        storyExplain: "Don't seat invisible guests (`None`) at the level table.",
      },
    ],
    chaffs: [
      {
        id: "lot-flat-bug",
        name: "Robot A (Flattens Tree into One List)",
        misconceptionSummary: "Returns `[x for x in level_order if x is not None]` instead of grouping by tree depth.",
        buggyPython: `def level_order_values(level_order):
    return [[x for x in level_order if x is not None]] if level_order else []`,
        whyCaughtPlain: "Puts all 5 nodes into 1 flat sublist on `[3, 9, 20, None, None, 15, 7]` instead of 3 depth tiers.",
        whyCaughtStory: "Squashed every floor of the building into one lobby.",
        violatedRuleId: "lot-skip-null",
      },
      {
        id: "lot-include-nones",
        name: "Robot B (Keeps Null Leaves Inside Rows)",
        misconceptionSummary: "Slices power-of-two ranges keeping `None` inside rows.",
        buggyPython: `def level_order_values(level_order):
    res, i, sz = [], 0, 1
    while i < len(level_order):
        res.append(level_order[i:i+sz])
        i += sz; sz *= 2
    return res`,
        whyCaughtPlain: "Leaks `None` entries into `[None, None, 15, 7]`.",
        whyCaughtStory: "Printed empty air seats (`None`) inside the level seating chart.",
        violatedRuleId: "lot-skip-null",
      },
    ],
    examples: [
      { id: "lo-1", input: [L([3, 9, 20, null, null, 15, 7])], expected: L([L([3]), L([9, 20]), L([15, 7])]), label: "Three depth tiers" },
    ],
    hiddenTests: [
      { id: "lo-h1", input: [L([])], expected: L([]), label: "Empty tree" },
    ],
    unseenDay3Tests: [
      { id: "lo-u1", input: [L([1, 2, null, 4])], expected: L([L([1]), L([2]), L([4])]), label: "Left-skewed chain" },
      { id: "lo-u2", input: [L([5])], expected: L([L([5])]), label: "Single root node" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "top-k-frequent-elements",
    title: "Top K Frequent Values",
    patternTag: "Heap / Priority Queue",
    difficulty: "medium",
    oracleMode: "unordered_multiset",
    entryFunction: "top_k_frequent",
    starterCode: `def top_k_frequent(nums: list[int], k: int) -> list[int]:
    counts: dict[int, int] = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    buckets: list[list[int]] = [[] for _ in range(len(nums) + 1)]
    for val, freq in counts.items():
        buckets[freq].append(val)
    res: list[int] = []
    for f in range(len(buckets) - 1, 0, -1):
        for val in buckets[f]:
            res.append(val)
            if len(res) == k:
                return res
    return res
`,
    wheatSolution: `def top_k_frequent(nums: list[int], k: int) -> list[int]:
    counts: dict[int, int] = {}
    for x in nums:
        counts[x] = counts.get(x, 0) + 1
    buckets: list[list[int]] = [[] for _ in range(len(nums) + 1)]
    for val, freq in counts.items():
        buckets[freq].append(val)
    res: list[int] = []
    for f in range(len(buckets) - 1, 0, -1):
        for val in buckets[f]:
            res.append(val)
            if len(res) == k:
                return res
    return res
`,
    inputShape: "`nums: list[int]`, `k: int`",
    outputShape: "`list[int]` of `k` highest-frequency distinct integers",
    original: "Return the `k` most frequent elements in `nums` (better than `O(n log n)` full sorting).",
    plain: "Tally frequencies into a map, place values into frequency-indexed buckets `[0..n]`, and harvest downward.",
    story: "Count votes first, then hang candidates onto frequency pegs `1..N`; walk backward from the highest peg picking the top `k`.",
    breaks: "Frequency bucket array achieves true `O(n)` worst-case linear selection whenever max frequency <= `n`.",
    hiddenRules: [
      {
        id: "tkf-freq-not-val",
        clause: "rank by occurrence frequency count, NOT numeric element magnitude",
        highlightExampleTokens: ["buckets[freq].append(val)"],
        plainExplain: "Common small items outrank rare large numbers.",
        storyExplain: "Popularity beats shoe size: three `1`s beat one `99`.",
      },
    ],
    chaffs: [
      {
        id: "tkf-max-val-bug",
        name: "Robot A (Top-K Largest Bug)",
        misconceptionSummary: "Returns `k` largest distinct integers instead of highest counts.",
        buggyPython: `def top_k_frequent(nums, k):
    return sorted(list(set(nums)), reverse=True)[:k]`,
        whyCaughtPlain: "On `[1, 1, 1, 2, 2, 3], k=2`, returns `[3, 2]` instead of `[1, 2]`!",
        whyCaughtStory: "Picked the biggest tag number instead of most frequent guest.",
        violatedRuleId: "tkf-freq-not-val",
      },
      {
        id: "tkf-no-dedup",
        name: "Robot B (Takes Top Slice of Unsorted Raw Input)",
        misconceptionSummary: "Slices `nums[:k]` without tallying frequency counts.",
        buggyPython: `def top_k_frequent(nums, k):
    return nums[:k]`,
        whyCaughtPlain: "Duplicates repeated items `[1, 1]` instead of `k` distinct top elements!",
        whyCaughtStory: "Handed back repeated copies of one winner instead of `k` champions.",
        violatedRuleId: "tkf-freq-not-val",
      },
    ],
    examples: [
      { id: "tk-1", input: [L([1, 1, 1, 2, 2, 3]), 2], expected: L([1, 2]), label: "Top 2 counts" },
    ],
    hiddenTests: [
      { id: "tk-h1", input: [L([1]), 1], expected: L([1]), label: "Single item" },
    ],
    unseenDay3Tests: [
      { id: "tk-u1", input: [L([-1, -1, 4, 4, 4, 2]), 2], expected: L([-1, 4]), label: "Negative top frequency" },
      { id: "tk-u2", input: [L([7, 8, 8, 9, 9, 9]), 1], expected: L([9]), label: "Top-1 late cluster" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "coin-change-min-dp",
    title: "Coin Change Minimum Coins",
    patternTag: "1D DP",
    difficulty: "medium",
    entryFunction: "min_coins",
    starterCode: `def min_coins(coins: list[int], amount: int) -> int:
    dp = [amount + 1] * (amount + 1)
    dp[0] = 0
    for a in range(1, amount + 1):
        for c in coins:
            if a - c >= 0 and dp[a - c] + 1 < dp[a]:
                dp[a] = dp[a - c] + 1
    return -1 if dp[amount] > amount else dp[amount]
`,
    wheatSolution: `def min_coins(coins: list[int], amount: int) -> int:
    dp = [amount + 1] * (amount + 1)
    dp[0] = 0
    for a in range(1, amount + 1):
        for c in coins:
            if a - c >= 0 and dp[a - c] + 1 < dp[a]:
                dp[a] = dp[a - c] + 1
    return -1 if dp[amount] > amount else dp[amount]
`,
    inputShape: "`coins: list[int]`, `amount: int`",
    outputShape: "`int` fewest coins to sum `amount`, or `-1`",
    original: "Given coin denominations and target `amount`, compute fewest coins needed (infinite supply of each coin) or `-1`.",
    plain: "Bottom-up 1D DP computes `dp[a] = min(1 + dp[a - c])` across every amount `1..amount`.",
    story: "Build a ladder of optimal receipts from `$0` up to `$amount`: every rung checks taking one coin step down to an already-solved smaller rung.",
    breaks: "Greedy largest-first breaks immediately on non-canonical coins like `[1, 3, 4]` summing to `6` (`4+1+1 = 3` vs optimal `3+3 = 2`!).",
    hiddenRules: [
      {
        id: "cc-no-greedy",
        clause: "explore all valid coins at each amount rather than greedily grabbing largest denomination",
        highlightExampleTokens: ["min", "dp[a - c] + 1"],
        plainExplain: "Canonical US coins mislead greedy heuristics; general coins require DP.",
        storyExplain: "Grabbing the biggest `$4` coin forces `4+1+1` (3 coins) instead of `3+3` (2 coins)!",
      },
    ],
    chaffs: [
      {
        id: "cc-greedy-bug",
        name: "Robot A (Greedy Largest Coin)",
        misconceptionSummary: "Subtracts largest coin repeatedly without DP backtracking.",
        buggyPython: `def min_coins(coins, amount):
    cnt = 0
    for c in sorted(coins, reverse=True):
        cnt += amount // c
        amount %= c
    return cnt if amount == 0 else -1`,
        whyCaughtPlain: "Fails `[1, 3, 4], 6` returning `3` (`4+1+1`) instead of `2` (`3+3`).",
        whyCaughtStory: "Got tricked by greedy `$4` into spending an extra coin.",
        violatedRuleId: "cc-no-greedy",
      },
      {
        id: "cc-miss-impossible",
        name: "Robot B (Leaks Sentinel Amount+1)",
        misconceptionSummary: "Returns `dp[amount]` cleanly even when unreachable (`amount+1`).",
        buggyPython: `def min_coins(coins, amount):
    dp = [amount + 1] * (amount + 1)
    dp[0] = 0
    for a in range(1, amount + 1):
        for c in coins:
            if a >= c: dp[a] = min(dp[a], dp[a-c] + 1)
    return dp[amount]`,
        whyCaughtPlain: "Returns `4` instead of `-1` on `[2], amount = 3`.",
        whyCaughtStory: "Handed back the fake infinity placeholder instead of `-1`.",
        violatedRuleId: "cc-no-greedy",
      },
    ],
    examples: [
      { id: "cc-1", input: [L([1, 2, 5]), 11], expected: 3, label: "5 + 5 + 1 = 11" },
      { id: "cc-2", input: [L([1, 3, 4]), 6], expected: 2, label: "Non-greedy 3 + 3 = 6" },
    ],
    hiddenTests: [
      { id: "cc-h1", input: [L([2]), 3], expected: -1, label: "Impossible amount" },
      { id: "cc-h2", input: [L([1]), 0], expected: 0, label: "Zero target" },
    ],
    unseenDay3Tests: [
      { id: "cc-u1", input: [L([2, 5, 10, 1]), 27], expected: 4, label: "Optimal 10+10+5+2" },
      { id: "cc-u2", input: [L([5, 7]), 4], expected: -1, label: "All coins exceed target" },
    ],
    timeComplexity: "O(amount * |coins|)",
    spaceComplexity: "O(amount)",
  }),

  buildAdvProblem({
    id: "word-break-prefixes",
    title: "Word Break Dictionary Segmentation",
    patternTag: "1D DP",
    difficulty: "medium",
    entryFunction: "can_word_break",
    starterCode: `def can_word_break(s: str, word_dict: list[str]) -> bool:
    word_set = set(word_dict)
    n = len(s)
    dp = [False] * (n + 1)
    dp[n] = True
    for i in range(n - 1, -1, -1):
        for w in word_set:
            if i + len(w) <= n and s[i:i + len(w)] == w and dp[i + len(w)]:
                dp[i] = True
                break
    return dp[0]
`,
    wheatSolution: `def can_word_break(s: str, word_dict: list[str]) -> bool:
    word_set = set(word_dict)
    n = len(s)
    dp = [False] * (n + 1)
    dp[n] = True
    for i in range(n - 1, -1, -1):
        for w in word_set:
            if i + len(w) <= n and s[i:i + len(w)] == w and dp[i + len(w)]:
                dp[i] = True
                break
    return dp[0]
`,
    inputShape: "`s: str`, `word_dict: list[str]`",
    outputShape: "`bool` (`True` if segmented cleanly into dictionary words)",
    original: "Return `True` if `s` can be segmented into a space-separated sequence of one or more dictionary words.",
    plain: "Backward 1D DP marks `dp[i] = True` iff any word matches `s[i:i+len(w)]` AND suffix `dp[i+len(w)]` is also reachable.",
    story: "Step backward from the finish flag (`dp[n] = True`) checking whether any dictionary tile bridges position `i` onto an already-valid landing square.",
    breaks: "Greedy earliest prefix matching breaks whenever overlapping prefixes occur (e.g., `'catsandog'`, `['cats', 'dog', 'sand', 'and', 'cat']`).",
    hiddenRules: [
      {
        id: "wb-dp-reuse",
        clause: "dictionary words may be reused and alternative overlapping splits must be checked via DP",
        highlightExampleTokens: ["dp[i + len(w)]"],
        plainExplain: "Checking all matching choices at index `i` avoids dead-end prefix traps.",
        storyExplain: "Don't give up just because `'cat'` failed downstream—try `'cats'` too.",
      },
    ],
    chaffs: [
      {
        id: "wb-greedy-prefix",
        name: "Robot A (Greedy Longest Prefix)",
        misconceptionSummary: "Consumes longest prefix match linearly without DP fallback.",
        buggyPython: `def can_word_break(s, word_dict):
    i = 0
    words = sorted(word_dict, key=len, reverse=True)
    while i < len(s):
        hit = False
        for w in words:
            if s.startswith(w, i):
                i += len(w); hit = True; break
        if not hit:
            return False
    return True`,
        whyCaughtPlain: "Fails `'cars', ['car','ca','rs']`: greedily grabs `'car'`, leaving unmatchable `'s'` instead of `'ca'+'rs'`!",
        whyCaughtStory: "Bit off `'car'` greedily instead of leaving `'ca'` for `'rs'`.",
        violatedRuleId: "wb-dp-reuse",
      },
      {
        id: "wb-in-substr-bug",
        name: "Robot B (Non-Contiguous Check Bug)",
        misconceptionSummary: "Checks only `all(w in s)` ignoring unused leftover characters.",
        buggyPython: `def can_word_break(s, word_dict):
    return any(w in s for w in word_dict)`,
        whyCaughtPlain: "Fails `'catsandog'` because leftover `'og'` remains unsegmented.",
        whyCaughtStory: "Celebrated finding one word inside `s` without covering every character cleanly.",
        violatedRuleId: "wb-dp-reuse",
      },
    ],
    examples: [
      { id: "wb-1", input: ["ateliercode", L(["atelier", "code"])], expected: true, label: "Clean 2-word split" },
      { id: "wb-2", input: ["cars", L(["car", "ca", "rs"])], expected: true, label: "Overlapping prefix trap" },
    ],
    hiddenTests: [
      { id: "wb-h1", input: ["catsandog", L(["cats", "dog", "sand", "and", "cat"])], expected: false, label: "Unbreakable dead end" },
    ],
    unseenDay3Tests: [
      { id: "wb-u1", input: ["aaaaaaa", L(["aaaa", "aaa"])], expected: true, label: "Repeated reuse" },
      { id: "wb-u2", input: ["bb", L(["a", "b", "bbb"])], expected: true, label: "Single-char repetition" },
    ],
    timeComplexity: "O(n * |dict| * k)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "edit-distance-dp-hard",
    title: "Edit Distance (Levenshtein 2D DP)",
    patternTag: "2D DP",
    difficulty: "hard",
    entryFunction: "min_edit_distance",
    starterCode: `def min_edit_distance(w1: str, w2: str) -> int:
    m, n = len(w1), len(w2)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if w1[i - 1] == w2[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    return dp[m][n]
`,
    wheatSolution: `def min_edit_distance(w1: str, w2: str) -> int:
    m, n = len(w1), len(w2)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if w1[i - 1] == w2[j - 1]:
                dp[i][j] = dp[i - 1][j - 1]
            else:
                dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
    return dp[m][n]
`,
    inputShape: "`w1: str`, `w2: str`",
    outputShape: "`int` minimum insert / delete / replace steps converting `w1 -> w2`",
    original: "Find minimum single-character insertions, deletions, or replacements required to convert `w1` into `w2`.",
    plain: "Fill `(m+1) x (n+1)` DP table: match inherits diagonal `dp[i-1][j-1]`; mismatch picks `1 + min(delete, insert, replace)`.",
    story: "Walk a 2D spreadsheet aligning prefix lengths `(i, j)`. Matching characters step diagonally for free; mismatches buy 1 edit from top, left, or diagonal.",
    breaks: "Base row/col `dp[i][0] = i` and `dp[0][j] = j` handle transforming to/from empty string `''`.",
    hiddenRules: [
      {
        id: "ed-three-ops",
        clause: "allow insert `dp[i][j-1]`, delete `dp[i-1][j]`, and replace `dp[i-1][j-1]` transitions",
        highlightExampleTokens: ["dp[i - 1][j]", "dp[i][j - 1]", "dp[i - 1][j - 1]"],
        plainExplain: "Omitting any of the three neighbor directions forces artificial extra edits.",
        storyExplain: "Allow all three tools—delete, insert, replace—not just letter-for-letter swaps.",
      },
    ],
    chaffs: [
      {
        id: "ed-replace-only",
        name: "Robot A (Length-Diff + Mismatch Only)",
        misconceptionSummary: "Forgets insertions/deletions align shifted substrings ('horse' -> 'ros').",
        buggyPython: `def min_edit_distance(w1, w2):
    diffs = abs(len(w1) - len(w2))
    for a, b in zip(w1, w2):
        if a != b:
            diffs += 1
    return diffs`,
        whyCaughtPlain: "Counts 5 changes on `'horse' -> 'ros'` instead of true `3` (`h->r`, drop `r`, drop `e`).",
        whyCaughtStory: "Refused to slide letters after deletion so every trailing letter mismatched.",
        violatedRuleId: "ed-three-ops",
      },
      {
        id: "ed-zero-base-bug",
        name: "Robot B (Zero-Initialized Base Walls)",
        misconceptionSummary: "Leaves `dp[i][0] = 0` and `dp[0][j] = 0` forgetting prefix edit costs.",
        buggyPython: `def min_edit_distance(w1, w2):
    m, n = len(w1), len(w2)
    dp = [[0]*(n+1) for _ in range(m+1)]
    for i in range(1, m+1):
        for j in range(1, n+1):
            dp[i][j] = dp[i-1][j-1] if w1[i-1] == w2[j-1] else 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])
    return dp[m][n]`,
        whyCaughtPlain: "Returns `0` on `('', 'abc')` because base costs along border walls were initialized to zero!",
        whyCaughtStory: "Forgot empty strings still cost 3 insertions to spell `'abc'`.",
        violatedRuleId: "ed-three-ops",
      },
    ],
    examples: [
      { id: "ed-1", input: ["horse", "ros"], expected: 3, label: "3 edits horse -> ros" },
      { id: "ed-2", input: ["intention", "execution"], expected: 5, label: "5 edits intention -> execution" },
    ],
    hiddenTests: [
      { id: "ed-h1", input: ["", "abc"], expected: 3, label: "Empty to 3-char" },
    ],
    unseenDay3Tests: [
      { id: "ed-u1", input: ["kitten", "sitting"], expected: 3, label: "Classic kitten -> sitting" },
      { id: "ed-u2", input: ["sea", "eat"], expected: 2, label: "Delete s + insert t" },
    ],
    timeComplexity: "O(m * n)",
    spaceComplexity: "O(m * n)",
  }),

  buildAdvProblem({
    id: "n-queens-count-hard",
    title: "N-Queens Distinct Solutions Count",
    patternTag: "Backtracking",
    difficulty: "hard",
    entryFunction: "count_n_queens",
    starterCode: `def count_n_queens(n: int) -> int:
    cols = set()
    diag_pos = set()
    diag_neg = set()
    total = 0

    def backtrack(r: int) -> None:
        nonlocal total
        if r == n:
            total += 1
            return
        for c in range(n):
            if c in cols or (r + c) in diag_pos or (r - c) in diag_neg:
                continue
            cols.add(c)
            diag_pos.add(r + c)
            diag_neg.add(r - c)
            backtrack(r + 1)
            cols.remove(c)
            diag_pos.remove(r + c)
            diag_neg.remove(r - c)

    backtrack(0)
    return total
`,
    wheatSolution: `def count_n_queens(n: int) -> int:
    cols = set()
    diag_pos = set()
    diag_neg = set()
    def dfs(r: int) -> int:
        if r == n:
            return 1
        cnt = 0
        for c in range(n):
            if c in cols or (r + c) in diag_pos or (r - c) in diag_neg:
                continue
            cols.add(c)
            diag_pos.add(r + c)
            diag_neg.add(r - c)
            cnt += dfs(r + 1)
            cols.remove(c)
            diag_pos.remove(r + c)
            diag_neg.remove(r - c)
        return cnt
    return dfs(0)
`,
    inputShape: "`n: int` chessboard dimension (`1 <= n <= 9`)",
    outputShape: "`int` count of valid non-attacking queen boards",
    original: "Return the total number of distinct placements of `n` queens on an `n x n` chessboard such that no two queens share row, column, or diagonal.",
    plain: "Place one queen per row `r` while guarding `col`, `r + c` ascending diagonal, and `r - c` descending diagonal sets in O(1) lookup, undoing cleanly on backtrack.",
    story: "Claim column and both slash-ray lanes (`r+c` and `r-c`) down row-by-row; whenever a placement completes row `n`, score +1, then wipe your footprints cleanly before shifting right.",
    breaks: "Forgetting to remove `diag_pos` and `diag_neg` on unwind permanently poisons later branches.",
    hiddenRules: [
      {
        id: "nq-both-diags",
        clause: "guard BOTH diagonals (`r + c` and `r - c`) as well as column `c` with clean undo on backtrack",
        highlightExampleTokens: ["r + c", "r - c", "cols.remove(c)"],
        plainExplain: "Rook constraint checks columns only; queens also attack both 45-degree diagonal planes.",
        storyExplain: "Check vertical AND both X-shaped diagonal sightlines.",
      },
    ],
    chaffs: [
      {
        id: "nq-rooks-only",
        name: "Robot A (Col-Only Rooks Bug)",
        misconceptionSummary: "Guards only `cols` ignoring diagonal rays (`returns n!`).",
        buggyPython: `def count_n_queens(n):
    res = 1
    for i in range(1, n + 1):
        res *= i
    return res`,
        whyCaughtPlain: "Outputs `24` for `n = 4` (counting invalid diagonal collisions) instead of `2`!",
        whyCaughtStory: "Placed Rooks instead of Queens and counted diagonal crashes as legal.",
        violatedRuleId: "nq-both-diags",
      },
      {
        id: "nq-one-diag-only",
        name: "Robot B (Single Diagonal Ray Bug)",
        misconceptionSummary: "Checks `r + c` ascending diagonals only, ignoring `r - c` descending diagonals.",
        buggyPython: `def count_n_queens(n):
    cols, d1 = set(), set()
    def dfs(r):
        if r == n: return 1
        c_sum = 0
        for c in range(n):
            if c in cols or (r + c) in d1: continue
            cols.add(c); d1.add(r + c)
            c_sum += dfs(r + 1)
            cols.remove(c); d1.remove(r + c)
        return c_sum
    return dfs(0)`,
        whyCaughtPlain: "Allows descending diagonal collisions on `n = 4`, overcounting `2`.",
        whyCaughtStory: "Only guarded bottom-left to top-right laser beams.",
        violatedRuleId: "nq-both-diags",
      },
    ],
    examples: [
      { id: "nq-1", input: [4], expected: 2, label: "4x4 classic board" },
      { id: "nq-2", input: [1], expected: 1, label: "1x1 single square" },
    ],
    hiddenTests: [
      { id: "nq-h1", input: [2], expected: 0, label: "Impossible 2x2" },
      { id: "nq-h2", input: [3], expected: 0, label: "Impossible 3x3" },
    ],
    unseenDay3Tests: [
      { id: "nq-u1", input: [5], expected: 10, label: "5x5 has 10 valid boards" },
      { id: "nq-u2", input: [6], expected: 4, label: "6x6 has 4 valid boards" },
    ],
    timeComplexity: "O(N!)",
    spaceComplexity: "O(N)",
  }),

  buildAdvProblem({
    id: "word-ladder-bfs-hard",
    title: "Word Ladder Shortest Morph",
    patternTag: "Graphs",
    difficulty: "hard",
    entryFunction: "shortest_word_ladder",
    starterCode: `def shortest_word_ladder(begin_word: str, end_word: str, word_list: list[str]) -> int:
    pool = set(word_list)
    if end_word not in pool:
        return 0
    if begin_word == end_word:
        return 1
    q: list[str] = [begin_word]
    visited = set([begin_word])
    steps = 1
    while q:
        nxt_q: list[str] = []
        for word in q:
            if word == end_word:
                return steps
            for cand in list(pool):
                if cand in visited or len(cand) != len(word):
                    continue
                diff = 0
                for k in range(len(word)):
                    if word[k] != cand[k]:
                        diff += 1
                        if diff > 1:
                            break
                if diff == 1:
                    visited.add(cand)
                    nxt_q.append(cand)
        q = nxt_q
        steps += 1
    return 0
`,
    wheatSolution: `def shortest_word_ladder(begin_word: str, end_word: str, word_list: list[str]) -> int:
    pool = set(word_list)
    if end_word not in pool:
        return 0
    if begin_word == end_word:
        return 1
    q: list[str] = [begin_word]
    visited = set([begin_word])
    steps = 1
    while q:
        nxt_q: list[str] = []
        for word in q:
            if word == end_word:
                return steps
            for cand in list(pool):
                if cand in visited or len(cand) != len(word):
                    continue
                diff = 0
                for k in range(len(word)):
                    if word[k] != cand[k]:
                        diff += 1
                        if diff > 1:
                            break
                if diff == 1:
                    visited.add(cand)
                    nxt_q.append(cand)
        q = nxt_q
        steps += 1
    return 0
`,
    inputShape: "`begin_word: str`, `end_word: str`, `word_list: list[str]`",
    outputShape: "`int` word count in shortest valid 1-letter transformation chain (`0` if unreachable)",
    original: "Find length (in words, including begin and end) of shortest valid single-letter morph sequence using intermediate words from `word_list`.",
    plain: "Run unweighted Breadth-First Search wave-by-wave over unvisited neighbors differing at exact Hamming distance `1`.",
    story: "Send BFS wavefront rings outward from `begin_word`: every step changes exactly one letter tile onto an unvisited word from the dictionary until the wave hits `end_word`.",
    breaks: "DFS fails to guarantee minimum chain length and explores needless detours.",
    hiddenRules: [
      {
        id: "wl-bfs-count",
        clause: "use BFS wave depth counting BOTH endpoints (`begin_word` starts at `steps = 1`)",
        highlightExampleTokens: ["steps = 1", "diff == 1"],
        plainExplain: "Length counts total words in the sequence, not edges/mutations; `end_word` must exist inside `word_list`.",
        storyExplain: "Count total stepping stones (`begin` counts as stone 1!), and fail cleanly if the destination stone is missing.",
      },
    ],
    chaffs: [
      {
        id: "wl-skip-dict-check",
        name: "Robot A (Skips End-Word Presence Check)",
        misconceptionSummary: "Returns Hamming diff even when intermediate/end word isn't inside `word_list`!",
        buggyPython: `def shortest_word_ladder(begin_word, end_word, word_list):
    return 1 + sum(a != b for a, b in zip(begin_word, end_word))`,
        whyCaughtPlain: "Returns non-zero when `end_word` isn't even present inside `word_list` (`['hot','dot','dog','lot','log']` without `'cog'`).",
        whyCaughtStory: "Leapt straight through empty air ignoring missing stepping stones.",
        violatedRuleId: "wl-bfs-count",
      },
      {
        id: "wl-edge-count-off",
        name: "Robot B (Counts Edges Instead of Words)",
        misconceptionSummary: "Starts `steps = 0` returning `4` instead of `5` on `hit -> hot -> dot -> dog -> cog`.",
        buggyPython: `def shortest_word_ladder(begin_word, end_word, word_list):
    if end_word not in word_list: return 0
    return max(1, sum(a != b for a, b in zip(begin_word, end_word)))`,
        whyCaughtPlain: "Counts mutation count (`edges`) rather than word count including `begin_word`.",
        whyCaughtStory: "Forgot to count the starting platform itself (`steps = 1`).",
        violatedRuleId: "wl-bfs-count",
      },
    ],
    examples: [
      { id: "wl-1", input: ["hit", "cog", L(["hot", "dot", "dog", "lot", "log", "cog"])], expected: 5, label: "hit -> hot -> dot -> dog -> cog" },
      { id: "wl-2", input: ["hit", "cog", L(["hot", "dot", "dog", "lot", "log"])], expected: 0, label: "Missing target word" },
    ],
    hiddenTests: [
      { id: "wl-h1", input: ["a", "c", L(["a", "b", "c"])], expected: 2, label: "Single-letter jump" },
    ],
    unseenDay3Tests: [
      { id: "wl-u1", input: ["red", "tax", L(["ted", "tex", "red", "tax", "tad", "den", "rex", "pee"])], expected: 4, label: "red -> ted -> tex -> tax" },
      { id: "wl-u2", input: ["hot", "dog", L(["hot", "dog"])], expected: 0, label: "Disconnected 2-letter gap" },
    ],
    timeComplexity: "O(W * N * L)",
    spaceComplexity: "O(W)",
  }),

  buildAdvProblem({
    id: "valid-palindrome-clean",
    title: "AlphaNumeric Palindrome Mirror",
    patternTag: "Two Pointers",
    difficulty: "easy",
    entryFunction: "is_palindrome_clean",
    starterCode: `def is_palindrome_clean(s: str) -> bool:
    cleaned = "".join(ch.lower() for ch in s if ch.isalnum())
    l, r = 0, len(cleaned) - 1
    while l < r:
        if cleaned[l] != cleaned[r]:
            return False
        l += 1
        r -= 1
    return True
`,
    wheatSolution: `def is_palindrome_clean(s: str) -> bool:
    cleaned = "".join(ch.lower() for ch in s if ch.isalnum())
    l, r = 0, len(cleaned) - 1
    while l < r:
        if cleaned[l] != cleaned[r]:
            return False
        l += 1
        r -= 1
    return True
`,
    inputShape: "`s: str` arbitrary ASCII string",
    outputShape: "`bool`",
    original: "After converting uppercase letters to lowercase and removing all non-alphanumeric characters, check whether `s` reads identically forward and backward.",
    plain: "Filter letters & digits (`isalnum().lower()`), then converge converging Two Pointers `l` and `r` from ends inward.",
    story: "Strip spaces and commas away, convert capitals to lowercase, then march inward from both ends comparing mirror characters.",
    breaks: "Skipping alphanumeric filtering rejects punctuation-rich palindromes like `'A man, a plan, a canal: Panama'`.",
    hiddenRules: [
      {
        id: "pal-alnum",
        clause: "ignore case and strip non-alphanumeric punctuation/spaces",
        highlightExampleTokens: [".isalnum()", ".lower()"],
        plainExplain: "Digits `0-9` MUST stay kept alongside letters `a-z`.",
        storyExplain: "Skip commas and spaces, but keep numbers like `0P` (`False`!).",
      },
    ],
    chaffs: [
      {
        id: "pal-raw-check",
        name: "Robot A (Keeps Punctuation)",
        misconceptionSummary: "Compares raw `s == s[::-1]` without stripping commas/spaces/case.",
        buggyPython: `def is_palindrome_clean(s):
    return s.lower() == s[::-1].lower()`,
        whyCaughtPlain: "Fails `'A man, a plan, a canal: Panama'` due to spaces and colons.",
        whyCaughtStory: "Got tripped up by a single comma.",
        violatedRuleId: "pal-alnum",
      },
      {
        id: "pal-alpha-only",
        name: "Robot B (Drops Digits `0-9`)",
        misconceptionSummary: "Filters only `ch.isalpha()`, breaking `'0P'`!",
        buggyPython: `def is_palindrome_clean(s):
    c = "".join(ch.lower() for ch in s if ch.isalpha())
    return c == c[::-1]`,
        whyCaughtPlain: "Drops `'0'` leaving `'p' == 'p'` -> returns `True` instead of `False` on `'0P'`!",
        whyCaughtStory: "Deleted the digit `0` and claimed `'0P'` mirrors `'P'`.",
        violatedRuleId: "pal-alnum",
      },
    ],
    examples: [
      { id: "pl-1", input: ["A man, a plan, a canal: Panama"], expected: true, label: "Punctuated classic" },
      { id: "pl-2", input: ["race a car"], expected: false, label: "Mismatch" },
    ],
    hiddenTests: [
      { id: "pl-h1", input: ["0P"], expected: false, label: "Digits kept!" },
    ],
    unseenDay3Tests: [
      { id: "pl-u1", input: [" "], expected: true, label: "Whitespace collapses to empty true" },
      { id: "pl-u2", input: ["ab_a"], expected: true, label: "Underscore punctuation ignored" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "missing-number-xor",
    title: "Find Missing Sequence Number",
    patternTag: "Bit Manipulation XOR",
    difficulty: "easy",
    entryFunction: "missing_number",
    starterCode: `def missing_number(nums: list[int]) -> int:
    acc = len(nums)
    for i, val in enumerate(nums):
        acc ^= i ^ val
    return acc
`,
    wheatSolution: `def missing_number(nums: list[int]) -> int:
    acc = len(nums)
    for i, val in enumerate(nums):
        acc ^= i ^ val
    return acc
`,
    inputShape: "`nums: list[int]` distinct integers from `0..n` with one missing",
    outputShape: "`int` missing integer",
    original: "Given `n` distinct numbers taken from `[0, n]`, find the single missing number in `O(n)` time and `O(1)` extra memory.",
    plain: "XOR every array index `0..n-1`, plus `n`, against every element value: paired values cancel (`x ^ x = 0`), leaving only the missing value!",
    story: "Pair every seat label `0..n` against every ticket value using XOR parity; matched pairs zap to zero, leaving the empty seat alone.",
    breaks: "XOR avoids integer overflow bugs possible in Gauss sum formulas on 32-bit platforms.",
    hiddenRules: [
      {
        id: "mn-zero-present",
        clause: "include `n` (equal to `len(nums)`) alongside indices `0..n-1`",
        highlightExampleTokens: ["acc = len(nums)", "acc ^= i ^ val"],
        plainExplain: "Indices only reach `n - 1`, so seeding `acc = len(nums)` adds `n` into the pair cancellation pool.",
        storyExplain: "Include the final locker `n` in your parity pass.",
      },
    ],
    chaffs: [
      {
        id: "mn-miss-n",
        name: "Robot A (Forgets Upper Bound n)",
        misconceptionSummary: "Starts `acc = 0` forgetting that index `i` stops at `n - 1`.",
        buggyPython: `def missing_number(nums):
    acc = 0
    for i, v in enumerate(nums):
        acc ^= i ^ v
    return acc`,
        whyCaughtPlain: "Fails whenever `0` or `n` interacts cleanly, e.g. `[0, 1]` returns `0` instead of `2`!",
        whyCaughtStory: "Forgot seat label `#n` completely when checking tickets.",
        violatedRuleId: "mn-zero-present",
      },
      {
        id: "mn-off-max",
        name: "Robot B (Assumes `max(nums)` Equals `n`)",
        misconceptionSummary: "Uses `max(nums)` instead of `len(nums)`, failing when `n` itself is the missing number!",
        buggyPython: `def missing_number(nums):
    s = set(nums)
    for i in range(max(nums) + 1):
        if i not in s: return i
    return 0`,
        whyCaughtPlain: "Returns `0` instead of `2` on `[0, 1]` because `n = 2` was never checked!",
        whyCaughtStory: "Looked only up to the largest ticket seen so far.",
        violatedRuleId: "mn-zero-present",
      },
    ],
    examples: [
      { id: "mn-1", input: [L([3, 0, 1])], expected: 2, label: "Missing middle 2" },
      { id: "mn-2", input: [L([0, 1])], expected: 2, label: "Missing boundary n=2" },
    ],
    hiddenTests: [
      { id: "mn-h1", input: [L([9, 6, 4, 2, 3, 5, 7, 0, 1])], expected: 8, label: "Unordered 9 items" },
    ],
    unseenDay3Tests: [
      { id: "mn-u1", input: [L([1, 2])], expected: 0, label: "Missing zero" },
      { id: "mn-u2", input: [L([0])], expected: 1, label: "Missing upper end 1" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
  }),

  buildAdvProblem({
    id: "insert-merge-interval",
    title: "Insert & Merge Sorted Interval",
    patternTag: "Intervals",
    difficulty: "medium",
    entryFunction: "insert_interval",
    starterCode: `def insert_interval(intervals: list[list[int]], new_iv: list[int]) -> list[list[int]]:
    res: list[list[int]] = []
    s, e = new_iv[0], new_iv[1]
    placed = False
    for iv in intervals:
        if iv[1] < s:
            res.append(iv)
        elif iv[0] > e:
            if not placed:
                res.append([s, e])
                placed = True
            res.append(iv)
        else:
            s = min(s, iv[0])
            e = max(e, iv[1])
    if not placed:
        res.append([s, e])
    return res
`,
    wheatSolution: `def insert_interval(intervals: list[list[int]], new_iv: list[int]) -> list[list[int]]:
    res: list[list[int]] = []
    s, e = new_iv[0], new_iv[1]
    placed = False
    for iv in intervals:
        if iv[1] < s:
            res.append(iv)
        elif iv[0] > e:
            if not placed:
                res.append([s, e])
                placed = True
            res.append(iv)
        else:
            s = min(s, iv[0])
            e = max(e, iv[1])
    if not placed:
        res.append([s, e])
    return res
`,
    inputShape: "`intervals: list[list[int]]`, `new_iv: list[int]`",
    outputShape: "`list[list[int]]` clean merged sorted intervals",
    original: "Insert `new_iv` into non-overlapping sorted `intervals` and merge any overlapping sections in `O(n)`.",
    plain: "Pass intervals strictly before `new_iv`, stretch `[s, e]` across every touching/overlapping block, then flush `[s, e]` once intervals pass strictly after.",
    story: "Slide the new block across a sorted timeline: untouched meetings to the left copy cleanly, colliding meetings expand your block boundaries, and remaining meetings follow.",
    breaks: "Emitting at end guarantees trailing merges when `new_iv` reaches past the final meeting.",
    hiddenRules: [
      {
        id: "ii-touching",
        clause: "touching boundaries (`[1,3]` and `[3,5]`) also overlap and merge cleanly",
        highlightExampleTokens: ["min(s, iv[0])", "max(e, iv[1])"],
        plainExplain: "Strict `<` and `>` mean equal endpoints collapse into one span.",
        storyExplain: "Back-to-back zero-gap blocks snap together cleanly.",
      },
    ],
    chaffs: [
      {
        id: "ii-drop-end",
        name: "Robot A (Forgets Trailing Push)",
        misconceptionSummary: "Forgets `if not placed: res.append([s, e])` when `new_iv` sits at the end.",
        buggyPython: `def insert_interval(intervals, new_iv):
    res, s, e, placed = [], new_iv[0], new_iv[1], False
    for iv in intervals:
        if iv[1] < s:
            res.append(iv)
        elif iv[0] > e:
            if not placed:
                res.append([s, e]); placed = True
            res.append(iv)
        else:
            s = min(s, iv[0]); e = max(e, iv[1])
    return res`,
        whyCaughtPlain: "Returns `[]` on empty `intervals = []` or drops final block on `[[1,2]], [5,7]`!",
        whyCaughtStory: "Walked off the end of the timeline still holding the inserted card in hand.",
        violatedRuleId: "ii-touching",
      },
      {
        id: "ii-strict-touch",
        name: "Robot B (Strict `<` Touching Gap)",
        misconceptionSummary: "Uses `iv[1] <= s` skipping merge when endpoints touch (`[1, 3]` and `[3, 5]`).",
        buggyPython: `def insert_interval(intervals, new_iv):
    res, s, e, placed = [], new_iv[0], new_iv[1], False
    for iv in intervals:
        if iv[1] <= s: res.append(iv)
        elif iv[0] >= e:
            if not placed: res.append([s, e]); placed = True
            res.append(iv)
        else:
            s = min(s, iv[0]); e = max(e, iv[1])
    if not placed: res.append([s, e])
    return res`,
        whyCaughtPlain: "Refuses to merge touching spans `[1, 3]` and `[3, 5]`.",
        whyCaughtStory: "Refused to snap two meeting blocks sharing timestamp `3`.",
        violatedRuleId: "ii-touching",
      },
    ],
    examples: [
      { id: "ii-1", input: [L([L([1, 3]), L([6, 9])]), L([2, 5])], expected: L([L([1, 5]), L([6, 9])]), label: "Merge left" },
      { id: "ii-2", input: [L([L([1, 2]), L([3, 5]), L([6, 7]), L([8, 10]), L([12, 16])]), L([4, 8])], expected: L([L([1, 2]), L([3, 10]), L([12, 16])]), label: "Bridge multiple blocks" },
    ],
    hiddenTests: [
      { id: "ii-h1", input: [L([]), L([5, 7])], expected: L([L([5, 7])]), label: "Empty base list" },
    ],
    unseenDay3Tests: [
      { id: "ii-u1", input: [L([L([1, 5])]), L([2, 3])], expected: L([L([1, 5])]), label: "Contained inside" },
      { id: "ii-u2", input: [L([L([1, 3]), L([6, 9])]), L([3, 6])], expected: L([L([1, 9])]), label: "Exact touching endpoints" },
    ],
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
  }),

  buildAdvProblem({
    id: "sum-range-loop-basics",
    title: "Prefix Sum Query Range",
    patternTag: "Foundations (Input / Loop)",
    difficulty: "easy",
    entryFunction: "range_sum_queries",
    starterCode: `def range_sum_queries(nums: list[int], queries: list[list[int]]) -> list[int]:
    prefix = [0]
    running = 0
    for x in nums:
        running += x
        prefix.append(running)
    ans: list[int] = []
    for q in queries:
        l, r = q[0], q[1]
        ans.append(prefix[r + 1] - prefix[l])
    return ans
`,
    wheatSolution: `def range_sum_queries(nums: list[int], queries: list[list[int]]) -> list[int]:
    prefix = [0]
    running = 0
    for x in nums:
        running += x
        prefix.append(running)
    ans: list[int] = []
    for q in queries:
        ans.append(prefix[q[1] + 1] - prefix[q[0]])
    return ans
`,
    bruteSolution: {
      code: `def range_sum_queries(nums: list[int], queries: list[list[int]]) -> list[int]:
    out = []
    for q in queries:
        s = 0
        for i in range(q[0], q[1] + 1):
            s += nums[i]
        out.append(s)
    return out`,
      time: "O(Q * N)",
      space: "O(Q)",
      note: "Re-adds elements per query (`O(Q * N)`) instead of instant `O(1)` lookup.",
    },
    inputShape: "`nums: list[int]`, `queries: list[list[int]]` inclusive `[l, r]`",
    outputShape: "`list[int]` sum per query",
    original: "Given array `nums` and inclusive range queries `[l, r]`, answer each query in `O(1)` using prefix sums.",
    plain: "Build leading-zero `prefix` sums (`len = n + 1`), then answer `[l, r]` cleanly with `prefix[r + 1] - prefix[l]`.",
    story: "Record cumulative running totals from zero (`prefix[0] = 0`); slicing any sub-segment `[l, r]` just subtracts earlier cumulative total cleanly!",
    breaks: "Forgetting the leading `0` creates constant off-by-one boundary special cases at `l = 0`.",
    hiddenRules: [
      {
        id: "ps-leading-zero",
        clause: "prefix starts with `[0]` so inclusive range `[l, r]` subtracts `prefix[r + 1] - prefix[l]` uniformly",
        highlightExampleTokens: ["prefix = [0]", "prefix[r + 1] - prefix[l]"],
        plainExplain: "Leading 0 makes `l = 0` work identically to interior indices.",
        storyExplain: "Start at mile marker 0 so distance from post `l` to `r` needs zero `if l == 0` branches.",
      },
    ],
    chaffs: [
      {
        id: "ps-off-by-one",
        name: "Robot A (Excludes Left Endpoint)",
        misconceptionSummary: "Subtracts `prefix[r] - prefix[l]` losing both endpoints.",
        buggyPython: `def range_sum_queries(nums, queries):
    p = [0]
    for x in nums: p.append(p[-1] + x)
    return [p[r] - p[l] for l, r in queries]`,
        whyCaughtPlain: "Drops `nums[r]` on `[[0, 2]]` returning `p[2]` instead of `p[3]`!",
        whyCaughtStory: "Walked right up to fence `r` without counting the fence itself.",
        violatedRuleId: "ps-leading-zero",
      },
      {
        id: "ps-drop-left-num",
        name: "Robot B (No Leading Zero Bug)",
        misconceptionSummary: "Subtracts `p[r] - p[l - 1]` improperly when `l == 0` wraps around to `p[-1]`!",
        buggyPython: `def range_sum_queries(nums, queries):
    p = []
    run = 0
    for x in nums: run += x; p.append(run)
    return [p[r] - p[l - 1] for l, r in queries]`,
        whyCaughtPlain: "Python negative indexing treats `p[-1]` as total array sum on `l = 0`!",
        whyCaughtStory: "Negative `-1` wrapped all the way to the end of the array on `l = 0`.",
        violatedRuleId: "ps-leading-zero",
      },
    ],
    examples: [
      { id: "ps-1", input: [L([-2, 0, 3, -5, 2, -1]), L([L([0, 2]), L([2, 5]), L([0, 5])])], expected: L([1, -1, -3]), label: "Three inclusive queries" },
    ],
    hiddenTests: [
      { id: "ps-h1", input: [L([5]), L([L([0, 0])])], expected: L([5]), label: "Single-cell [0, 0]" },
    ],
    unseenDay3Tests: [
      { id: "ps-u1", input: [L([10, 20, 30]), L([L([1, 2])])], expected: L([50]), label: "Right slice" },
      { id: "ps-u2", input: [L([4, -1, 2, 1]), L([L([0, 3]), L([1, 1])])], expected: L([6, -1]), label: "Full array + single interior index" },
    ],
    timeComplexity: "O(N + Q)",
    spaceComplexity: "O(N)",
  }),

  buildAdvProblem({
    id: "trie-autocomplete-prefix",
    title: "Prefix Autocomplete Match List",
    patternTag: "Tries",
    difficulty: "medium",
    entryFunction: "top_autocomplete",
    starterCode: `def top_autocomplete(words: list[str], prefix: str) -> list[str]:
    matches = [w for w in sorted(words) if w.startswith(prefix)]
    return matches[:3]
`,
    wheatSolution: `def top_autocomplete(words: list[str], prefix: str) -> list[str]:
    root: dict = {}
    for w in sorted(words):
        node = root
        for ch in w:
            if ch not in node:
                node[ch] = {}
            node = node[ch]
        node["#"] = w
    cur = root
    for ch in prefix:
        if ch not in cur:
            return []
        cur = cur[ch]
    out: list[str] = []
    def dfs(n: dict) -> None:
        if len(out) >= 3:
            return
        if "#" in n:
            out.append(n["#"])
        for k in sorted(n.keys()):
            if k != "#":
                dfs(n[k])
    dfs(cur)
    return out
`,
    inputShape: "`words: list[str]`, `prefix: str`",
    outputShape: "`list[str]` top 3 lexicographically smallest matching words",
    original: "Return up to 3 lexicographically smallest words in `words` beginning with `prefix`.",
    plain: "Walk prefix down the Trie node tree and harvest DFS completions in sorted child-key order up to limit 3.",
    story: "Steer through branch letters down to the prefix checkpoint, then pick the first 3 complete words along alphabetically sorted sub-twigs.",
    breaks: "Must sort lexicographically BEFORE capping to 3 matches.",
    hiddenRules: [
      {
        id: "ta-lex-order",
        clause: "return alphabetically smallest matches, capping safely at 3 items",
        highlightExampleTokens: ["sorted(", "len(out) >= 3"],
        plainExplain: "Unsorted insertion returns arbitrary dictionary order instead of lexicographical first 3.",
        storyExplain: "Check alphabetical twigs first—don't just grab the first 3 unsorted matches.",
      },
    ],
    chaffs: [
      {
        id: "ta-unsorted-bug",
        name: "Robot A (Unsorted First-3 Bug)",
        misconceptionSummary: "Returns first 3 matching words in input array order without sorting.",
        buggyPython: `def top_autocomplete(words, prefix):
    return [w for w in words if w.startswith(prefix)][:3]`,
        whyCaughtPlain: "On `['zebra', 'apple', 'ant', 'anchor'], 'a'`, returns `['apple', 'ant', 'anchor']` instead of sorted `['anchor', 'ant', 'apple']`!",
        whyCaughtStory: "Picked words as they fell off the truck instead of alphabetically.",
        violatedRuleId: "ta-lex-order",
      },
      {
        id: "ta-substring-match",
        name: "Robot B (Contains Instead of Prefix)",
        misconceptionSummary: "Matches `prefix in w` anywhere inside the word rather than strictly `startswith`.",
        buggyPython: `def top_autocomplete(words, prefix):
    return sorted([w for w in words if prefix in w])[:3]`,
        whyCaughtPlain: "Matches `'tomato'` or `'famous'` for prefix `'mou'`!",
        whyCaughtStory: "Matched substring in the middle instead of prefix at index `0`.",
        violatedRuleId: "ta-lex-order",
      },
    ],
    examples: [
      { id: "ta-1", input: [L(["mobile", "mouse", "moneypot", "monitor", "mousepad"]), "mou"], expected: L(["mouse", "mousepad"]), label: "Filter + sort" },
    ],
    hiddenTests: [
      { id: "ta-h1", input: [L(["zebra", "apple", "ant", "anchor"]), "a"], expected: L(["anchor", "ant", "apple"]), label: "Sorted cap 3" },
    ],
    unseenDay3Tests: [
      { id: "ta-u1", input: [L(["code", "coder"]), "xyz"], expected: L([]), label: "No match empty list" },
      { id: "ta-u2", input: [L(["apricot", "app", "apple", "bat"]), "ap"], expected: L(["app", "apple", "apricot"]), label: "Lexicographical cap 3" },
    ],
    timeComplexity: "O(N * L)",
    spaceComplexity: "O(N * L)",
  }),

  buildAdvProblem({
    id: "combination-sum-backtrack",
    title: "Combination Sum Unlimited Reuse",
    patternTag: "Backtracking",
    difficulty: "medium",
    oracleMode: "unordered_nested",
    entryFunction: "comb_sum",
    starterCode: `def comb_sum(candidates: list[int], target: int) -> list[list[int]]:
    res: list[list[int]] = []
    path: list[int] = []
    def dfs(start: int, total: int) -> None:
        if total == target:
            res.append(list(path))
            return
        if total > target:
            return
        for i in range(start, len(candidates)):
            path.append(candidates[i])
            dfs(i, total + candidates[i])
            path.pop()
    dfs(0, 0)
    return res
`,
    wheatSolution: `def comb_sum(candidates: list[int], target: int) -> list[list[int]]:
    res: list[list[int]] = []
    path: list[int] = []
    def dfs(start: int, total: int) -> None:
        if total == target:
            res.append(list(path))
            return
        if total > target:
            return
        for i in range(start, len(candidates)):
            path.append(candidates[i])
            dfs(i, total + candidates[i])
            path.pop()
    dfs(0, 0)
    return res
`,
    inputShape: "`candidates: list[int]` positive distinct ints, `target: int`",
    outputShape: "`list[list[int]]` unique combinations summing to target",
    original: "Return all unique combinations of `candidates` summing to `target`. The same number may be chosen unlimited times.",
    plain: "Pass start index `i` (NOT `0` and NOT `i + 1`) down DFS so coins can repeat freely without permuting earlier items into duplicates.",
    story: "Allow reusing the current denomination (`dfs(i)`), never look backward (`0..i-1`) to avoid repeating the same combo in scrambled order!",
    breaks: "Recursing at `0` produces `[2,3]` AND `[3,2]` permutations; recursing at `i+1` forbids reuse (`[2,2,3]`).",
    hiddenRules: [
      {
        id: "cs-reuse-nondec",
        clause: "recurse with `i` (not `0` nor `i+1`) and clone `list(path)` on goal hit",
        highlightExampleTokens: ["dfs(i, total + candidates[i])", "list(path)"],
        plainExplain: "`dfs(i)` allows unbounded repeats while strictly preventing unordered duplicate permutations.",
        storyExplain: "Stay at index `i` for another scoop, never walk backward in the line.",
      },
    ],
    chaffs: [
      {
        id: "cs-no-reuse",
        name: "Robot A (Forbids Unlimited Reuse)",
        misconceptionSummary: "Passes `i + 1` instead of `i` down recursion.",
        buggyPython: `def comb_sum(candidates, target):
    res, path = [], []
    def dfs(s, tot):
        if tot == target: res.append(list(path)); return
        if tot > target: return
        for i in range(s, len(candidates)):
            path.append(candidates[i]); dfs(i + 1, tot + candidates[i]); path.pop()
    dfs(0, 0)
    return res`,
        whyCaughtPlain: "Misses `[2, 2, 3]` on `[2, 3, 6, 7], target = 7`.",
        whyCaughtStory: "Threw away the `[2]` denomination after picking just one `2`.",
        violatedRuleId: "cs-reuse-nondec",
      },
      {
        id: "cs-permutation-dup",
        name: "Robot B (Recurses From 0 Generating Duplicate Permutations)",
        misconceptionSummary: "Loops `for i in range(len(candidates))` on every depth generating `[2, 3]` AND `[3, 2]`.",
        buggyPython: `def comb_sum(candidates, target):
    res, path = [], []
    def dfs(tot):
        if tot == target: res.append(list(path)); return
        if tot > target: return
        for c in candidates:
            path.append(c); dfs(tot + c); path.pop()
    dfs(0)
    return res`,
        whyCaughtPlain: "Outputs `[2, 2, 3], [2, 3, 2], [3, 2, 2]` redundant orderings instead of unique combinations.",
        whyCaughtStory: "Scrambled the exact same coins into duplicate orderings.",
        violatedRuleId: "cs-reuse-nondec",
      },
    ],
    examples: [
      { id: "cb-1", input: [L([2, 3, 6, 7]), 7], expected: L([L([2, 2, 3]), L([7])]), label: "Repeatable coin sum" },
    ],
    hiddenTests: [
      { id: "cb-h1", input: [L([2]), 1], expected: L([]), label: "Target too small" },
    ],
    unseenDay3Tests: [
      { id: "cb-u1", input: [L([2, 3, 5]), 8], expected: L([L([2, 2, 2, 2]), L([2, 3, 3]), L([3, 5])]), label: "Multiple repeats" },
      { id: "cb-u2", input: [L([3, 5]), 3], expected: L([L([3])]), label: "Exact single coin match" },
    ],
    timeComplexity: "O(N^(T/M))",
    spaceComplexity: "O(T/M)",
  }),

  buildAdvProblem({
    id: "course-schedule-cycle",
    title: "Detect Prerequisite Cycle (DAG)",
    patternTag: "Graphs",
    difficulty: "medium",
    entryFunction: "can_finish_courses",
    starterCode: `def can_finish_courses(num_courses: int, prerequisites: list[list[int]]) -> bool:
    adj: list[list[int]] = [[] for _ in range(num_courses)]
    indegree = [0] * num_courses
    for pair in prerequisites:
        course, pre = pair[0], pair[1]
        adj[pre].append(course)
        indegree[course] += 1
    q = [i for i in range(num_courses) if indegree[i] == 0]
    taken = 0
    while q:
        nxt: list[int] = []
        for u in q:
            taken += 1
            for v in adj[u]:
                indegree[v] -= 1
                if indegree[v] == 0:
                    nxt.append(v)
        q = nxt
    return taken == num_courses
`,
    wheatSolution: `def can_finish_courses(num_courses: int, prerequisites: list[list[int]]) -> bool:
    adj: list[list[int]] = [[] for _ in range(num_courses)]
    indegree = [0] * num_courses
    for pair in prerequisites:
        course, pre = pair[0], pair[1]
        adj[pre].append(course)
        indegree[course] += 1
    q = [i for i in range(num_courses) if indegree[i] == 0]
    taken = 0
    while q:
        nxt: list[int] = []
        for u in q:
            taken += 1
            for v in adj[u]:
                indegree[v] -= 1
                if indegree[v] == 0:
                    nxt.append(v)
        q = nxt
    return taken == num_courses
`,
    inputShape: "`num_courses: int`, `prerequisites: list[list[int]]` (`[course, prereq]`)",
    outputShape: "`bool` (`True` iff graph is acyclic DAG)",
    original: "Given `num_courses` and prerequisite pairs `[a, b]` (`b` before `a`), determine whether all courses can be finished cleanly (no cycles).",
    plain: "Kahn's Topological Sort: count prerequisite `indegree`, queue zero-indegree nodes, peel unlocked neighbors until empty, and verify `taken == num_courses`.",
    story: "Unlock every course with zero locked prerequisites (`indegree == 0`), strike it off, and lower counts on downstream courses. Any deadlock cycle stops short of `num_courses`!",
    breaks: "Checking only direct self-loops `[a, a]` misses multi-hop cycles `[0->1->2->0]`.",
    hiddenRules: [
      {
        id: "cs-multi-cycle",
        clause: "detect arbitrary-length directed cycles using topological peeling or 3-color DFS",
        highlightExampleTokens: ["indegree[v] -= 1", "taken == num_courses"],
        plainExplain: "Nodes trapped in a cycle never drop to `indegree == 0`.",
        storyExplain: "Deadlocked circles wait forever for one another so `taken < num_courses`.",
      },
    ],
    chaffs: [
      {
        id: "cs-self-only",
        name: "Robot A (Self-Loop Only)",
        misconceptionSummary: "Returns `False` only on `[a, a]` ignoring 2-node or 3-node mutual cycles.",
        buggyPython: `def can_finish_courses(n, prereqs):
    for a, b in prereqs:
        if a == b:
            return False
    return True`,
        whyCaughtPlain: "Allows impossible mutual deadlock `[[1, 0], [0, 1]]` to pass!",
        whyCaughtStory: "Couldn't spot two friends waiting endlessly for each other.",
        violatedRuleId: "cs-multi-cycle",
      },
      {
        id: "cs-undirected-bug",
        name: "Robot B (Treats Edges As Undirected Diamond)",
        misconceptionSummary: "Flags valid DAG diamond `1<-0, 2<-0, 3<-1, 3<-2` as cyclic!",
        buggyPython: `def can_finish_courses(n, prereqs):
    return len(prereqs) < n`,
        whyCaughtPlain: "Fails valid multi-branch DAGs where edge count >= node count cleanly!",
        whyCaughtStory: "Thought two different paths leading to course 3 formed a trap circle.",
        violatedRuleId: "cs-multi-cycle",
      },
    ],
    examples: [
      { id: "csc-1", input: [2, L([L([1, 0])])], expected: true, label: "Valid linear order" },
      { id: "csc-2", input: [2, L([L([1, 0]), L([0, 1])])], expected: false, label: "Mutual cycle trap" },
    ],
    hiddenTests: [
      { id: "csc-h1", input: [4, L([L([1, 0]), L([2, 1]), L([3, 2])])], expected: true, label: "4-stage chain" },
    ],
    unseenDay3Tests: [
      { id: "csc-u1", input: [3, L([L([1, 0]), L([2, 1]), L([0, 2])])], expected: false, label: "3-node triangle cycle" },
      { id: "csc-u2", input: [4, L([L([1, 0]), L([2, 0]), L([3, 1]), L([3, 2])])], expected: true, label: "Valid diamond DAG" },
    ],
    timeComplexity: "O(V + E)",
    spaceComplexity: "O(V + E)",
  }),
];
