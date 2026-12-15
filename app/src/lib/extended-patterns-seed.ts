import type { TaggedPyValue, WorkbenchProblem } from "./schemas";

interface ProblemDraftInput {
  id: string;
  title: string;
  patternTag: string;
  difficulty: "easy" | "medium" | "hard";
  entryFunction: string;
  starterCode: string;
  wheatSolution: string;
  inputShape: string;
  outputShape: string;
  original: string;
  plain: string;
  story: string;
  breaks: string;
  hiddenRules: NonNullable<WorkbenchProblem["asked"]>["hiddenRules"];
  chaffs: WorkbenchProblem["chaffs"];
  examples: WorkbenchProblem["examples"];
  hiddenTests: WorkbenchProblem["hiddenTests"];
  unseenDay3Tests: WorkbenchProblem["unseenDay3Tests"];
  timeComplexity: string;
  spaceComplexity: string;
}

const pyList = (items: TaggedPyValue[]): TaggedPyValue => ({ __pyType: "list", items });

function buildProblem(d: ProblemDraftInput): WorkbenchProblem {
  const lineCount = Math.max(2, d.wheatSolution.trimEnd().split("\n").length);
  return {
    id: d.id,
    title: d.title,
    sourceRef: `14-Pattern Canon (${d.patternTag})`,
    patternTag: d.patternTag,
    difficulty: d.difficulty,
    mode: "function",
    entryFunction: d.entryFunction,
    oracleMode: "exact",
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
    solutions: [
      {
        level: "best",
        cleanCode: d.wheatSolution,
        subgoals: [
          {
            label: `Core ${d.patternTag} Pass`,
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
      },
    ],
    solutionRevealed: false,
    solvedUnaided: false,
    explainBackTier: "none",
    explainBackText: "",
    gotItConfirmed: false,
    reviewStepDays: 0,
  };
}

export const EXTENDED_PATTERN_PROBLEMS: WorkbenchProblem[] = [
  buildProblem({
    id: "two-sum-sorted-pointers",
    title: "Sorted Locker Converging Pair",
    patternTag: "Two Pointers",
    difficulty: "easy",
    entryFunction: "two_sum_sorted",
    starterCode: `def two_sum_sorted(nums, target):
    left = 0
    right = len(nums) - 1
    while left < right:
        total = nums[left] + nums[right]
        if total == target:
            return [left + 1, right + 1]
        if total < target:
            left += 1
        else:
            right -= 1
    return []
`,
    wheatSolution: `def two_sum_sorted(nums, target):
    left, right = 0, len(nums) - 1
    while left < right:
        s = nums[left] + nums[right]
        if s == target:
            return [left + 1, right + 1]
        if s < target:
            left += 1
        else:
            right -= 1
    return []
`,
    inputShape: "`nums: list[int]` (sorted ascending), `target: int`",
    outputShape: "`list[int]` of 1-based positions `[i1, i2]`",
    original:
      "Given a 1-indexed sorted ascending array `nums`, return two indices `[i1, i2]` (`i1 < i2`) whose values add up to `target`.",
    plain:
      "Place pointers at opposite ends (`left = 0`, `right = n - 1`). Move `left` right when sum is too small, `right` left when too large, and return 1-based `[left + 1, right + 1]`.",
    story:
      "Two calibrator calipers start at opposite doors of a sorted corridor and glide monotonically inward until their sum matches `target`.",
    breaks:
      "Breaks if you return 0-indexed `[left, right]`, or use `left <= right` on an array containing `target / 2` once (reusing one slot twice).",
    hiddenRules: [
      {
        id: "one-indexed",
        clause: "return 1-based positions `[left + 1, right + 1]`",
        highlightExampleTokens: ["+ 1"],
        plainExplain: "Sorted two-sum specs number positions starting at 1 rather than 0.",
        storyExplain: "Lockers are labeled Locker #1, Locker #2... starting from 1.",
      },
      {
        id: "strict-distinct",
        clause: "`left < right` forbids self-pairing",
        highlightExampleTokens: ["left < right"],
        plainExplain: "Stopping before pointers overlap prevents pairing an element with itself.",
        storyExplain: "Two inspectors cannot stand on the same tile simultaneously.",
      },
    ],
    chaffs: [
      {
        id: "zero-indexed-return",
        name: "Chaff A: Returns 0-indexed offsets",
        misconceptionSummary: "Forgets +1 for 1-based numbering.",
        buggyPython: `def two_sum_sorted(nums, target):
    left, right = 0, len(nums) - 1
    while left < right:
        s = nums[left] + nums[right]
        if s == target:
            return [left, right]
        if s < target:
            left += 1
        else:
            right -= 1
    return []
`,
        whyCaughtPlain: "Any valid pair exposes `[0, 1]` instead of `[1, 2]`.",
        whyCaughtStory: "Reports zero-based slots instead of 1-based corridor doors.",
        violatedRuleId: "one-indexed",
      },
      {
        id: "allow-same-index",
        name: "Chaff B: Allows `left <= right` self-pairing",
        misconceptionSummary: "Lets both pointers land on the same index.",
        buggyPython: `def two_sum_sorted(nums, target):
    left, right = 0, len(nums) - 1
    while left <= right:
        s = nums[left] + nums[right]
        if s == target:
            return [left + 1, right + 1]
        if s < target:
            left += 1
        else:
            right -= 1
    return []
`,
        whyCaughtPlain: "Fails when `nums = [2, 5, 10], target = 10` (`5 + 5`).",
        whyCaughtStory: "Clamps both caliper jaws onto one single slot.",
        violatedRuleId: "strict-distinct",
      },
    ],
    examples: [
      { id: "ts-e1", input: [pyList([2, 7, 11, 15]), 9], expected: pyList([1, 2]), label: "Front pair" },
      { id: "ts-e2", input: [pyList([2, 3, 4]), 6], expected: pyList([1, 3]), label: "Outer pair" },
    ],
    hiddenTests: [
      { id: "ts-h1", input: [pyList([2, 5, 10]), 10], expected: pyList([]), label: "No self-pair" },
    ],
    unseenDay3Tests: [
      { id: "ts-u1", input: [pyList([1, 4, 5, 9]), 10], expected: pyList([1, 4]), label: "Skip middle" },
      { id: "ts-u2", input: [pyList([-3, 0, 3, 5]), 0], expected: pyList([1, 3]), label: "Negative zeros" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(1)",
  }),
  buildProblem({
    id: "valid-brackets-stack",
    title: "Balanced Brackets Inspector",
    patternTag: "Stack & LIFO",
    difficulty: "easy",
    entryFunction: "is_valid_brackets",
    starterCode: `def is_valid_brackets(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in pairs:
            if not stack or stack[-1] != pairs[ch]:
                return False
            stack.pop()
        else:
            stack.append(ch)
    return len(stack) == 0
`,
    wheatSolution: `def is_valid_brackets(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return not stack
`,
    inputShape: "`s: str` containing `()[]{}`",
    outputShape: "`bool`",
    original:
      "Given string `s` of `()[]{}`, determine whether every opening bracket is closed by matching type in proper LIFO order.",
    plain:
      "Push openers onto `stack`. Each closer checks `stack[-1]` matches its partner and pops; at the end verify `stack` is empty.",
    story:
      "Nested shipping crates require closing the innermost lid before sealing the enclosing box.",
    breaks:
      "Breaks if you only count openers vs closers without checking order (`'([)]'`), or return `True` when trailing unclosed openers stay on `stack`.",
    hiddenRules: [
      {
        id: "lifo-order",
        clause: "closers must match top of stack in LIFO order",
        highlightExampleTokens: ["stack.pop()", "pairs[ch]"],
        plainExplain: "The latest opened bracket must close before older enclosing ones.",
        storyExplain: "Innermost crate lids close before outer crate lids.",
      },
      {
        id: "empty-stack-end",
        clause: "stack must end empty (`len(stack) == 0`)",
        highlightExampleTokens: ["len(stack) == 0", "not stack"],
        plainExplain: "Trailing `'((('` has zero mismatches mid-loop yet stays unclosed.",
        storyExplain: "Leftover open lids at shift end fail inspection.",
      },
    ],
    chaffs: [
      {
        id: "forgot-trailing-open",
        name: "Chaff A: Returns `True` blindly after loop",
        misconceptionSummary: "Forgets unclosed trailing openers.",
        buggyPython: `def is_valid_brackets(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return True
`,
        whyCaughtPlain: "Fails on `'(('` returning `True` cleanly instead of `False`.",
        whyCaughtStory: "Walks past unclosed open boxes.",
        violatedRuleId: "empty-stack-end",
      },
      {
        id: "counter-instead-of-stack",
        name: "Chaff B: Counts bracket tallies instead of LIFO stack",
        misconceptionSummary: "Assumes equal counts guarantee valid nesting.",
        buggyPython: `def is_valid_brackets(s):
    return s.count("(") == s.count(")") and s.count("[") == s.count("]") and s.count("{") == s.count("}")
`,
        whyCaughtPlain: "Fails on `'([)]'` and `')('`.",
        whyCaughtStory: "Counts matching parts without checking nesting order.",
        violatedRuleId: "lifo-order",
      },
    ],
    examples: [
      { id: "vb-e1", input: ["({[]})"], expected: true, label: "Nested balanced" },
      { id: "vb-e2", input: ["([)]"], expected: false, label: "Interleaved mismatch" },
    ],
    hiddenTests: [
      { id: "vb-h1", input: ["(("], expected: false, label: "Trailing unclosed" },
    ],
    unseenDay3Tests: [
      { id: "vb-u1", input: [")("], expected: false, label: "Leading closer" },
      { id: "vb-u2", input: [""], expected: true, label: "Empty balanced" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(N)",
  }),
  buildProblem({
    id: "binary-search-boundary",
    title: "Exact Target Bisector",
    patternTag: "Binary Search",
    difficulty: "easy",
    entryFunction: "search_target",
    starterCode: `def search_target(nums, target):
    lo = 0
    hi = len(nums) - 1
    while lo <= hi:
        mid = lo + (hi - lo) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
`,
    wheatSolution: `def search_target(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
`,
    inputShape: "`nums: list[int]` (sorted ascending), `target: int`",
    outputShape: "`int` index or `-1`",
    original:
      "Given ascending sorted integers `nums` and `target`, return `target`'s index in O(log N) time, or `-1` if missing.",
    plain:
      "Repeatedly bisect `[lo, hi]` with `while lo <= hi`, discarding left (`lo = mid + 1`) or right (`hi = mid - 1`) half cleanly.",
    story:
      "Slice a sorted index vault in half on each inspection pivot (`mid`) until the gauge hits `target` or bounds cross (`lo > hi`).",
    breaks:
      "Breaks if you write `while lo < hi:` (skips 1-item interval `[5], 5` or last element after shrinking) or start `hi = len(nums) - 2`.",
    hiddenRules: [
      {
        id: "inclusive-bound",
        clause: "`while lo <= hi` checks the converged 1-element interval",
        highlightExampleTokens: ["lo <= hi"],
        plainExplain: "When `lo == hi`, that remaining slot still hasn't been compared to `target`.",
        storyExplain: "Check the final uninspected slot before declaring missing.",
      },
    ],
    chaffs: [
      {
        id: "strict-lt-loop",
        name: "Chaff A: Uses `while lo < hi` skipping last slot",
        misconceptionSummary: "Stops loop one iteration too early.",
        buggyPython: `def search_target(nums, target):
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
`,
        whyCaughtPlain: "Fails on `[7]` with `target = 7` returning `-1`.",
        whyCaughtStory: "Stops when both calipers converge without peeking inside.",
        violatedRuleId: "inclusive-bound",
      },
      {
        id: "missed-tail-hi",
        name: "Chaff B: Initializes `hi = len(nums) - 2` missing rightmost slot",
        misconceptionSummary: "Excludes last array element from search range.",
        buggyPython: `def search_target(nums, target):
    lo, hi = 0, len(nums) - 2
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
`,
        whyCaughtPlain: "Misses rightmost target `[1, 4, 8, 12], 12`.",
        whyCaughtStory: "Locks the rightmost vault drawer outside range.",
      },
    ],
    examples: [
      { id: "bs-e1", input: [pyList([-1, 0, 3, 5, 9, 12]), 9], expected: 4, label: "Right half" },
      { id: "bs-e2", input: [pyList([-1, 0, 3, 5, 9, 12]), 2], expected: -1, label: "Missing target" },
    ],
    hiddenTests: [
      { id: "bs-h1", input: [pyList([7]), 7], expected: 0, label: "Single item converged" },
    ],
    unseenDay3Tests: [
      { id: "bs-u1", input: [pyList([1, 4, 8, 12]), 12], expected: 3, label: "Tail index" },
      { id: "bs-u2", input: [pyList([]), 5], expected: -1, label: "Empty slice" },
    ],
    timeComplexity: "O(log N)",
    spaceComplexity: "O(1)",
  }),
  buildProblem({
    id: "reverse-linked-chain",
    title: "Rewire Linked Node Chain",
    patternTag: "Linked List Pointers",
    difficulty: "easy",
    entryFunction: "reverse_list",
    starterCode: `def reverse_list(values):
    head = None
    for val in reversed(values):
        head = {"val": val, "next": head}

    prev = None
    cur = head
    while cur is not None:
        nxt = cur["next"]
        cur["next"] = prev
        prev = cur
        cur = nxt

    out = []
    node = prev
    while node is not None:
        out.append(node["val"])
        node = node["next"]
    return out
`,
    wheatSolution: `def reverse_list(values):
    head = None
    for val in reversed(values):
        head = {"val": val, "next": head}
    prev = None
    cur = head
    while cur is not None:
        nxt = cur["next"]
        cur["next"] = prev
        prev = cur
        cur = nxt
    out = []
    while prev is not None:
        out.append(prev["val"])
        prev = prev["next"]
    return out
`,
    inputShape: "`values: list[int]`",
    outputShape: "`list[int]` collected from reversed heap `next` chain",
    original:
      "Build a linked chain of node dicts from `values`, iteratively reverse `next` links in O(1) aux space, and return values.",
    plain:
      "Save `nxt = cur['next']` first, rewire `cur['next'] = prev`, then shift `prev = cur` and `cur = nxt`.",
    story:
      "Grab the next train car's handle with `nxt` BEFORE uncoupling `cur['next']` backward onto `prev`.",
    breaks:
      "Breaks immediately if you omit `nxt` and advance via `cur = cur['next']` after overwriting it with `prev` (walks backward onto None/prev and drops tail).",
    hiddenRules: [
      {
        id: "save-nxt",
        clause: "capture `nxt = cur['next']` before mutating `cur['next']`",
        highlightExampleTokens: ["nxt = cur[\"next\"]", "cur[\"next\"] = prev"],
        plainExplain: "Rewiring `cur['next']` first erases the only reference to remaining downstream nodes.",
        storyExplain: "Hold onto the trailing train before flipping coupling hooks.",
      },
    ],
    chaffs: [
      {
        id: "overwrite-before-save",
        name: "Chaff A: Overwrites `cur['next']` without saving `nxt`",
        misconceptionSummary: "Advances along overwritten backward link.",
        buggyPython: `def reverse_list(values):
    head = None
    for val in reversed(values):
        head = {"val": val, "next": head}
    prev = None
    cur = head
    while cur is not None:
        cur["next"] = prev
        prev = cur
        cur = cur["next"]
    out = []
    while prev is not None:
        out.append(prev["val"])
        prev = prev["next"]
    return out
`,
        whyCaughtPlain: "Loses tail after node 1 when `len(values) >= 2`.",
        whyCaughtStory: "Drops the rest of the train after detaching car 1.",
        violatedRuleId: "save-nxt",
      },
      {
        id: "drop-tail-bug",
        name: "Chaff B: Drops last element after reversing",
        misconceptionSummary: "Off-by-one stop condition.",
        buggyPython: `def reverse_list(values):
    return list(reversed(values[:-1])) if values else []
`,
        whyCaughtPlain: "Drops original last item whenever non-empty.",
        whyCaughtStory: "Leaves the caboose unlinked.",
      },
    ],
    examples: [
      { id: "ll-e1", input: [pyList([10, 20, 30, 40])], expected: pyList([40, 30, 20, 10]), label: "4-node chain" },
      { id: "ll-e2", input: [pyList([])], expected: pyList([]), label: "Empty chain" },
    ],
    hiddenTests: [
      { id: "ll-h1", input: [pyList([5, 10])], expected: pyList([10, 5]), label: "2-node swap" },
    ],
    unseenDay3Tests: [
      { id: "ll-u1", input: [pyList([99])], expected: pyList([99]), label: "Single node" },
      { id: "ll-u2", input: [pyList([1, 2, 3])], expected: pyList([3, 2, 1]), label: "Odd node chain" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(1) aux",
  }),
  buildProblem({
    id: "tree-max-depth-dfs",
    title: "Binary Tree Max Depth",
    patternTag: "Trees DFS",
    difficulty: "easy",
    entryFunction: "max_tree_depth",
    starterCode: `def max_tree_depth(level_order):
    n = len(level_order)

    def dfs(idx):
        if idx >= n or level_order[idx] is None:
            return 0
        left_h = dfs(2 * idx + 1)
        right_h = dfs(2 * idx + 2)
        return 1 + max(left_h, right_h)

    return dfs(0)
`,
    wheatSolution: `def max_tree_depth(level_order):
    def dfs(i):
        if i >= len(level_order) or level_order[i] is None:
            return 0
        return 1 + max(dfs(2 * i + 1), dfs(2 * i + 2))
    return dfs(0)
`,
    inputShape: "`level_order: list[int | None]`",
    outputShape: "`int` node depth",
    original:
      "Given binary tree level-order array `(int | None)[]`, compute maximum root-to-leaf depth via DFS.",
    plain:
      "Return 0 on `idx >= n` or `None`; otherwise return `1 + max(dfs(left), dfs(right))`.",
    story:
      "Descend both left and right stairwells via the recursion tower; each occupied floor adds `+1` atop its taller subtree.",
    breaks:
      "Breaks if you take `min` instead of `max` on asymmetric trees or count edges (`depth - 1`) returning `0` on a single root node.",
    hiddenRules: [
      {
        id: "none-base-case",
        clause: "out-of-range or `None` child returns `0` depth",
        highlightExampleTokens: ["is None", "return 0"],
        plainExplain: "Empty subtrees weigh 0 nodes; a leaf computes `1 + max(0, 0) = 1`.",
        storyExplain: "Empty slots add zero floors.",
      },
    ],
    chaffs: [
      {
        id: "min-instead-of-max",
        name: "Chaff A: Uses `min` instead of `max`",
        misconceptionSummary: "Measures shallowest branch instead of deepest.",
        buggyPython: `def max_tree_depth(level_order):
    def dfs(i):
        if i >= len(level_order) or level_order[i] is None:
            return 0
        return 1 + min(dfs(2 * i + 1), dfs(2 * i + 2))
    return dfs(0)
`,
        whyCaughtPlain: "On `[3, 9, 20, None, None, 15, 7]`, outputs `2` instead of `3`.",
        whyCaughtStory: "Reads the shorter wing height.",
      },
      {
        id: "edge-count-off-by-one",
        name: "Chaff B: Counts edges instead of nodes",
        misconceptionSummary: "Subtracts 1 yielding 0 for single-node tree.",
        buggyPython: `def max_tree_depth(level_order):
    def dfs(i):
        if i >= len(level_order) or level_order[i] is None:
            return 0
        return 1 + max(dfs(2 * i + 1), dfs(2 * i + 2))
    return max(0, dfs(0) - 1)
`,
        whyCaughtPlain: "Returns `0` for `[42]` instead of `1`.",
        whyCaughtStory: "Skips counting the ground floor.",
      },
    ],
    examples: [
      { id: "tr-e1", input: [pyList([3, 9, 20, null, null, 15, 7])], expected: 3, label: "Asymmetric depth 3" },
      { id: "tr-e2", input: [pyList([])], expected: 0, label: "Empty tree" },
    ],
    hiddenTests: [
      { id: "tr-h1", input: [pyList([42])], expected: 1, label: "Single root node" },
    ],
    unseenDay3Tests: [
      { id: "tr-u1", input: [pyList([1, null, 2])], expected: 2, label: "Right-skewed" },
      { id: "tr-u2", input: [pyList([1, 2, 3, 4])], expected: 3, label: "Left deepest" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(H)",
  }),
  buildProblem({
    id: "trie-prefix-match",
    title: "Prefix Directory Router",
    patternTag: "Tries / Prefix DAG",
    difficulty: "medium",
    entryFunction: "count_prefix_matches",
    starterCode: `def count_prefix_matches(words, prefixes):
    root = {}
    for w in words:
        node = root
        for ch in w:
            if ch not in node:
                node[ch] = {"_cnt": 0}
            node = node[ch]
            node["_cnt"] += 1

    ans = []
    for p in prefixes:
        node = root
        ok = True
        for ch in p:
            if ch not in node:
                ok = False
                break
            node = node[ch]
        ans.append(node["_cnt"] if ok else 0)
    return ans
`,
    wheatSolution: `def count_prefix_matches(words, prefixes):
    root = {}
    for w in words:
        node = root
        for ch in w:
            if ch not in node:
                node[ch] = {"_cnt": 0}
            node = node[ch]
            node["_cnt"] += 1
    out = []
    for p in prefixes:
        node = root
        for ch in p:
            if ch not in node:
                out.append(0)
                node = None
                break
            node = node[ch]
        if node is not None:
            out.append(node["_cnt"])
    return out
`,
    inputShape: "`words: list[str]`, `prefixes: list[str]`",
    outputShape: "`list[int]` matched word counts",
    original:
      "Build a character Trie storing pass counts per prefix stem and answer prefix count queries accurately.",
    plain:
      "Insert each word into nested character dicts incrementing `_cnt`, then walk each prefix string to read the shared stem count.",
    story:
      "Like highway exit signboards incrementing by 1 whenever a car passes that forkâ€”any prefix query reads the signboard at the end of the ramp.",
    breaks:
      "Breaks if you use `p in w` substring matching instead of prefix matching (`'ap' in 'map'`), or overwrite `_cnt = 1` instead of summing.",
    hiddenRules: [
      {
        id: "shared-prefix-cnt",
        clause: "each Trie edge node increments `_cnt` for words starting with that path",
        highlightExampleTokens: ["_cnt"],
        plainExplain: "Shared prefixes accumulate across all words traversing that edge.",
        storyExplain: "Every car taking that turn bumps the corridor sign counter.",
      },
    ],
    chaffs: [
      {
        id: "substring-instead-prefix",
        name: "Chaff A: Uses `p in w` substring check instead of prefix",
        misconceptionSummary: "Confuses substring containment with startsWith prefix.",
        buggyPython: `def count_prefix_matches(words, prefixes):
    return [sum(1 for w in words if p in w) for p in prefixes]
`,
        whyCaughtPlain: "Matches `'ap'` inside `'map'` incorrectly.",
        whyCaughtStory: "Confuses addresses ending in a word with addresses starting there.",
      },
      {
        id: "overwrite-cnt",
        name: "Chaff B: Resets `_cnt = 1` instead of incrementing",
        misconceptionSummary: "Overwrites shared prefix counter on second word.",
        buggyPython: `def count_prefix_matches(words, prefixes):
    root = {}
    for w in words:
        node = root
        for ch in w:
            node = node.setdefault(ch, {})
            node["_cnt"] = 1
    out = []
    for p in prefixes:
        node = root
        for ch in p:
            if ch not in node:
                out.append(0)
                node = None
                break
            node = node[ch]
        if node is not None:
            out.append(node.get("_cnt", 0))
    return out
`,
        whyCaughtPlain: "Reports `1` instead of `3` on shared stem `'ap'`.",
        whyCaughtStory: "Repaints `1` over the traffic tally instead of adding.",
        violatedRuleId: "shared-prefix-cnt",
      },
    ],
    examples: [
      {
        id: "tie-e1",
        input: [pyList(["apple", "app", "apt", "bat"]), pyList(["ap", "app", "ba", "cat"])],
        expected: pyList([3, 2, 1, 0]),
        label: "Shared prefixes",
      },
    ],
    hiddenTests: [
      {
        id: "tie-h1",
        input: [pyList(["map", "cap", "apple"]), pyList(["ap"])],
        expected: pyList([1]),
        label: "No mid-word match",
      },
    ],
    unseenDay3Tests: [
      { id: "tie-u1", input: [pyList([]), pyList(["x"])], expected: pyList([0]), label: "Empty vocab" },
      { id: "tie-u2", input: [pyList(["go", "goal"]), pyList(["go", "g"])], expected: pyList([2, 2]), label: "Full-word prefix" },
    ],
    timeComplexity: "O(sum len)",
    spaceComplexity: "O(sum len)",
  }),
  buildProblem({
    id: "kth-largest-heap",
    title: "Top-K Telemetry Gauge",
    patternTag: "Heap / Priority Queue",
    difficulty: "medium",
    entryFunction: "kth_largest",
    starterCode: `import heapq

def kth_largest(nums, k):
    min_heap = []
    for x in nums:
        heapq.heappush(min_heap, x)
        if len(min_heap) > k:
            heapq.heappop(min_heap)
    return min_heap[0]
`,
    wheatSolution: `import heapq

def kth_largest(nums, k):
    h = []
    for x in nums:
        heapq.heappush(h, x)
        if len(h) > k:
            heapq.heappop(h)
    return h[0]
`,
    inputShape: "`nums: list[int]`, `k: int` (`1 <= k <= len(nums)`)",
    outputShape: "`int` kth largest element",
    original:
      "Return the `k`th largest element in `nums` (counting duplicates in sorted order) using a size-`k` min-heap.",
    plain:
      "Maintain a `k`-element `heapq` min-heap so smallest overflows pop off; when complete, `min_heap[0]` is the `k`th largest.",
    story:
      "A VIP podium holds the top `k` tallest items, evicting the shortest whenever size crosses `k`â€”the `k`th winner stands at gate `[0]`.",
    breaks:
      "Breaks if you use `set(nums)` (discards valid duplicate rankings) or pop when `len >= k`.",
    hiddenRules: [
      {
        id: "size-k-gate",
        clause: "keep heap length capped at `k` via `> k` pop guard",
        highlightExampleTokens: ["len(min_heap) > k", "heappop"],
        plainExplain: "The `k` largest values survive in `min_heap`, putting the minimum of those `k` right at index 0.",
        storyExplain: "Keep exactly `k` heavyweights inside the gate.",
      },
    ],
    chaffs: [
      {
        id: "dedup-set-bug",
        name: "Chaff A: Uses `set(nums)` removing duplicates",
        misconceptionSummary: "Deduplicates values before selecting kth rank.",
        buggyPython: `def kth_largest(nums, k):
    return sorted(set(nums))[-k]
`,
        whyCaughtPlain: "Fails on `[3, 2, 3, 1, 2, 4, 5, 5, 6], k = 4`.",
        whyCaughtStory: "Throws out twin scores that count toward kth placement.",
      },
      {
        id: "k-minus-1-evict",
        name: "Chaff B: Pops at `>= k` leaving size `k - 1`",
        misconceptionSummary: "Off-by-one eviction threshold.",
        buggyPython: `import heapq

def kth_largest(nums, k):
    h = []
    for x in nums:
        heapq.heappush(h, x)
        if len(h) >= k and len(h) > 1:
            heapq.heappop(h)
    return h[0]
`,
        whyCaughtPlain: "Evicts valid candidates leaving fewer than `k` values.",
        whyCaughtStory: "Evicts podium guests before `k` seats are full.",
        violatedRuleId: "size-k-gate",
      },
    ],
    examples: [
      { id: "hp-e1", input: [pyList([3, 2, 1, 5, 6, 4]), 2], expected: 5, label: "Distinct array" },
      { id: "hp-e2", input: [pyList([3, 2, 3, 1, 2, 4, 5, 5, 6]), 4], expected: 4, label: "Duplicate 5s" },
    ],
    hiddenTests: [
      { id: "hp-h1", input: [pyList([5, 5, 5]), 2], expected: 5, label: "All equal items" },
    ],
    unseenDay3Tests: [
      { id: "hp-u1", input: [pyList([9]), 1], expected: 9, label: "Single item" },
      { id: "hp-u2", input: [pyList([-2, -1, 0]), 2], expected: -1, label: "Negatives" },
    ],
    timeComplexity: "O(N log K)",
    spaceComplexity: "O(K)",
  }),
  buildProblem({
    id: "subset-combinations-dfs",
    title: "Power-Set State Explorer",
    patternTag: "Backtracking",
    difficulty: "medium",
    entryFunction: "all_subsets",
    starterCode: `def all_subsets(nums):
    res = []
    path = []

    def backtrack(i):
        if i == len(nums):
            res.append(path.copy())
            return
        path.append(nums[i])
        backtrack(i + 1)
        path.pop()
        backtrack(i + 1)

    backtrack(0)
    return res
`,
    wheatSolution: `def all_subsets(nums):
    res = []
    path = []
    def dfs(i):
        if i == len(nums):
            res.append(list(path))
            return
        path.append(nums[i])
        dfs(i + 1)
        path.pop()
        dfs(i + 1)
    dfs(0)
    return res
`,
    inputShape: "`nums: list[int]`",
    outputShape: "`list[list[int]]` all `2^N` subsets",
    original:
      "Given distinct integers `nums`, enumerate every subset in include-then-exclude DFS order using clean backtracking state rollback.",
    plain:
      "Push `nums[i]`, recurse deeper, call `path.pop()`, recurse exclude branch, and append `path.copy()` at leaf `i == len(nums)`.",
    story:
      "Take a Polaroid copy (`path.copy()`) at each leaf; otherwise erasing via `.pop()` erases shared references in `res`.",
    breaks:
      "Breaks catastrophically if you write `res.append(path)` without `.copy()` (every saved list empties cleanly to `[]` at termination) or omit `path.pop()`.",
    hiddenRules: [
      {
        id: "copy-on-leaf",
        clause: "append a fresh copy `path.copy()` rather than mutable alias `path`",
        highlightExampleTokens: ["path.copy()", "list(path)"],
        plainExplain: "Shared list references mutate in-place during downstream `.pop()` cleanup.",
        storyExplain: "File a copy of the list instead of pointing every slot to the same erasing whiteboard.",
      },
    ],
    chaffs: [
      {
        id: "shared-path-ref-alias",
        name: "Chaff A: Appends `path` alias without `.copy()`",
        misconceptionSummary: "Forgets Python lists append by reference.",
        buggyPython: `def all_subsets(nums):
    res, path = [], []
    def dfs(i):
        if i == len(nums):
            res.append(path)
            return
        path.append(nums[i])
        dfs(i + 1)
        path.pop()
        dfs(i + 1)
    dfs(0)
    return res
`,
        whyCaughtPlain: "Every entry mutates to `[]` by function return.",
        whyCaughtStory: "Erasing the live `path` board wipes every saved entry.",
        violatedRuleId: "copy-on-leaf",
      },
      {
        id: "missing-pop-undo",
        name: "Chaff B: Omits `path.pop()` before skip branch",
        misconceptionSummary: "Forgets backtracking state rollback.",
        buggyPython: `def all_subsets(nums):
    res, path = [], []
    def dfs(i):
        if i == len(nums):
            res.append(path.copy())
            return
        path.append(nums[i])
        dfs(i + 1)
        dfs(i + 1)
    dfs(0)
    return res
`,
        whyCaughtPlain: "Includes stale items on the exclude branch.",
        whyCaughtStory: "Forgets to empty the tray before taking the empty fork.",
      },
    ],
    examples: [
      {
        id: "bt-e1",
        input: [pyList([1, 2])],
        expected: pyList([pyList([1, 2]), pyList([1]), pyList([2]), pyList([])]),
        label: "2-item power set",
      },
    ],
    hiddenTests: [
      { id: "bt-h1", input: [pyList([7])], expected: pyList([pyList([7]), pyList([])]), label: "Single item toggle" },
    ],
    unseenDay3Tests: [
      { id: "bt-u1", input: [pyList([])], expected: pyList([pyList([])]), label: "Empty power set" },
      { id: "bt-u2", input: [pyList([3, 4])], expected: pyList([pyList([3, 4]), pyList([3]), pyList([4]), pyList([])]), label: "Order preserved" },
    ],
    timeComplexity: "O(N * 2^N)",
    spaceComplexity: "O(N)",
  }),
  buildProblem({
    id: "house-robber-dp",
    title: "Non-Adjacent Ledger Sum",
    patternTag: "1-D Dynamic Programming",
    difficulty: "medium",
    entryFunction: "max_non_adjacent",
    starterCode: `def max_non_adjacent(nums):
    prev2 = 0
    prev1 = 0
    for val in nums:
        best = max(prev1, prev2 + val)
        prev2 = prev1
        prev1 = best
    return prev1
`,
    wheatSolution: `def max_non_adjacent(nums):
    prev2, prev1 = 0, 0
    for x in nums:
        prev2, prev1 = prev1, max(prev1, prev2 + x)
    return prev1
`,
    inputShape: "`nums: list[int]`",
    outputShape: "`int` maximum non-adjacent sum",
    original:
      "Find the highest total sum possible from `nums` without choosing any two neighboring indices.",
    plain:
      "Track rolling states `prev2` and `prev1`: each slot maximizes `max(prev1, prev2 + val)` then rolls forward.",
    story:
      "Sometimes skipping TWO small adjacent vaults lets you collect both huge ends (`[2, 1, 1, 2] -> 4`).",
    breaks:
      "Breaks if you greedily add every even vs odd index (`[2, 1, 1, 2]` gives 3 instead of 4) or overwrite `prev1` before copying it to `prev2`.",
    hiddenRules: [
      {
        id: "no-greedy-alternation",
        clause: "recurrence compares skip (`prev1`) vs take (`prev2 + val`)",
        highlightExampleTokens: ["max(prev1, prev2 + val)", "prev2 + x"],
        plainExplain: "Skipping two items consecutively (`[2, 1, 1, 2]`) yields `2 + 2 = 4`, beating strict odd/even alternating.",
        storyExplain: "Allow double skips whenever the ends beat middle slots.",
      },
    ],
    chaffs: [
      {
        id: "even-odd-greedy",
        name: "Chaff A: Sums strict even vs odd indices",
        misconceptionSummary: "Assumes optimal solution alternates every index.",
        buggyPython: `def max_non_adjacent(nums):
    return max(sum(nums[0::2]), sum(nums[1::2]))
`,
        whyCaughtPlain: "On `[2, 1, 1, 2]`, reports `3` instead of `4`.",
        whyCaughtStory: "Locks blindly into checkerboard alternation.",
        violatedRuleId: "no-greedy-alternation",
      },
      {
        id: "shift-order-overwrite",
        name: "Chaff B: Overwrites `prev1` before updating `prev2`",
        misconceptionSummary: "Sequential assignment bug corrupts rolling DP window.",
        buggyPython: `def max_non_adjacent(nums):
    prev2, prev1 = 0, 0
    for val in nums:
        prev1 = max(prev1, prev2 + val)
        prev2 = prev1
    return prev1
`,
        whyCaughtPlain: "Lets consecutive slots compound into `prev2`.",
        whyCaughtStory: "Updates both registers in wrong sequence.",
      },
    ],
    examples: [
      { id: "dp1-e1", input: [pyList([2, 7, 9, 3, 1])], expected: 12, label: "Standard" },
      { id: "dp1-e2", input: [pyList([2, 1, 1, 2])], expected: 4, label: "Double skip classic" },
    ],
    hiddenTests: [
      { id: "dp1-h1", input: [pyList([10, 1, 1, 10])], expected: 20, label: "Outer skip" },
    ],
    unseenDay3Tests: [
      { id: "dp1-u1", input: [pyList([])], expected: 0, label: "Empty" },
      { id: "dp1-u2", input: [pyList([5])], expected: 5, label: "Single vault" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(1)",
  }),
  buildProblem({
    id: "unique-grid-paths-dp",
    title: "Lattice Route Counter",
    patternTag: "2-D Grid DP",
    difficulty: "medium",
    entryFunction: "count_grid_paths",
    starterCode: `def count_grid_paths(rows, cols):
    if rows <= 0 or cols <= 0:
        return 0
    dp = [[1] * cols for _ in range(rows)]
    for r in range(1, rows):
        for c in range(1, cols):
            dp[r][c] = dp[r - 1][c] + dp[r][c - 1]
    return dp[rows - 1][cols - 1]
`,
    wheatSolution: `def count_grid_paths(rows, cols):
    if rows <= 0 or cols <= 0:
        return 0
    row = [1] * cols
    for _ in range(1, rows):
        for c in range(1, cols):
            row[c] += row[c - 1]
    return row[-1]
`,
    inputShape: "`rows: int`, `cols: int`",
    outputShape: "`int` unique Down/Right grid paths",
    original:
      "Count unique routes from top-left `(0, 0)` to bottom-right `(rows - 1, cols - 1)` moving only Down or Right.",
    plain:
      "Initialize base row/col boundary to 1 route each, then compute `dp[r][c] = dp[r-1][c] + dp[r][c-1]` across interior tiles.",
    story:
      "Walkers enter each square solely from above or left; summing those two inflows yields every route to that corner.",
    breaks:
      "Breaks immediately if you allocate rows using `[[1]*cols]*rows` (shared row reference aliasing mutates all rows on write!) or zero outer walls.",
    hiddenRules: [
      {
        id: "edge-base-ones",
        clause: "allocate independent rows `for _ in range(rows)` with `1` boundaries",
        highlightExampleTokens: ["[1] * cols", "range(rows)"],
        plainExplain: "List multiplication `[[1]*cols]*rows` copies row pointers, causing cross-row mutation bugs.",
        storyExplain: "Every hallway floor needs its own separate ledger sheet.",
      },
    ],
    chaffs: [
      {
        id: "swapped-dims-bug",
        name: "Chaff A: Swaps `rows` and `cols` when allocating grid",
        misconceptionSummary: "Passes square matrices (`4x4`) but crashes/fails rectangular grids (`3x4`).",
        buggyPython: `def count_grid_paths(rows, cols):
    if rows <= 0 or cols <= 0:
        return 0
    dp = [[1] * rows for _ in range(cols)]
    for r in range(1, rows):
        for c in range(1, cols):
            dp[r][c] = dp[r - 1][c] + dp[r][c - 1]
    return dp[rows - 1][cols - 1]
`,
        whyCaughtPlain: "Works on `[2, 2]` and `[4, 4]`, then crashes with IndexError on `[3, 4]` when `rows != cols`.",
        whyCaughtStory: "Draws a 4x3 sideways floorplan and steps outside the blueprint wall on rectangular buildings.",
        violatedRuleId: "edge-base-ones",
      },
      {
        id: "zero-walls-bug",
        name: "Chaff B: Leaves top and left borders at 0",
        misconceptionSummary: "Only seeds `dp[0][0] = 1` forgetting edge boundaries.",
        buggyPython: `def count_grid_paths(rows, cols):
    if rows <= 0 or cols <= 0:
        return 0
    dp = [[0] * cols for _ in range(rows)]
    dp[0][0] = 1
    for r in range(1, rows):
        for c in range(1, cols):
            dp[r][c] = dp[r - 1][c] + dp[r][c - 1]
    return dp[rows - 1][cols - 1]
`,
        whyCaughtPlain: "Outputs `0` for all `rows >= 2, cols >= 2`.",
        whyCaughtStory: "No routes feed down the top/left corridors.",
      },
    ],
    examples: [
      { id: "dp2-e1", input: [3, 4], expected: 10, label: "3x4 grid" },
      { id: "dp2-e2", input: [3, 7], expected: 28, label: "3x7 classic" },
    ],
    hiddenTests: [
      { id: "dp2-h1", input: [2, 2], expected: 2, label: "Smallest 2x2" },
    ],
    unseenDay3Tests: [
      { id: "dp2-u1", input: [1, 5], expected: 1, label: "1D corridor" },
      { id: "dp2-u2", input: [4, 4], expected: 20, label: "4x4 square" },
    ],
    timeComplexity: "O(R*C)",
    spaceComplexity: "O(C)",
  }),
  buildProblem({
    id: "merge-overlapping-intervals",
    title: "Coalesce Time Windows",
    patternTag: "Intervals & Greedy",
    difficulty: "medium",
    entryFunction: "merge_intervals",
    starterCode: `def merge_intervals(intervals):
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda pair: pair[0])
    merged = [[ordered[0][0], ordered[0][1]]]
    for start, end in ordered[1:]:
        if start <= merged[-1][1]:
            if end > merged[-1][1]:
                merged[-1][1] = end
        else:
            merged.append([start, end])
    return merged
`,
    wheatSolution: `def merge_intervals(intervals):
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda p: (p[0], p[1]))
    res = [list(ordered[0])]
    for s, e in ordered[1:]:
        if s <= res[-1][1]:
            res[-1][1] = max(res[-1][1], e)
        else:
            res.append([s, e])
    return res
`,
    inputShape: "`intervals: list[list[int]]`",
    outputShape: "`list[list[int]]` coalesced sorted spans",
    original:
      "Given intervals `[start, end]`, sort by start and merge all overlapping or touching intervals cleanly.",
    plain:
      "Sort spans ascending, then stretch the previous merged interval's right edge with `max(prev_end, cur_end)` whenever `cur_start <= prev_end`.",
    story:
      "Weld adjacent bookings together while taking the wider `max` finish time so enclosed short spans never shrink longer bookings.",
    breaks:
      "Breaks if you overwrite `merged[-1][1] = end` without `max()` (`[[1, 6], [2, 4]]` truncates to `[1, 4]`), or use `<` instead of `<=` (`[1, 4], [4, 5]`).",
    hiddenRules: [
      {
        id: "max-end-guard",
        clause: "extend with `max(prev_end, end)` for nested spans",
        highlightExampleTokens: ["end > merged[-1][1]", "max("],
        plainExplain: "Enclosed sub-intervals must preserve the larger enclosing right endpoint.",
        storyExplain: "Short afternoon appointments cannot chop off all-day meetings.",
      },
    ],
    chaffs: [
      {
        id: "overwrite-end-no-max",
        name: "Chaff A: Blindly assigns `res[-1][1] = e` without `max()`",
        misconceptionSummary: "Shrinks merged interval on enclosed sub-intervals.",
        buggyPython: `def merge_intervals(intervals):
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda p: p[0])
    res = [list(ordered[0])]
    for s, e in ordered[1:]:
        if s <= res[-1][1]:
            res[-1][1] = e
        else:
            res.append([s, e])
    return res
`,
        whyCaughtPlain: "Fails on `[[1, 6], [2, 4]]` shrinking to `[[1, 4]]`.",
        whyCaughtStory: "Short enclosed block chops off end time.",
        violatedRuleId: "max-end-guard",
      },
      {
        id: "strict-lt-touching-bug",
        name: "Chaff B: Uses `<` failing touching `[1, 4], [4, 5]`",
        misconceptionSummary: "Treats shared seam endpoints as disjoint.",
        buggyPython: `def merge_intervals(intervals):
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda p: p[0])
    res = [list(ordered[0])]
    for s, e in ordered[1:]:
        if s < res[-1][1]:
            res[-1][1] = max(res[-1][1], e)
        else:
            res.append([s, e])
    return res
`,
        whyCaughtPlain: "Leaves `[1, 4], [4, 5]` unmerged.",
        whyCaughtStory: "Misses bookings meeting at the exact same minute.",
      },
    ],
    examples: [
      {
        id: "iv-e1",
        input: [pyList([pyList([1, 3]), pyList([2, 6]), pyList([8, 10]), pyList([15, 18])])],
        expected: pyList([pyList([1, 6]), pyList([8, 10]), pyList([15, 18])]),
        label: "Overlaps",
      },
      {
        id: "iv-e2",
        input: [pyList([pyList([1, 4]), pyList([4, 5])])],
        expected: pyList([pyList([1, 5])]),
        label: "Touching boundaries",
      },
    ],
    hiddenTests: [
      {
        id: "iv-h1",
        input: [pyList([pyList([1, 6]), pyList([2, 4])])],
        expected: pyList([pyList([1, 6])]),
        label: "Enclosed span",
      },
    ],
    unseenDay3Tests: [
      {
        id: "iv-u1",
        input: [pyList([pyList([5, 8]), pyList([1, 3])])],
        expected: pyList([pyList([1, 3]), pyList([5, 8])]),
        label: "Unsorted",
      },
      { id: "iv-u2", input: [pyList([])], expected: pyList([]), label: "Empty" },
    ],
    timeComplexity: "O(N log N)",
    spaceComplexity: "O(N)",
  }),
  buildProblem({
    id: "single-unique-xor",
    title: "Odd Parity Beacon (XOR)",
    patternTag: "Bit Manipulation",
    difficulty: "easy",
    entryFunction: "single_number",
    starterCode: `def single_number(nums):
    acc = 0
    for x in nums:
        acc ^= x
    return acc
`,
    wheatSolution: `def single_number(nums):
    res = 0
    for x in nums:
        res ^= x
    return res
`,
    inputShape: "`nums: list[int]`",
    outputShape: "`int` unique unpaired element",
    original:
      "Every element appears twice except one unique element. Find that lone value in O(N) time and O(1) space.",
    plain:
      "XOR every value into `acc ^= x`; every matching duplicate pairs cancels its bits (`x ^ x == 0`), leaving only the unique number.",
    story:
      "Twin values toggle switches back OFF; the single odd visitor leaves its binary beacon lit inside `acc`.",
    breaks:
      "Breaks if you use bitwise OR `|=` (bits never cancel) or apply `abs(x)` breaking negative sign recovery (`-7`).",
    hiddenRules: [
      {
        id: "xor-identity",
        clause: "`x ^ x == 0` in single O(1) accumulator",
        highlightExampleTokens: ["^="],
        plainExplain: "XOR cancellation works identically for duplicates appearing anywhere in the list.",
        storyExplain: "Matched pairs extinguish their own bits automatically.",
      },
    ],
    chaffs: [
      {
        id: "or-instead-of-xor",
        name: "Chaff A: Uses bitwise OR `|=` instead of `^=`",
        misconceptionSummary: "OR latches bits on without canceling pairs.",
        buggyPython: `def single_number(nums):
    acc = 0
    for x in nums:
        acc |= x
    return acc
`,
        whyCaughtPlain: "Outputs `7` on `[4, 1, 2, 1, 2]` instead of `4`.",
        whyCaughtStory: "Leaves paired bit switches latched ON forever.",
        violatedRuleId: "xor-identity",
      },
      {
        id: "abs-sign-loss",
        name: "Chaff B: Wraps `abs(x)` breaking negatives",
        misconceptionSummary: "Destroys sign bit on negative values.",
        buggyPython: `def single_number(nums):
    acc = 0
    for x in nums:
        acc ^= abs(x)
    return acc
`,
        whyCaughtPlain: "Returns `7` instead of `-7` on `[-7, 3, 3]`.",
        whyCaughtStory: "Erases sign bits cleanly when negative items visit.",
      },
    ],
    examples: [
      { id: "xo-e1", input: [pyList([4, 1, 2, 1, 2])], expected: 4, label: "Standard" },
    ],
    hiddenTests: [
      { id: "xo-h1", input: [pyList([-7, 3, 3])], expected: -7, label: "Negative survivor" },
    ],
    unseenDay3Tests: [
      { id: "xo-u1", input: [pyList([99])], expected: 99, label: "Single item" },
      { id: "xo-u2", input: [pyList([10, 20, 10, 30, 20])], expected: 30, label: "Interleaved" },
    ],
    timeComplexity: "O(N)",
    spaceComplexity: "O(1)",
  }),
  buildProblem({
    id: "island-cluster-count",
    title: "Connected Land Clusters",
    patternTag: "Grid BFS / DFS",
    difficulty: "medium",
    entryFunction: "count_islands",
    starterCode: `def count_islands(grid):
    if not grid or not grid[0]:
        return 0
    rows, cols = len(grid), len(grid[0])
    seen = set()

    def dfs(r, c):
        if r < 0 or r >= rows or c < 0 or c >= cols:
            return
        if grid[r][c] != "1" or (r, c) in seen:
            return
        seen.add((r, c))
        dfs(r + 1, c)
        dfs(r - 1, c)
        dfs(r, c + 1)
        dfs(r, c - 1)

    islands = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1" and (r, c) not in seen:
                islands += 1
                dfs(r, c)
    return islands
`,
    wheatSolution: `def count_islands(grid):
    if not grid:
        return 0
    rows, cols = len(grid), len(grid[0])
    visited = set()
    total = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1" and (r, c) not in visited:
                total += 1
                stack = [(r, c)]
                visited.add((r, c))
                while stack:
                    cr, cc = stack.pop()
                    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nr, nc = cr + dr, cc + dc
                        if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == "1" and (nr, nc) not in visited:
                            visited.add((nr, nc))
                            stack.append((nr, nc))
    return total
`,
    inputShape: "`grid: list[list[str]]` of `'1'` (land) and `'0'` (water)",
    outputShape: "`int` count of orthogonally connected islands",
    original:
      "Given a 2D binary grid of `'1'`s (land) and `'0'`s (water), count total islands connected orthogonally (4 directions).",
    plain:
      "Scan every cell; when hitting unvisited `'1'`, increment count and flood-fill all orthogonal neighbors before continuing.",
    story:
      "Step across a surveyor grid; every untouched land beacon claims one island, then floods water borders outward across 4 directions so its neighbors aren't double-counted.",
    breaks:
      "Breaks if you count unflooded `'1'`s individually, scan diagonals, or forget `(r, c) in seen` causing infinite cycles.",
    hiddenRules: [
      {
        id: "orthogonal-4-dirs",
        clause: "traverse strictly 4 orthogonal neighbors (up/down/left/right), not diagonals",
        highlightExampleTokens: ["(1, 0)", "(-1, 0)", "dfs(r + 1, c)"],
        plainExplain: "Diagonal corners do not bridge land unless touching horizontally or vertically.",
        storyExplain: "Islands only connect across flat wall edges, never kitty-corner tips.",
      },
    ],
    chaffs: [
      {
        id: "count-raw-ones-bug",
        name: "Chaff A: Counts every `'1'` cell without flood-filling clusters",
        misconceptionSummary: "Counts land tiles instead of merged connected islands.",
        buggyPython: `def count_islands(grid):
    return sum(1 for row in grid for cell in row if cell == "1")
`,
        whyCaughtPlain: "Counts 9 for a single `3x3` square island instead of `1`.",
        whyCaughtStory: "Counts every brick rather than whole buildings.",
      },
      {
        id: "diagonal-connect-bug",
        name: "Chaff B: Merges diagonal neighbors illegally",
        misconceptionSummary: "Uses 8-way flood fill instead of 4-way.",
        buggyPython: `def count_islands(grid):
    if not grid:
        return 0
    rows, cols = len(grid), len(grid[0])
    seen = set()
    def dfs(r, c):
        if not (0 <= r < rows and 0 <= c < cols) or grid[r][c] != "1" or (r, c) in seen:
            return
        seen.add((r, c))
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                dfs(r + dr, c + dc)
    n = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1" and (r, c) not in seen:
                n += 1
                dfs(r, c)
    return n
`,
        whyCaughtPlain: "Merges diagonal `[ ['1','0'], ['0','1'] ]` into `1` instead of `2`.",
        whyCaughtStory: "Lets walkers leap across kitty-corner water.",
        violatedRuleId: "orthogonal-4-dirs",
      },
    ],
    examples: [
      {
        id: "is-e1",
        input: [
          pyList([
            pyList(["1", "1", "0"]),
            pyList(["1", "0", "0"]),
            pyList(["0", "0", "1"]),
          ]),
        ],
        expected: 2,
        label: "Two clusters",
      },
    ],
    hiddenTests: [
      {
        id: "is-h1",
        input: [pyList([pyList(["1", "0"]), pyList(["0", "1"])])],
        expected: 2,
        label: "Diagonal separated islands",
      },
    ],
    unseenDay3Tests: [
      { id: "is-u1", input: [pyList([pyList(["0", "0"])])], expected: 0, label: "All water" },
      {
        id: "is-u2",
        input: [pyList([pyList(["1", "1"]), pyList(["1", "1"])])],
        expected: 1,
        label: "Single 2x2 block",
      },
    ],
    timeComplexity: "O(R*C)",
    spaceComplexity: "O(R*C)",
  }),
];
