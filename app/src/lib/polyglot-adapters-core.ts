import type { SupportedLanguage } from "./language-config";

export type PolyglotBundle = Record<Exclude<SupportedLanguage, "python">, string>;

export const CORE_AND_EXTENDED_ADAPTERS: Record<string, PolyglotBundle> = {
  "input-replay-concept-demo": {
    javascript: `const name = "Explorer";
let count = 3;
let stepSum = 0;
for (let i = 1; i <= count; i++) {
  stepSum += i * 10;
  console.log("Turn", i, "-> sum =", stepSum);
}
console.log("Finished run for", name);`,
    typescript: `const name: string = "Explorer";
const count: number = 3;
let stepSum: number = 0;
for (let i = 1; i <= count; i++) {
  stepSum += i * 10;
  console.log("Turn", i, "-> sum =", stepSum);
}
console.log("Finished run for", name);`,
    cpp: `int main() {
  string name = "Explorer";
  int count = 3;
  int stepSum = 0;
  for (int i = 1; i <= count; i++) {
    stepSum += i * 10;
    cout << "Turn " << i << " sum=" << stepSum << endl;
  }
  return 0;
}`,
    java: `class Solution {
    public static void main(String[] args) {
        String name = "Explorer";
        int count = 3;
        int stepSum = 0;
        for (int i = 1; i <= count; i++) {
            stepSum += i * 10;
            System.out.println("Turn " + i + " sum=" + stepSum);
        }
    }
}`,
    go: `package main
import "fmt"
func main() {
    name := "Explorer"
    count := 3
    stepSum := 0
    for i := 1; i <= count; i++ {
        stepSum += i * 10
        fmt.Println("Turn", i, "sum=", stepSum, name)
    }
}`,
  },

  "two-sum-index-lookup": {
    javascript: `function two_sum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}`,
    typescript: `function two_sum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const need: number = target - nums[i];
    if (seen.has(need)) return [seen.get(need)!, i];
    seen.set(nums[i], i);
  }
  return [];
}`,
    cpp: `class Solution {
public:
    vector<int> two_sum(vector<int>& nums, int target) {
        unordered_map<int, int> seen;
        for (int i = 0; i < nums.size(); i++) {
            int need = target - nums[i];
            if (seen.count(need)) return {seen[need], i};
            seen[nums[i]] = i;
        }
        return {};
    }
};`,
    java: `class Solution {
    public int[] two_sum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int need = target - nums[i];
            if (seen.containsKey(need)) {
                return new int[] { seen.get(need), i };
            }
            seen.put(nums[i], i);
        }
        return new int[] {};
    }
}`,
    go: `func two_sum(nums []int, target int) []int {
    seen := make(map[int]int)
    for i, val := range nums {
        need := target - val
        if prevIdx, ok := seen[need]; ok {
            return []int{prevIdx, i}
        }
        seen[val] = i
    }
    return []int{}
}`,
  },

  "valid-anagram-counts": {
    javascript: `function is_anagram(s, t) {
  if (s.length !== t.length) return false;
  const counts = new Map();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (const ch of t) {
    const next = (counts.get(ch) ?? 0) - 1;
    if (next < 0) return false;
    counts.set(ch, next);
  }
  return true;
}`,
    typescript: `function is_anagram(s: string, t: string): boolean {
  if (s.length !== t.length) return false;
  const counts = new Map<string, number>();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (const ch of t) {
    const next: number = (counts.get(ch) ?? 0) - 1;
    if (next < 0) return false;
    counts.set(ch, next);
  }
  return true;
}`,
    cpp: `class Solution {
public:
    bool is_anagram(string s, string t) {
        if (s.size() != t.size()) return false;
        unordered_map<char, int> counts;
        for (char ch : s) counts[ch] = counts[ch] + 1;
        for (char ch : t) {
            counts[ch] = counts[ch] - 1;
            if (counts[ch] < 0) return false;
        }
        return true;
    }
};`,
    java: `class Solution {
    public boolean is_anagram(String s, String t) {
        if (s.length() != t.length()) return false;
        Map<String, Integer> counts = new HashMap<>();
        for (int i = 0; i < s.length(); i++) {
            String ch = s.substring(i, i + 1);
            counts.put(ch, counts.getOrDefault(ch, 0) + 1);
        }
        for (int i = 0; i < t.length(); i++) {
            String ch = t.substring(i, i + 1);
            int next = counts.getOrDefault(ch, 0) - 1;
            if (next < 0) return false;
            counts.put(ch, next);
        }
        return true;
    }
}`,
    go: `func is_anagram(s string, t string) bool {
    if len(s) != len(t) {
        return false
    }
    counts := make(map[string]int)
    for _, ch := range s {
        counts[ch] = counts[ch] + 1
    }
    for _, ch := range t {
        counts[ch] = counts[ch] - 1
        if counts[ch] < 0 {
            return false
        }
    }
    return true
}`,
  },

  "longest-unique-window": {
    javascript: `function longest_unique(s) {
  const lastSeen = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (lastSeen.has(ch)) left = Math.max(left, lastSeen.get(ch) + 1);
    lastSeen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}`,
    typescript: `function longest_unique(s: string): number {
  const lastSeen = new Map<string, number>();
  let left: number = 0;
  let best: number = 0;
  for (let right = 0; right < s.length; right++) {
    const ch: string = s[right];
    if (lastSeen.has(ch)) left = Math.max(left, lastSeen.get(ch)! + 1);
    lastSeen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}`,
    cpp: `class Solution {
public:
    int longest_unique(string s) {
        unordered_map<char, int> lastSeen;
        int left = 0, best = 0;
        for (int right = 0; right < s.size(); right++) {
            auto ch = s[right];
            if (lastSeen.count(ch) && lastSeen[ch] >= left) {
                left = lastSeen[ch] + 1;
            }
            lastSeen[ch] = right;
            if (right - left + 1 > best) best = right - left + 1;
        }
        return best;
    }
};`,
    java: `class Solution {
    public int longest_unique(String s) {
        Map<String, Integer> lastSeen = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < s.length(); right++) {
            String ch = s.substring(right, right + 1);
            if (lastSeen.containsKey(ch) && lastSeen.get(ch) >= left) {
                left = lastSeen.get(ch) + 1;
            }
            lastSeen.put(ch, right);
            if (right - left + 1 > best) best = right - left + 1;
        }
        return best;
    }
}`,
    go: `func longest_unique(s string) int {
    lastSeen := make(map[string]int)
    left := 0
    best := 0
    for right, ch := range s {
        if prev, ok := lastSeen[ch]; ok && prev >= left {
            left = prev + 1
        }
        lastSeen[ch] = right
        if right-left+1 > best {
            best = right - left + 1
        }
    }
    return best
}`,
  },

  "two-sum-sorted-pointers": {
    javascript: `function two_sum_sorted(nums, target) {
  let l = 0, r = nums.length - 1;
  while (l < r) {
    const sum = nums[l] + nums[r];
    if (sum === target) return [l + 1, r + 1];
    if (sum < target) l++;
    else r--;
  }
  return [];
}`,
    typescript: `function two_sum_sorted(nums: number[], target: number): number[] {
  let l: number = 0, r: number = nums.length - 1;
  while (l < r) {
    const sum: number = nums[l] + nums[r];
    if (sum === target) return [l + 1, r + 1];
    if (sum < target) l++;
    else r--;
  }
  return [];
}`,
    cpp: `class Solution {
public:
    vector<int> two_sum_sorted(vector<int>& nums, int target) {
        int l = 0, r = nums.size() - 1;
        while (l < r) {
            int s = nums[l] + nums[r];
            if (s == target) return {l + 1, r + 1};
            if (s < target) l++;
            else r--;
        }
        return {};
    }
};`,
    java: `class Solution {
    public int[] two_sum_sorted(int[] nums, int target) {
        int l = 0, r = nums.length - 1;
        while (l < r) {
            int s = nums[l] + nums[r];
            if (s == target) return new int[] { l + 1, r + 1 };
            if (s < target) l++;
            else r--;
        }
        return new int[] {};
    }
}`,
    go: `func two_sum_sorted(nums []int, target int) []int {
    l := 0
    r := len(nums) - 1
    for l < r {
        s := nums[l] + nums[r]
        if s == target {
            return []int{l + 1, r + 1}
        }
        if s < target {
            l++
        } else {
            r--
        }
    }
    return []int{}
}`,
  },

  "valid-brackets-stack": {
    javascript: `function is_valid_brackets(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of s) {
    if (ch in pairs) {
      if (stack.length === 0 || stack.pop() !== pairs[ch]) return false;
    } else {
      stack.push(ch);
    }
  }
  return stack.length === 0;
}`,
    typescript: `function is_valid_brackets(s: string): boolean {
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const stack: string[] = [];
  for (const ch of s) {
    if (ch in pairs) {
      if (stack.length === 0 || stack.pop() !== pairs[ch]) return false;
    } else {
      stack.push(ch);
    }
  }
  return stack.length === 0;
}`,
    cpp: `class Solution {
public:
    bool is_valid_brackets(string s) {
        vector<char> st;
        for (char ch : s) {
            if (ch == ')' || ch == ']' || ch == '}') {
                if (st.empty()) return false;
                auto top = st.back();
                st.pop_back();
                if (ch == ')' && top != '(') return false;
                if (ch == ']' && top != '[') return false;
                if (ch == '}' && top != '{') return false;
            } else {
                st.push_back(ch);
            }
        }
        return st.empty();
    }
};`,
    java: `class Solution {
    public boolean is_valid_brackets(String s) {
        List<String> st = new ArrayList<>();
        for (int i = 0; i < s.length(); i++) {
            String ch = s.substring(i, i + 1);
            if (ch.equals(")") || ch.equals("]") || ch.equals("}")) {
                if (st.isEmpty()) return false;
                String top = st.pop_back();
                if (ch.equals(")") && !top.equals("(")) return false;
                if (ch.equals("]") && !top.equals("[")) return false;
                if (ch.equals("}") && !top.equals("{")) return false;
            } else {
                st.add(ch);
            }
        }
        return st.isEmpty();
    }
}`,
    go: `func is_valid_brackets(s string) bool {
    stack := []string{}
    for _, ch := range s {
        if ch == ")" || ch == "]" || ch == "}" {
            if len(stack) == 0 {
                return false
            }
            top := stack[len(stack)-1]
            stack = stack[:len(stack)-1]
            if (ch == ")" && top != "(") || (ch == "]" && top != "[") || (ch == "}" && top != "{") {
                return false
            }
        } else {
            stack = append(stack, ch)
        }
    }
    return len(stack) == 0
}`,
  },

  "binary-search-boundary": {
    javascript: `function search_target(nums, target) {
  let lo = 0, hi = nums.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}`,
    typescript: `function search_target(nums: number[], target: number): number {
  let lo: number = 0, hi: number = nums.length - 1;
  while (lo <= hi) {
    const mid: number = (lo + hi) >> 1;
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}`,
    cpp: `class Solution {
public:
    int search_target(vector<int>& nums, int target) {
        int lo = 0, hi = nums.size() - 1;
        while (lo <= hi) {
            int mid = (lo + hi) >> 1;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }
};`,
    java: `class Solution {
    public int search_target(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = (lo + hi) >> 1;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }
}`,
    go: `func search_target(nums []int, target int) int {
    lo := 0
    hi := len(nums) - 1
    for lo <= hi {
        mid := (lo + hi) >> 1
        if nums[mid] == target {
            return mid
        }
        if nums[mid] < target {
            lo = mid + 1
        } else {
            hi = mid - 1
        }
    }
    return -1
}`,
  },

  "reverse-linked-chain": {
    javascript: `function reverse_list(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = { val: values[i], next: head };
  }
  let prev = null, cur = head;
  while (cur !== null) {
    const nxt = cur.next;
    cur.next = prev;
    prev = cur;
    cur = nxt;
  }
  const out = [];
  while (prev !== null) {
    out.push(prev.val);
    prev = prev.next;
  }
  return out;
}`,
    typescript: `function reverse_list(values: number[]): number[] {
  let head: { val: number; next: unknown } | null = null;
  for (let i = values.length - 1; i >= 0; i--) {
    head = { val: values[i], next: head };
  }
  let prev: any = null, cur: any = head;
  while (cur !== null) {
    const nxt = cur.next;
    cur.next = prev;
    prev = cur;
    cur = nxt;
  }
  const out: number[] = [];
  while (prev !== null) {
    out.push(prev.val);
    prev = prev.next;
  }
  return out;
}`,
    cpp: `class Solution {
public:
    vector<int> reverse_list(vector<int>& values) {
        int n = values.size();
        vector<int> nextIdx(n, -1);
        for (int i = 0; i + 1 < n; i++) nextIdx[i] = i + 1;
        int prev = -1, cur = n > 0 ? 0 : -1;
        while (cur != -1) {
            int nxt = nextIdx[cur];
            nextIdx[cur] = prev;
            prev = cur;
            cur = nxt;
        }
        vector<int> out;
        while (prev != -1) {
            out.push_back(values[prev]);
            prev = nextIdx[prev];
        }
        return out;
    }
};`,
    java: `class Solution {
    public List<Integer> reverse_list(int[] values) {
        int n = values.length;
        int[] nextIdx = new int[n];
        for (int i = 0; i < n; i++) nextIdx[i] = (i + 1 < n) ? i + 1 : -1;
        int prev = -1, cur = n > 0 ? 0 : -1;
        while (cur != -1) {
            int nxt = nextIdx[cur];
            nextIdx[cur] = prev;
            prev = cur;
            cur = nxt;
        }
        List<Integer> out = new ArrayList<>();
        while (prev != -1) {
            out.add(values[prev]);
            prev = nextIdx[prev];
        }
        return out;
    }
}`,
    go: `func reverse_list(values []int) []int {
    n := len(values)
    nextIdx := make([]int, n)
    for i := 0; i < n; i++ {
        if i+1 < n {
            nextIdx[i] = i + 1
        } else {
            nextIdx[i] = -1
        }
    }
    prev := -1
    cur := -1
    if n > 0 {
        cur = 0
    }
    for cur != -1 {
        nxt := nextIdx[cur]
        nextIdx[cur] = prev
        prev = cur
        cur = nxt
    }
    out := []int{}
    for prev != -1 {
        out = append(out, values[prev])
        prev = nextIdx[prev]
    }
    return out
}`,
  },

  "tree-max-depth-dfs": {
    javascript: `function max_tree_depth(level_order) {
  function dfs(i) {
    if (i >= level_order.length || level_order[i] === null) return 0;
    return 1 + Math.max(dfs(2 * i + 1), dfs(2 * i + 2));
  }
  return dfs(0);
}`,
    typescript: `function max_tree_depth(level_order: (number | null)[]): number {
  function dfs(i: number): number {
    if (i >= level_order.length || level_order[i] === null) return 0;
    return 1 + Math.max(dfs(2 * i + 1), dfs(2 * i + 2));
  }
  return dfs(0);
}`,
    cpp: `class Solution {
public:
    int dfsDepth(vector<int>& level_order, int i) {
        if (i >= level_order.size() || level_order[i] == nullptr) return 0;
        return 1 + max(dfsDepth(level_order, 2 * i + 1), dfsDepth(level_order, 2 * i + 2));
    }
    int max_tree_depth(vector<int>& level_order) {
        return dfsDepth(level_order, 0);
    }
};`,
    java: `class Solution {
    public int dfsDepth(Object[] level_order, int i) {
        if (i >= level_order.length || level_order[i] == null) return 0;
        return 1 + Math.max(dfsDepth(level_order, 2 * i + 1), dfsDepth(level_order, 2 * i + 2));
    }
    public int max_tree_depth(Object[] level_order) {
        return dfsDepth(level_order, 0);
    }
}`,
    go: `func dfsDepth(level_order []int, i int) int {
    if i >= len(level_order) || level_order[i] == nil {
        return 0
    }
    lh := dfsDepth(level_order, 2*i+1)
    rh := dfsDepth(level_order, 2*i+2)
    if lh > rh {
        return 1 + lh
    }
    return 1 + rh
}
func max_tree_depth(level_order []int) int {
    return dfsDepth(level_order, 0)
}`,
  },

  "trie-prefix-match": {
    javascript: `function count_prefix_matches(words, prefixes) {
  const counts = new Map();
  for (const w of words) {
    let pref = "";
    for (const ch of w) {
      pref += ch;
      counts.set(pref, (counts.get(pref) ?? 0) + 1);
    }
  }
  return prefixes.map((p) => (p === "" ? words.length : counts.get(p) ?? 0));
}`,
    typescript: `function count_prefix_matches(words: string[], prefixes: string[]): number[] {
  const counts = new Map<string, number>();
  for (const w of words) {
    let pref: string = "";
    for (const ch of w) {
      pref += ch;
      counts.set(pref, (counts.get(pref) ?? 0) + 1);
    }
  }
  return prefixes.map((p: string) => (p === "" ? words.length : counts.get(p) ?? 0));
}`,
    cpp: `class Solution {
public:
    vector<int> count_prefix_matches(vector<string>& words, vector<string>& prefixes) {
        unordered_map<string, int> counts;
        for (const auto& w : words) {
            string pref = "";
            for (char ch : w) {
                pref += ch;
                counts[pref] = counts[pref] + 1;
            }
        }
        vector<int> ans;
        for (const auto& p : prefixes) {
            if (p == "") ans.push_back(words.size());
            else ans.push_back(counts.count(p) ? counts[p] : 0);
        }
        return ans;
    }
};`,
    java: `class Solution {
    public List<Integer> count_prefix_matches(String[] words, String[] prefixes) {
        Map<String, Integer> counts = new HashMap<>();
        for (String w : words) {
            String pref = "";
            for (int i = 0; i < w.length(); i++) {
                pref += w.substring(i, i + 1);
                counts.put(pref, counts.getOrDefault(pref, 0) + 1);
            }
        }
        List<Integer> ans = new ArrayList<>();
        for (String p : prefixes) {
            if (p.equals("")) ans.add(words.length);
            else ans.add(counts.getOrDefault(p, 0));
        }
        return ans;
    }
}`,
    go: `func count_prefix_matches(words []string, prefixes []string) []int {
    counts := make(map[string]int)
    for _, w := range words {
        pref := ""
        for _, ch := range w {
            pref += ch
            counts[pref] = counts[pref] + 1
        }
    }
    ans := []int{}
    for _, p := range prefixes {
        if p == "" {
            ans = append(ans, len(words))
        } else {
            ans = append(ans, counts[p])
        }
    }
    return ans
}`,
  },

  "kth-largest-heap": {
    javascript: `function kth_largest(nums, k) {
  const heap = [];
  for (const x of nums) {
    heap.push(x);
    heap.sort((a, b) => a - b);
    if (heap.length > k) heap.shift();
  }
  return heap[0];
}`,
    typescript: `function kth_largest(nums: number[], k: number): number {
  const heap: number[] = [];
  for (const x of nums) {
    heap.push(x);
    heap.sort((a, b) => a - b);
    if (heap.length > k) heap.shift();
  }
  return heap[0];
}`,
    cpp: `class Solution {
public:
    int kth_largest(vector<int>& nums, int k) {
        vector<int> h;
        for (int x : nums) {
            h.push_back(x);
            sort(h.begin(), h.end());
            if (h.size() > k) h.shift();
        }
        return h[0];
    }
};`,
    java: `class Solution {
    public int kth_largest(int[] nums, int k) {
        List<Integer> h = new ArrayList<>();
        for (int x : nums) {
            h.add(x);
            Collections.sort(h);
            if (h.size() > k) h.shift();
        }
        return h.get(0);
    }
}`,
    go: `func kth_largest(nums []int, k int) int {
    arr := append([]int{}, nums...)
    sort(arr)
    return arr[len(arr)-k]
}`,
  },

  "subset-combinations-dfs": {
    javascript: `function all_subsets(nums) {
  const res = [];
  const path = [];
  function dfs(i) {
    if (i === nums.length) {
      res.push([...path]);
      return;
    }
    path.push(nums[i]);
    dfs(i + 1);
    path.pop();
    dfs(i + 1);
  }
  dfs(0);
  return res;
}`,
    typescript: `function all_subsets(nums: number[]): number[][] {
  const res: number[][] = [];
  const path: number[] = [];
  function dfs(i: number): void {
    if (i === nums.length) {
      res.push([...path]);
      return;
    }
    path.push(nums[i]);
    dfs(i + 1);
    path.pop();
    dfs(i + 1);
  }
  dfs(0);
  return res;
}`,
    cpp: `class Solution {
public:
    void dfsSub(vector<int>& nums, int i, vector<int>& path, vector<vector<int>>& res) {
        if (i == nums.size()) {
            res.push_back(path.slice());
            return;
        }
        path.push_back(nums[i]);
        dfsSub(nums, i + 1, path, res);
        path.pop_back();
        dfsSub(nums, i + 1, path, res);
    }
    vector<vector<int>> all_subsets(vector<int>& nums) {
        vector<vector<int>> res;
        vector<int> path;
        dfsSub(nums, 0, path, res);
        return res;
    }
};`,
    java: `class Solution {
    public void dfsSub(int[] nums, int i, List<Integer> path, List<List<Integer>> res) {
        if (i == nums.length) {
            res.add(new ArrayList<>(path));
            return;
        }
        path.add(nums[i]);
        dfsSub(nums, i + 1, path, res);
        path.pop();
        dfsSub(nums, i + 1, path, res);
    }
    public List<List<Integer>> all_subsets(int[] nums) {
        List<List<Integer>> res = new ArrayList<>();
        List<Integer> path = new ArrayList<>();
        dfsSub(nums, 0, path, res);
        return res;
    }
}`,
    go: `func dfsSub(nums []int, i int, path []int, res [][]int) [][]int {
    if i == len(nums) {
        snap := append([]int{}, path...)
        return append(res, snap)
    }
    res = dfsSub(nums, i+1, append(path, nums[i]), res)
    res = dfsSub(nums, i+1, path, res)
    return res
}
func all_subsets(nums []int) [][]int {
    return dfsSub(nums, 0, []int{}, [][]int{})
}`,
  },

  "house-robber-dp": {
    javascript: `function max_non_adjacent(nums) {
  let prev2 = 0, prev1 = 0;
  for (const x of nums) {
    const best = Math.max(prev1, prev2 + x);
    prev2 = prev1;
    prev1 = best;
  }
  return prev1;
}`,
    typescript: `function max_non_adjacent(nums: number[]): number {
  let prev2: number = 0, prev1: number = 0;
  for (const x of nums) {
    const best: number = Math.max(prev1, prev2 + x);
    prev2 = prev1;
    prev1 = best;
  }
  return prev1;
}`,
    cpp: `class Solution {
public:
    int max_non_adjacent(vector<int>& nums) {
        int prev2 = 0, prev1 = 0;
        for (int x : nums) {
            int best = max(prev1, prev2 + x);
            prev2 = prev1;
            prev1 = best;
        }
        return prev1;
    }
};`,
    java: `class Solution {
    public int max_non_adjacent(int[] nums) {
        int prev2 = 0, prev1 = 0;
        for (int x : nums) {
            int best = Math.max(prev1, prev2 + x);
            prev2 = prev1;
            prev1 = best;
        }
        return prev1;
    }
}`,
    go: `func max_non_adjacent(nums []int) int {
    prev2 := 0
    prev1 := 0
    for _, x := range nums {
        cand := prev2 + x
        if prev1 > cand {
            cand = prev1
        }
        prev2 = prev1
        prev1 = cand
    }
    return prev1
}`,
  },

  "unique-grid-paths-dp": {
    javascript: `function count_grid_paths(rows, cols) {
  if (rows <= 0 || cols <= 0) return 0;
  const row = new Array(cols).fill(1);
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      row[c] += row[c - 1];
    }
  }
  return row[cols - 1];
}`,
    typescript: `function count_grid_paths(rows: number, cols: number): number {
  if (rows <= 0 || cols <= 0) return 0;
  const row: number[] = new Array(cols).fill(1);
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      row[c] += row[c - 1];
    }
  }
  return row[cols - 1];
}`,
    cpp: `class Solution {
public:
    int count_grid_paths(int rows, int cols) {
        if (rows <= 0 || cols <= 0) return 0;
        vector<int> row(cols, 1);
        for (int r = 1; r < rows; r++) {
            for (int c = 1; c < cols; c++) {
                row[c] += row[c - 1];
            }
        }
        return row[cols - 1];
    }
};`,
    java: `class Solution {
    public int count_grid_paths(int rows, int cols) {
        if (rows <= 0 || cols <= 0) return 0;
        int[] row = new int[cols];
        Arrays.fill(row, 1);
        for (int r = 1; r < rows; r++) {
            for (int c = 1; c < cols; c++) {
                row[c] += row[c - 1];
            }
        }
        return row[cols - 1];
    }
}`,
    go: `func count_grid_paths(rows, cols int) int {
    if rows <= 0 || cols <= 0 {
        return 0
    }
    row := make([]int, cols)
    for c := 0; c < cols; c++ {
        row[c] = 1
    }
    for r := 1; r < rows; r++ {
        for c := 1; c < cols; c++ {
            row[c] += row[c-1]
        }
    }
    return row[cols-1]
}`,
  },

  "merge-overlapping-intervals": {
    javascript: `function merge_intervals(intervals) {
  if (intervals.length === 0) return [];
  const ordered = intervals.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const res = [ordered[0]];
  for (let i = 1; i < ordered.length; i++) {
    const [s, e] = ordered[i];
    if (s <= res[res.length - 1][1]) {
      res[res.length - 1][1] = Math.max(res[res.length - 1][1], e);
    } else {
      res.push([s, e]);
    }
  }
  return res;
}`,
    typescript: `function merge_intervals(intervals: number[][]): number[][] {
  if (intervals.length === 0) return [];
  const ordered: number[][] = intervals.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const res: number[][] = [ordered[0]];
  for (let i = 1; i < ordered.length; i++) {
    const [s, e] = ordered[i];
    if (s <= res[res.length - 1][1]) {
      res[res.length - 1][1] = Math.max(res[res.length - 1][1], e);
    } else {
      res.push([s, e]);
    }
  }
  return res;
}`,
    cpp: `class Solution {
public:
    vector<vector<int>> merge_intervals(vector<vector<int>>& intervals) {
        if (intervals.empty()) return {};
        vector<vector<int>> ord = intervals.slice();
        sort(ord.begin(), ord.end(), [](auto a, auto b) { return a[0] != b[0] ? a[0] - b[0] : a[1] - b[1]; });
        vector<vector<int>> res;
        vector<int> first = {ord[0][0], ord[0][1]};
        res.push_back(first);
        for (int i = 1; i < ord.size(); i++) {
            int s = ord[i][0], e = ord[i][1];
            if (s <= res.back()[1]) {
                res.back()[1] = max(res.back()[1], e);
            } else {
                vector<int> nxt = {s, e};
                res.push_back(nxt);
            }
        }
        return res;
    }
};`,
    java: `class Solution {
    public List<List<Integer>> merge_intervals(int[][] intervals) {
        if (intervals.length == 0) return new ArrayList<>();
        List<int[]> ord = new ArrayList<>();
        for (int[] iv : intervals) ord.add(new int[] { iv[0], iv[1] });
        ord.sort((a, b) -> a[0] != b[0] ? a[0] - b[0] : a[1] - b[1]);
        List<List<Integer>> res = new ArrayList<>();
        res.add(new int[] { ord.get(0)[0], ord.get(0)[1] });
        for (int i = 1; i < ord.size(); i++) {
            int s = ord.get(i)[0], e = ord.get(i)[1];
            if (s <= res.back()[1]) {
                res.back()[1] = Math.max(res.back()[1], e);
            } else {
                res.add(new int[] { s, e });
            }
        }
        return res;
    }
}`,
    go: `func merge_intervals(intervals [][]int) [][]int {
    if len(intervals) == 0 {
        return [][]int{}
    }
    ord := append([][]int{}, intervals...)
    ord.sort(func(a, b []int) int {
        if a[0] != b[0] {
            return a[0] - b[0]
        }
        return a[1] - b[1]
    })
    res := [][]int{{ord[0][0], ord[0][1]}}
    for i := 1; i < len(ord); i++ {
        s := ord[i][0]
        e := ord[i][1]
        if s <= res[len(res)-1][1] {
            if e > res[len(res)-1][1] {
                res[len(res)-1][1] = e
            }
        } else {
            res = append(res, []int{s, e})
        }
    }
    return res
}`,
  },

  "single-unique-xor": {
    javascript: `function single_number(nums) {
  let acc = 0;
  for (const x of nums) acc ^= x;
  return acc;
}`,
    typescript: `function single_number(nums: number[]): number {
  let acc: number = 0;
  for (const x of nums) acc ^= x;
  return acc;
}`,
    cpp: `class Solution {
public:
    int single_number(vector<int>& nums) {
        int acc = 0;
        for (int x : nums) acc ^= x;
        return acc;
    }
};`,
    java: `class Solution {
    public int single_number(int[] nums) {
        int acc = 0;
        for (int x : nums) acc ^= x;
        return acc;
    }
}`,
    go: `func single_number(nums []int) int {
    acc := 0
    for _, x := range nums {
        acc ^= x
    }
    return acc
}`,
  },

  "island-cluster-count": {
    javascript: `function count_islands(grid) {
  if (!grid.length || !grid[0].length) return 0;
  const rows = grid.length, cols = grid[0].length;
  const seen = new Set();
  function dfs(r, c) {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    const key = r + "," + c;
    if (grid[r][c] !== "1" || seen.has(key)) return;
    seen.add(key);
    dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1);
  }
  let count = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "1" && !seen.has(r + "," + c)) {
        count++;
        dfs(r, c);
      }
    }
  }
  return count;
}`,
    typescript: `function count_islands(grid: string[][]): number {
  if (!grid.length || !grid[0].length) return 0;
  const rows: number = grid.length, cols: number = grid[0].length;
  const seen = new Set<string>();
  function dfs(r: number, c: number): void {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    const key: string = r + "," + c;
    if (grid[r][c] !== "1" || seen.has(key)) return;
    seen.add(key);
    dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1);
  }
  let count: number = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "1" && !seen.has(r + "," + c)) {
        count++;
        dfs(r, c);
      }
    }
  }
  return count;
}`,
    cpp: `class Solution {
public:
    void dfsIsland(vector<vector<string>>& grid, int r, int c, int rows, int cols, unordered_set<string>& seen) {
        if (r < 0 || r >= rows || c < 0 || c >= cols) return;
        string key = r + "," + c;
        if (grid[r][c] != "1" || seen.count(key)) return;
        seen.insert(key);
        dfsIsland(grid, r + 1, c, rows, cols, seen);
        dfsIsland(grid, r - 1, c, rows, cols, seen);
        dfsIsland(grid, r, c + 1, rows, cols, seen);
        dfsIsland(grid, r, c - 1, rows, cols, seen);
    }
    int count_islands(vector<vector<string>>& grid) {
        if (grid.empty() || grid[0].empty()) return 0;
        int rows = grid.size(), cols = grid[0].size();
        unordered_set<string> seen;
        int total = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                string key = r + "," + c;
                if (grid[r][c] == "1" && !seen.count(key)) {
                    total++;
                    dfsIsland(grid, r, c, rows, cols, seen);
                }
            }
        }
        return total;
    }
};`,
    java: `class Solution {
    public void dfsIsland(String[][] grid, int r, int c, int rows, int cols, Set<String> seen) {
        if (r < 0 || r >= rows || c < 0 || c >= cols) return;
        String key = r + "," + c;
        if (!grid[r][c].equals("1") || seen.contains(key)) return;
        seen.add(key);
        dfsIsland(grid, r + 1, c, rows, cols, seen);
        dfsIsland(grid, r - 1, c, rows, cols, seen);
        dfsIsland(grid, r, c + 1, rows, cols, seen);
        dfsIsland(grid, r, c - 1, rows, cols, seen);
    }
    public int count_islands(String[][] grid) {
        if (grid.length == 0 || grid[0].length == 0) return 0;
        int rows = grid.length, cols = grid[0].length;
        Set<String> seen = new HashSet<>();
        int total = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                String key = r + "," + c;
                if (grid[r][c].equals("1") && !seen.contains(key)) {
                    total++;
                    dfsIsland(grid, r, c, rows, cols, seen);
                }
            }
        }
        return total;
    }
}`,
    go: `func floodIsland(grid [][]string, r, c, rows, cols int, seen map[string]bool) {
    if r < 0 || r >= rows || c < 0 || c >= cols {
        return
    }
    key := r + "," + c
    if grid[r][c] != "1" || seen[key] {
        return
    }
    seen[key] = true
    floodIsland(grid, r+1, c, rows, cols, seen)
    floodIsland(grid, r-1, c, rows, cols, seen)
    floodIsland(grid, r, c+1, rows, cols, seen)
    floodIsland(grid, r, c-1, rows, cols, seen)
}
func count_islands(grid [][]string) int {
    if len(grid) == 0 || len(grid[0]) == 0 {
        return 0
    }
    rows := len(grid)
    cols := len(grid[0])
    seen := make(map[string]bool)
    total := 0
    for r := 0; r < rows; r++ {
        for c := 0; c < cols; c++ {
            key := r + "," + c
            if grid[r][c] == "1" && !seen[key] {
                total++
                floodIsland(grid, r, c, rows, cols, seen)
            }
        }
    }
    return total
}`,
  },
};
