import type { PolyglotBundle } from "./polyglot-adapters-core";

export const ADVANCED_ADAPTERS: Record<string, PolyglotBundle> = {
  "contains-duplicate-check": {
    javascript: `function has_duplicate(nums) {
  const seen = new Set();
  for (const val of nums) {
    if (seen.has(val)) return true;
    seen.add(val);
  }
  return false;
}`,
    typescript: `function has_duplicate(nums: number[]): boolean {
  const seen = new Set<number>();
  for (const val of nums) {
    if (seen.has(val)) return true;
    seen.add(val);
  }
  return false;
}`,
    cpp: `class Solution {
public:
    bool has_duplicate(vector<int>& nums) {
        unordered_set<int> seen;
        for (int v : nums) {
            if (seen.count(v)) return true;
            seen.insert(v);
        }
        return false;
    }
};`,
    java: `class Solution {
    public boolean has_duplicate(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int v : nums) {
            if (seen.contains(v)) return true;
            seen.add(v);
        }
        return false;
    }
}`,
    go: `func has_duplicate(nums []int) bool {
    seen := make(map[int]bool)
    for _, v := range nums {
        if seen[v] {
            return true
        }
        seen[v] = true
    }
    return false
}`,
  },

  "group-anagrams-buckets": {
    javascript: `function group_anagrams(strs) {
  const buckets = new Map();
  for (const w of strs) {
    const sig = w.split("").sort().join("");
    if (!buckets.has(sig)) buckets.set(sig, []);
    buckets.get(sig).push(w);
  }
  return Array.from(buckets.values());
}`,
    typescript: `function group_anagrams(strs: string[]): string[][] {
  const buckets = new Map<string, string[]>();
  for (const w of strs) {
    const sig: string = w.split("").sort().join("");
    if (!buckets.has(sig)) buckets.set(sig, []);
    buckets.get(sig)!.push(w);
  }
  return Array.from(buckets.values());
}`,
    cpp: `class Solution {
public:
    vector<vector<string>> group_anagrams(vector<string>& strs) {
        unordered_map<string, vector<string>> buckets;
        for (const auto& w : strs) {
            vector<char> chars;
            for (char ch : w) chars.push_back(ch);
            sort(chars.begin(), chars.end());
            string sig = "";
            for (char ch : chars) sig += ch;
            if (!buckets.count(sig)) buckets[sig] = {};
            buckets[sig].push_back(w);
        }
        return buckets.values();
    }
};`,
    java: `class Solution {
    public List<List<String>> group_anagrams(String[] strs) {
        Map<String, List<String>> buckets = new HashMap<>();
        for (String w : strs) {
            char[] chars = w.toCharArray();
            Arrays.sort(chars);
            String sig = new String(chars);
            if (!buckets.containsKey(sig)) buckets.put(sig, new ArrayList<>());
            buckets.get(sig).add(w);
        }
        return new ArrayList<>(buckets.values());
    }
}`,
    go: `func group_anagrams(strs []string) [][]string {
    buckets := make(map[string][]string)
    for _, w := range strs {
        chars := w.split("")
        sort(chars)
        sig := chars.join("")
        if list, ok := buckets[sig]; ok {
            buckets[sig] = append(list, w)
        } else {
            buckets[sig] = []string{w}
        }
    }
    return buckets.values()
}`,
  },

  "container-most-water": {
    javascript: `function max_water_area(heights) {
  let l = 0, r = heights.length - 1, best = 0;
  while (l < r) {
    best = Math.max(best, (r - l) * Math.min(heights[l], heights[r]));
    if (heights[l] < heights[r]) l++;
    else r--;
  }
  return best;
}`,
    typescript: `function max_water_area(heights: number[]): number {
  let l: number = 0, r: number = heights.length - 1, best: number = 0;
  while (l < r) {
    best = Math.max(best, (r - l) * Math.min(heights[l], heights[r]));
    if (heights[l] < heights[r]) l++;
    else r--;
  }
  return best;
}`,
    cpp: `class Solution {
public:
    int max_water_area(vector<int>& heights) {
        int l = 0, r = heights.size() - 1, best = 0;
        while (l < r) {
            best = max(best, (r - l) * min(heights[l], heights[r]));
            if (heights[l] < heights[r]) l++;
            else r--;
        }
        return best;
    }
};`,
    java: `class Solution {
    public int max_water_area(int[] heights) {
        int l = 0, r = heights.length - 1, best = 0;
        while (l < r) {
            best = Math.max(best, (r - l) * Math.min(heights[l], heights[r]));
            if (heights[l] < heights[r]) l++;
            else r--;
        }
        return best;
    }
}`,
    go: `func max_water_area(heights []int) int {
    l := 0
    r := len(heights) - 1
    best := 0
    for l < r {
        ht := heights[l]
        if heights[r] < ht {
            ht = heights[r]
        }
        area := (r - l) * ht
        if area > best {
            best = area
        }
        if heights[l] < heights[r] {
            l++
        } else {
            r--
        }
    }
    return best
}`,
  },

  "trapping-rain-water-hard": {
    javascript: `function trap_rain_water(height) {
  if (height.length === 0) return 0;
  let l = 0, r = height.length - 1;
  let lMax = height[l], rMax = height[r], water = 0;
  while (l < r) {
    if (lMax < rMax) {
      l++;
      lMax = Math.max(lMax, height[l]);
      water += lMax - height[l];
    } else {
      r--;
      rMax = Math.max(rMax, height[r]);
      water += rMax - height[r];
    }
  }
  return water;
}`,
    typescript: `function trap_rain_water(height: number[]): number {
  if (height.length === 0) return 0;
  let l: number = 0, r: number = height.length - 1;
  let lMax: number = height[l], rMax: number = height[r], water: number = 0;
  while (l < r) {
    if (lMax < rMax) {
      l++;
      lMax = Math.max(lMax, height[l]);
      water += lMax - height[l];
    } else {
      r--;
      rMax = Math.max(rMax, height[r]);
      water += rMax - height[r];
    }
  }
  return water;
}`,
    cpp: `class Solution {
public:
    int trap_rain_water(vector<int>& height) {
        if (height.empty()) return 0;
        int l = 0, r = height.size() - 1;
        int lMax = height[l], rMax = height[r], water = 0;
        while (l < r) {
            if (lMax < rMax) {
                l++;
                lMax = max(lMax, height[l]);
                water += lMax - height[l];
            } else {
                r--;
                rMax = max(rMax, height[r]);
                water += rMax - height[r];
            }
        }
        return water;
    }
};`,
    java: `class Solution {
    public int trap_rain_water(int[] height) {
        if (height.length == 0) return 0;
        int l = 0, r = height.length - 1;
        int lMax = height[l], rMax = height[r], water = 0;
        while (l < r) {
            if (lMax < rMax) {
                l++;
                lMax = Math.max(lMax, height[l]);
                water += lMax - height[l];
            } else {
                r--;
                rMax = Math.max(rMax, height[r]);
                water += rMax - height[r];
            }
        }
        return water;
    }
}`,
    go: `func trap_rain_water(height []int) int {
    if len(height) == 0 {
        return 0
    }
    l := 0
    r := len(height) - 1
    lMax := height[l]
    rMax := height[r]
    water := 0
    for l < r {
        if lMax < rMax {
            l++
            if height[l] > lMax {
                lMax = height[l]
            }
            water += lMax - height[l]
        } else {
            r--
            if height[r] > rMax {
                rMax = height[r]
            }
            water += rMax - height[r]
        }
    }
    return water
}`,
  },

  "best-time-stock-window": {
    javascript: `function max_stock_profit(prices) {
  if (!prices.length) return 0;
  let minBuy = prices[0], best = 0;
  for (const p of prices) {
    if (p < minBuy) minBuy = p;
    else if (p - minBuy > best) best = p - minBuy;
  }
  return best;
}`,
    typescript: `function max_stock_profit(prices: number[]): number {
  if (!prices.length) return 0;
  let minBuy: number = prices[0], best: number = 0;
  for (const p of prices) {
    if (p < minBuy) minBuy = p;
    else if (p - minBuy > best) best = p - minBuy;
  }
  return best;
}`,
    cpp: `class Solution {
public:
    int max_stock_profit(vector<int>& prices) {
        if (prices.empty()) return 0;
        int minBuy = prices[0], best = 0;
        for (int p : prices) {
            if (p < minBuy) minBuy = p;
            else if (p - minBuy > best) best = p - minBuy;
        }
        return best;
    }
};`,
    java: `class Solution {
    public int max_stock_profit(int[] prices) {
        if (prices.length == 0) return 0;
        int minBuy = prices[0], best = 0;
        for (int p : prices) {
            if (p < minBuy) minBuy = p;
            else if (p - minBuy > best) best = p - minBuy;
        }
        return best;
    }
}`,
    go: `func max_stock_profit(prices []int) int {
    if len(prices) == 0 {
        return 0
    }
    minBuy := prices[0]
    best := 0
    for _, p := range prices {
        if p < minBuy {
            minBuy = p
        } else if p-minBuy > best {
            best = p - minBuy
        }
    }
    return best
}`,
  },

  "min-window-substring-hard": {
    javascript: `function min_window_sub(s, t) {
  if (!t || !s || t.length > s.length) return "";
  const need = new Map();
  for (const ch of t) need.set(ch, (need.get(ch) ?? 0) + 1);
  const win = new Map();
  let have = 0, req = need.size, bestLen = s.length + 1, bestL = 0, bestR = -1, l = 0;
  for (let r = 0; r < s.length; r++) {
    const ch = s[r];
    win.set(ch, (win.get(ch) ?? 0) + 1);
    if (need.has(ch) && win.get(ch) === need.get(ch)) have++;
    while (have === req) {
      if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestL = l; bestR = r; }
      const d = s[l];
      win.set(d, win.get(d) - 1);
      if (need.has(d) && win.get(d) < need.get(d)) have--;
      l++;
    }
  }
  return bestR < 0 ? "" : s.slice(bestL, bestR + 1);
}`,
    typescript: `function min_window_sub(s: string, t: string): string {
  if (!t || !s || t.length > s.length) return "";
  const need = new Map<string, number>();
  for (const ch of t) need.set(ch, (need.get(ch) ?? 0) + 1);
  const win = new Map<string, number>();
  let have: number = 0, req: number = need.size, bestLen: number = s.length + 1, bestL: number = 0, bestR: number = -1, l: number = 0;
  for (let r = 0; r < s.length; r++) {
    const ch: string = s[r];
    win.set(ch, (win.get(ch) ?? 0) + 1);
    if (need.has(ch) && win.get(ch) === need.get(ch)) have++;
    while (have === req) {
      if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestL = l; bestR = r; }
      const d: string = s[l];
      win.set(d, win.get(d)! - 1);
      if (need.has(d) && win.get(d)! < need.get(d)!) have--;
      l++;
    }
  }
  return bestR < 0 ? "" : s.slice(bestL, bestR + 1);
}`,
    cpp: `class Solution {
public:
    string min_window_sub(string s, string t) {
        if (t.empty() || s.empty() || t.size() > s.size()) return "";
        unordered_map<char, int> need;
        for (char ch : t) need[ch] = need[ch] + 1;
        unordered_map<char, int> win;
        int have = 0, req = need.size, bestLen = s.size() + 1, bestL = 0, bestR = -1, l = 0;
        for (int r = 0; r < s.size(); r++) {
            auto ch = s[r];
            win[ch] = win[ch] + 1;
            if (need.count(ch) && win[ch] == need[ch]) have++;
            while (have == req) {
                if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestL = l; bestR = r; }
                auto d = s[l];
                win[d] = win[d] - 1;
                if (need.count(d) && win[d] < need[d]) have--;
                l++;
            }
        }
        return bestR < 0 ? "" : s.substr(bestL, bestLen);
    }
};`,
    java: `class Solution {
    public String min_window_sub(String s, String t) {
        if (t.length() == 0 || s.length() == 0 || t.length() > s.length()) return "";
        Map<String, Integer> need = new HashMap<>();
        for (int i = 0; i < t.length(); i++) {
            String ch = t.substring(i, i + 1);
            need.put(ch, need.getOrDefault(ch, 0) + 1);
        }
        Map<String, Integer> win = new HashMap<>();
        int have = 0, req = need.size, bestLen = s.length() + 1, bestL = 0, bestR = -1, l = 0;
        for (int r = 0; r < s.length(); r++) {
            String ch = s.substring(r, r + 1);
            win.put(ch, win.getOrDefault(ch, 0) + 1);
            if (need.containsKey(ch) && win.get(ch) == need.get(ch)) have++;
            while (have == req) {
                if (r - l + 1 < bestLen) { bestLen = r - l + 1; bestL = l; bestR = r; }
                String d = s.substring(l, l + 1);
                win.put(d, win.get(d) - 1);
                if (need.containsKey(d) && win.get(d) < need.get(d)) have--;
                l++;
            }
        }
        return bestR < 0 ? "" : s.substring(bestL, bestR + 1);
    }
}`,
    go: `func min_window_sub(s string, t string) string {
    if len(t) == 0 || len(s) == 0 || len(t) > len(s) {
        return ""
    }
    need := make(map[string]int)
    for _, ch := range t {
        need[ch] = need[ch] + 1
    }
    win := make(map[string]int)
    have := 0
    req := len(need)
    bestLen := len(s) + 1
    bestL := 0
    bestR := -1
    l := 0
    for r := 0; r < len(s); r++ {
        ch := s[r]
        win[ch] = win[ch] + 1
        if need.has(ch) && win[ch] == need[ch] {
            have++
        }
        for have == req {
            if r-l+1 < bestLen {
                bestLen = r - l + 1
                bestL = l
                bestR = r
            }
            d := s[l]
            win[d] = win[d] - 1
            if need.has(d) && win[d] < need[d] {
                have--
            }
            l++
        }
    }
    if bestR < 0 {
        return ""
    }
    return s[bestL : bestR+1]
}`,
  },

  "daily-temperatures-stack": {
    javascript: `function daily_temps(temps) {
  const ans = new Array(temps.length).fill(0);
  const stack = [];
  for (let i = 0; i < temps.length; i++) {
    while (stack.length > 0 && temps[stack[stack.length - 1]] < temps[i]) {
      const prev = stack.pop();
      ans[prev] = i - prev;
    }
    stack.push(i);
  }
  return ans;
}`,
    typescript: `function daily_temps(temps: number[]): number[] {
  const ans: number[] = new Array(temps.length).fill(0);
  const stack: number[] = [];
  for (let i = 0; i < temps.length; i++) {
    while (stack.length > 0 && temps[stack[stack.length - 1]] < temps[i]) {
      const prev: number = stack.pop()!;
      ans[prev] = i - prev;
    }
    stack.push(i);
  }
  return ans;
}`,
    cpp: `class Solution {
public:
    vector<int> daily_temps(vector<int>& temps) {
        vector<int> ans(temps.size(), 0);
        vector<int> st;
        for (int i = 0; i < temps.size(); i++) {
            while (!st.empty() && temps[st.back()] < temps[i]) {
                int prev = st.back();
                st.pop_back();
                ans[prev] = i - prev;
            }
            st.push_back(i);
        }
        return ans;
    }
};`,
    java: `class Solution {
    public int[] daily_temps(int[] temps) {
        int[] ans = new int[temps.length];
        List<Integer> st = new ArrayList<>();
        for (int i = 0; i < temps.length; i++) {
            while (!st.isEmpty() && temps[st.back()] < temps[i]) {
                int prev = st.pop_back();
                ans[prev] = i - prev;
            }
            st.add(i);
        }
        return ans;
    }
}`,
    go: `func daily_temps(temps []int) []int {
    ans := make([]int, len(temps))
    st := []int{}
    for i, t := range temps {
        for len(st) > 0 && temps[st[len(st)-1]] < t {
            prev := st[len(st)-1]
            st = st[:len(st)-1]
            ans[prev] = i - prev
        }
        st = append(st, i)
    }
    return ans
}`,
  },

  "largest-histogram-rect-hard": {
    javascript: `function largest_histogram(heights) {
  const stack = [];
  let maxArea = 0;
  for (let i = 0; i < heights.length; i++) {
    let start = i;
    while (stack.length && stack[stack.length - 1][1] > heights[i]) {
      const [idx, h] = stack.pop();
      maxArea = Math.max(maxArea, h * (i - idx));
      start = idx;
    }
    stack.push([start, heights[i]]);
  }
  for (const [idx, h] of stack) {
    maxArea = Math.max(maxArea, h * (heights.length - idx));
  }
  return maxArea;
}`,
    typescript: `function largest_histogram(heights: number[]): number {
  const stack: number[][] = [];
  let maxArea: number = 0;
  for (let i = 0; i < heights.length; i++) {
    let start: number = i;
    while (stack.length && stack[stack.length - 1][1] > heights[i]) {
      const pair = stack.pop()!;
      maxArea = Math.max(maxArea, pair[1] * (i - pair[0]));
      start = pair[0];
    }
    stack.push([start, heights[i]]);
  }
  for (const pair of stack) {
    maxArea = Math.max(maxArea, pair[1] * (heights.length - pair[0]));
  }
  return maxArea;
}`,
    cpp: `class Solution {
public:
    int largest_histogram(vector<int>& heights) {
        vector<int> sIdx;
        vector<int> sH;
        int best = 0;
        for (int i = 0; i < heights.size(); i++) {
            int start = i;
            while (!sH.empty() && sH.back() > heights[i]) {
                int idx = sIdx.back(); sIdx.pop_back();
                int h = sH.back(); sH.pop_back();
                best = max(best, h * (i - idx));
                start = idx;
            }
            sIdx.push_back(start);
            sH.push_back(heights[i]);
        }
        int n = heights.size();
        for (int k = 0; k < sIdx.size(); k++) {
            best = max(best, sH[k] * (n - sIdx[k]));
        }
        return best;
    }
};`,
    java: `class Solution {
    public int largest_histogram(int[] heights) {
        List<Integer> sIdx = new ArrayList<>();
        List<Integer> sH = new ArrayList<>();
        int best = 0;
        for (int i = 0; i < heights.length; i++) {
            int start = i;
            while (!sH.isEmpty() && sH.back() > heights[i]) {
                int idx = sIdx.pop_back();
                int h = sH.pop_back();
                best = Math.max(best, h * (i - idx));
                start = idx;
            }
            sIdx.add(start);
            sH.add(heights[i]);
        }
        int n = heights.length;
        for (int k = 0; k < sIdx.size(); k++) {
            best = Math.max(best, sH.get(k) * (n - sIdx.get(k)));
        }
        return best;
    }
}`,
    go: `func largest_histogram(heights []int) int {
    sIdx := []int{}
    sH := []int{}
    best := 0
    for i, h := range heights {
        start := i
        for len(sH) > 0 && sH[len(sH)-1] > h {
            idx := sIdx[len(sIdx)-1]
            ht := sH[len(sH)-1]
            sIdx = sIdx[:len(sIdx)-1]
            sH = sH[:len(sH)-1]
            area := ht * (i - idx)
            if area > best {
                best = area
            }
            start = idx
        }
        sIdx = append(sIdx, start)
        sH = append(sH, h)
    }
    n := len(heights)
    for k := 0; k < len(sIdx); k++ {
        area := sH[k] * (n - sIdx[k])
        if area > best {
            best = area
        }
    }
    return best
}`,
  },

  "koko-eating-bananas": {
    javascript: `function min_eating_speed(piles, h) {
  let lo = 1, hi = Math.max(...piles), ans = hi;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let hours = 0;
    for (const p of piles) hours += ((p + mid - 1) / mid) | 0;
    if (hours <= h) { ans = mid; hi = mid - 1; }
    else lo = mid + 1;
  }
  return ans;
}`,
    typescript: `function min_eating_speed(piles: number[], h: number): number {
  let lo: number = 1, hi: number = Math.max(...piles), ans: number = hi;
  while (lo <= hi) {
    const mid: number = (lo + hi) >> 1;
    let hours: number = 0;
    for (const p of piles) hours += ((p + mid - 1) / mid) | 0;
    if (hours <= h) { ans = mid; hi = mid - 1; }
    else lo = mid + 1;
  }
  return ans;
}`,
    cpp: `class Solution {
public:
    int min_eating_speed(vector<int>& piles, int h) {
        int lo = 1, hi = 1;
        for (int p : piles) hi = max(hi, p);
        int ans = hi;
        while (lo <= hi) {
            int mid = (lo + hi) >> 1;
            int hours = 0;
            for (int p : piles) hours += ((p + mid - 1) / mid) | 0;
            if (hours <= h) { ans = mid; hi = mid - 1; }
            else lo = mid + 1;
        }
        return ans;
    }
};`,
    java: `class Solution {
    public int min_eating_speed(int[] piles, int h) {
        int lo = 1, hi = 1;
        for (int p : piles) hi = Math.max(hi, p);
        int ans = hi;
        while (lo <= hi) {
            int mid = (lo + hi) >> 1;
            int hours = 0;
            for (int p : piles) hours += ((p + mid - 1) / mid) | 0;
            if (hours <= h) { ans = mid; hi = mid - 1; }
            else lo = mid + 1;
        }
        return ans;
    }
}`,
    go: `func min_eating_speed(piles []int, h int) int {
    lo := 1
    hi := 1
    for _, p := range piles {
        if p > hi {
            hi = p
        }
    }
    ans := hi
    for lo <= hi {
        mid := (lo + hi) >> 1
        hours := 0
        for _, p := range piles {
            hours += ((p + mid - 1) / mid) | 0
        }
        if hours <= h {
            ans = mid
            hi = mid - 1
        } else {
            lo = mid + 1
        }
    }
    return ans
}`,
  },

  "median-two-sorted-hard": {
    javascript: `function find_median_sorted(a, b) {
  if (a.length > b.length) [a, b] = [b, a];
  const m = a.length, n = b.length;
  const half = (m + n + 1) >> 1;
  let lo = 0, hi = m;
  while (lo <= hi) {
    const i = (lo + hi) >> 1;
    const j = half - i;
    const al = i > 0 ? a[i - 1] : -1e9;
    const ar = i < m ? a[i] : 1e9;
    const bl = j > 0 ? b[j - 1] : -1e9;
    const br = j < n ? b[j] : 1e9;
    if (al <= br && bl <= ar) {
      if ((m + n) % 2 === 1) return Math.max(al, bl);
      return (Math.max(al, bl) + Math.min(ar, br)) / 2;
    } else if (al > br) hi = i - 1;
    else lo = i + 1;
  }
  return 0;
}`,
    typescript: `function find_median_sorted(a: number[], b: number[]): number {
  if (a.length > b.length) [a, b] = [b, a];
  const m: number = a.length, n: number = b.length;
  const half: number = (m + n + 1) >> 1;
  let lo: number = 0, hi: number = m;
  while (lo <= hi) {
    const i: number = (lo + hi) >> 1;
    const j: number = half - i;
    const al: number = i > 0 ? a[i - 1] : -1e9;
    const ar: number = i < m ? a[i] : 1e9;
    const bl: number = j > 0 ? b[j - 1] : -1e9;
    const br: number = j < n ? b[j] : 1e9;
    if (al <= br && bl <= ar) {
      if ((m + n) % 2 === 1) return Math.max(al, bl);
      return (Math.max(al, bl) + Math.min(ar, br)) / 2;
    } else if (al > br) hi = i - 1;
    else lo = i + 1;
  }
  return 0;
}`,
    cpp: `class Solution {
public:
    double find_median_sorted(vector<int>& a, vector<int>& b) {
        if (a.size() > b.size()) return find_median_sorted(b, a);
        int m = a.size(), n = b.size();
        int half = (m + n + 1) >> 1;
        int lo = 0, hi = m;
        while (lo <= hi) {
            int i = (lo + hi) >> 1;
            int j = half - i;
            int al = i > 0 ? a[i - 1] : -1000000000;
            int ar = i < m ? a[i] : 1000000000;
            int bl = j > 0 ? b[j - 1] : -1000000000;
            int br = j < n ? b[j] : 1000000000;
            if (al <= br && bl <= ar) {
                if ((m + n) % 2 == 1) return max(al, bl);
                return (max(al, bl) + min(ar, br)) / 2.0;
            } else if (al > br) hi = i - 1;
            else lo = i + 1;
        }
        return 0.0;
    }
};`,
    java: `class Solution {
    public double find_median_sorted(int[] a, int[] b) {
        if (a.length > b.length) return find_median_sorted(b, a);
        int m = a.length, n = b.length;
        int half = (m + n + 1) >> 1;
        int lo = 0, hi = m;
        while (lo <= hi) {
            int i = (lo + hi) >> 1;
            int j = half - i;
            int al = i > 0 ? a[i - 1] : -1000000000;
            int ar = i < m ? a[i] : 1000000000;
            int bl = j > 0 ? b[j - 1] : -1000000000;
            int br = j < n ? b[j] : 1000000000;
            if (al <= br && bl <= ar) {
                if ((m + n) % 2 == 1) return Math.max(al, bl);
                return (Math.max(al, bl) + Math.min(ar, br)) / 2.0;
            } else if (al > br) hi = i - 1;
            else lo = i + 1;
        }
        return 0.0;
    }
}`,
    go: `func find_median_sorted(a, b []int) float64 {
    if len(a) > len(b) {
        return find_median_sorted(b, a)
    }
    m := len(a)
    n := len(b)
    half := (m + n + 1) >> 1
    lo := 0
    hi := m
    for lo <= hi {
        i := (lo + hi) >> 1
        j := half - i
        al := -1000000000
        if i > 0 { al = a[i-1] }
        ar := 1000000000
        if i < m { ar = a[i] }
        bl := -1000000000
        if j > 0 { bl = b[j-1] }
        br := 1000000000
        if j < n { br = b[j] }
        if al <= br && bl <= ar {
            lmax := al
            if bl > lmax { lmax = bl }
            if (m+n)%2 == 1 {
                return lmax
            }
            rmin := ar
            if br < rmin { rmin = br }
            return (lmax + rmin) / 2.0
        } else if al > br {
            hi = i - 1
        } else {
            lo = i + 1
        }
    }
    return 0.0
}`,
  },

  "merge-sorted-chains": {
    javascript: `function merge_sorted_lists(a, b) {
  let i = 0, j = 0;
  const out = [];
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) out.push(a[i++]);
    else out.push(b[j++]);
  }
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}`,
    typescript: `function merge_sorted_lists(a: number[], b: number[]): number[] {
  let i: number = 0, j: number = 0;
  const out: number[] = [];
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) out.push(a[i++]);
    else out.push(b[j++]);
  }
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}`,
    cpp: `class Solution {
public:
    vector<int> merge_sorted_lists(vector<int>& a, vector<int>& b) {
        int i = 0, j = 0;
        vector<int> out;
        while (i < a.size() && j < b.size()) {
            if (a[i] <= b[j]) out.push_back(a[i++]);
            else out.push_back(b[j++]);
        }
        while (i < a.size()) out.push_back(a[i++]);
        while (j < b.size()) out.push_back(b[j++]);
        return out;
    }
};`,
    java: `class Solution {
    public List<Integer> merge_sorted_lists(int[] a, int[] b) {
        int i = 0, j = 0;
        List<Integer> out = new ArrayList<>();
        while (i < a.length && j < b.length) {
            if (a[i] <= b[j]) out.add(a[i++]);
            else out.add(b[j++]);
        }
        while (i < a.length) out.add(a[i++]);
        while (j < b.length) out.add(b[j++]);
        return out;
    }
}`,
    go: `func merge_sorted_lists(a, b []int) []int {
    i := 0
    j := 0
    out := []int{}
    for i < len(a) && j < len(b) {
        if a[i] <= b[j] {
            out = append(out, a[i])
            i++
        } else {
            out = append(out, b[j])
            j++
        }
    }
    for i < len(a) {
        out = append(out, a[i])
        i++
    }
    for j < len(b) {
        out = append(out, b[j])
        j++
    }
    return out
}`,
  },

  "merge-k-sorted-streams-hard": {
    javascript: `function merge_k_lists(lists) {
  if (!lists.length) return [];
  function mergeTwo(x, y) {
    let i = 0, j = 0;
    const out = [];
    while (i < x.length && j < y.length) {
      if (x[i] <= y[j]) out.push(x[i++]);
      else out.push(y[j++]);
    }
    while (i < x.length) out.push(x[i++]);
    while (j < y.length) out.push(y[j++]);
    return out;
  }
  let cur = lists;
  while (cur.length > 1) {
    const nxt = [];
    for (let i = 0; i < cur.length; i += 2) {
      nxt.push(mergeTwo(cur[i], cur[i + 1] ?? []));
    }
    cur = nxt;
  }
  return cur[0];
}`,
    typescript: `function merge_k_lists(lists: number[][]): number[] {
  if (!lists.length) return [];
  function mergeTwo(x: number[], y: number[]): number[] {
    let i = 0, j = 0;
    const out: number[] = [];
    while (i < x.length && j < y.length) {
      if (x[i] <= y[j]) out.push(x[i++]);
      else out.push(y[j++]);
    }
    while (i < x.length) out.push(x[i++]);
    while (j < y.length) out.push(y[j++]);
    return out;
  }
  let cur: number[][] = lists;
  while (cur.length > 1) {
    const nxt: number[][] = [];
    for (let i = 0; i < cur.length; i += 2) {
      nxt.push(mergeTwo(cur[i], cur[i + 1] ?? []));
    }
    cur = nxt;
  }
  return cur[0];
}`,
    cpp: `class Solution {
public:
    vector<int> mergeTwo(vector<int>& x, vector<int>& y) {
        int i = 0, j = 0;
        vector<int> out;
        while (i < x.size() && j < y.size()) {
            if (x[i] <= y[j]) out.push_back(x[i++]);
            else out.push_back(y[j++]);
        }
        while (i < x.size()) out.push_back(x[i++]);
        while (j < y.size()) out.push_back(y[j++]);
        return out;
    }
    vector<int> merge_k_lists(vector<vector<int>>& lists) {
        if (lists.empty()) return {};
        vector<vector<int>> cur = lists;
        while (cur.size() > 1) {
            vector<vector<int>> nxt;
            for (int i = 0; i < cur.size(); i += 2) {
                vector<int> r = i + 1 < cur.size() ? cur[i + 1] : vector<int>{};
                nxt.push_back(mergeTwo(cur[i], r));
            }
            cur = nxt;
        }
        return cur[0];
    }
};`,
    java: `class Solution {
    public List<Integer> mergeTwo(int[] x, int[] y) {
        int i = 0, j = 0;
        List<Integer> out = new ArrayList<>();
        while (i < x.length && j < y.length) {
            if (x[i] <= y[j]) out.add(x[i++]);
            else out.add(y[j++]);
        }
        while (i < x.length) out.add(x[i++]);
        while (j < y.length) out.add(y[j++]);
        return out;
    }
    public List<Integer> merge_k_lists(int[][] lists) {
        if (lists.length == 0) return new ArrayList<>();
        List<int[]> cur = Arrays.copyOf(lists, lists.length);
        while (cur.size() > 1) {
            List<int[]> nxt = new ArrayList<>();
            for (int i = 0; i < cur.size(); i += 2) {
                int[] l2 = i + 1 < cur.size() ? cur.get(i + 1) : new int[] {};
                nxt.add(mergeTwo(cur.get(i), l2));
            }
            cur = nxt;
        }
        return cur.get(0);
    }
}`,
    go: `func mergeTwoLists(x, y []int) []int {
    i := 0
    j := 0
    out := []int{}
    for i < len(x) && j < len(y) {
        if x[i] <= y[j] {
            out = append(out, x[i])
            i++
        } else {
            out = append(out, y[j])
            j++
        }
    }
    for i < len(x) {
        out = append(out, x[i])
        i++
    }
    for j < len(y) {
        out = append(out, y[j])
        j++
    }
    return out
}
func merge_k_lists(lists [][]int) []int {
    if len(lists) == 0 {
        return []int{}
    }
    cur := lists
    for len(cur) > 1 {
        nxt := [][]int{}
        for i := 0; i < len(cur); i += 2 {
            right := []int{}
            if i+1 < len(cur) {
                right = cur[i+1]
            }
            nxt = append(nxt, mergeTwoLists(cur[i], right))
        }
        cur = nxt
    }
    return cur[0]
}`,
  },

  "invert-binary-tree": {
    javascript: `function invert_tree_bfs(level_order) {
  const n = level_order.length;
  if (n === 0) return [];
  const out = new Array(n).fill(null);
  function mirror(src, dst) {
    if (src >= n || level_order[src] === null || dst >= n) return;
    out[dst] = level_order[src];
    mirror(2 * src + 1, 2 * dst + 2);
    mirror(2 * src + 2, 2 * dst + 1);
  }
  mirror(0, 0);
  return out;
}`,
    typescript: `function invert_tree_bfs(level_order: (number | null)[]): (number | null)[] {
  const n: number = level_order.length;
  if (n === 0) return [];
  const out: (number | null)[] = new Array(n).fill(null);
  function mirror(src: number, dst: number): void {
    if (src >= n || level_order[src] === null || dst >= n) return;
    out[dst] = level_order[src];
    mirror(2 * src + 1, 2 * dst + 2);
    mirror(2 * src + 2, 2 * dst + 1);
  }
  mirror(0, 0);
  return out;
}`,
    cpp: `class Solution {
public:
    void mirrorTree(vector<int>& srcArr, int src, int dst, int n, vector<int>& out) {
        if (src >= n || srcArr[src] == nullptr || dst >= n) return;
        out[dst] = srcArr[src];
        mirrorTree(srcArr, 2 * src + 1, 2 * dst + 2, n, out);
        mirrorTree(srcArr, 2 * src + 2, 2 * dst + 1, n, out);
    }
    vector<int> invert_tree_bfs(vector<int>& level_order) {
        int n = level_order.size();
        if (n == 0) return {};
        vector<int> out(n, nullptr);
        mirrorTree(level_order, 0, 0, n, out);
        return out;
    }
};`,
    java: `class Solution {
    public void mirrorTree(Object[] srcArr, int src, int dst, int n, Object[] out) {
        if (src >= n || srcArr[src] == null || dst >= n) return;
        out[dst] = srcArr[src];
        mirrorTree(srcArr, 2 * src + 1, 2 * dst + 2, n, out);
        mirrorTree(srcArr, 2 * src + 2, 2 * dst + 1, n, out);
    }
    public Object[] invert_tree_bfs(Object[] level_order) {
        int n = level_order.length;
        if (n == 0) return new Object[] {};
        Object[] out = new Object[n];
        Arrays.fill(out, null);
        mirrorTree(level_order, 0, 0, n, out);
        return out;
    }
}`,
    go: `func mirrorTree(srcArr []int, src, dst, n int, out []int) {
    if src >= n || srcArr[src] == nil || dst >= n {
        return
    }
    out[dst] = srcArr[src]
    mirrorTree(srcArr, 2*src+1, 2*dst+2, n, out)
    mirrorTree(srcArr, 2*src+2, 2*dst+1, n, out)
}
func invert_tree_bfs(level_order []int) []int {
    n := len(level_order)
    if n == 0 {
        return []int{}
    }
    out := make([]int, n)
    for i := 0; i < n; i++ {
        out[i] = nil
    }
    mirrorTree(level_order, 0, 0, n, out)
    return out
}`,
  },

  "binary-tree-level-order": {
    javascript: `function level_order_values(level_order) {
  if (!level_order.length || level_order[0] === null) return [];
  const res = [];
  let q = [0];
  const n = level_order.length;
  while (q.length > 0) {
    const row = [], nxt = [];
    for (const idx of q) {
      const val = level_order[idx];
      if (val !== null) {
        row.push(val);
        if (2 * idx + 1 < n && level_order[2 * idx + 1] !== null) nxt.push(2 * idx + 1);
        if (2 * idx + 2 < n && level_order[2 * idx + 2] !== null) nxt.push(2 * idx + 2);
      }
    }
    if (row.length) res.push(row);
    q = nxt;
  }
  return res;
}`,
    typescript: `function level_order_values(level_order: (number | null)[]): number[][] {
  if (!level_order.length || level_order[0] === null) return [];
  const res: number[][] = [];
  let q: number[] = [0];
  const n: number = level_order.length;
  while (q.length > 0) {
    const row: number[] = [], nxt: number[] = [];
    for (const idx of q) {
      const val = level_order[idx];
      if (val !== null) {
        row.push(val);
        if (2 * idx + 1 < n && level_order[2 * idx + 1] !== null) nxt.push(2 * idx + 1);
        if (2 * idx + 2 < n && level_order[2 * idx + 2] !== null) nxt.push(2 * idx + 2);
      }
    }
    if (row.length) res.push(row);
    q = nxt;
  }
  return res;
}`,
    cpp: `class Solution {
public:
    vector<vector<int>> level_order_values(vector<int>& level_order) {
        if (level_order.empty() || level_order[0] == nullptr) return {};
        vector<vector<int>> res;
        vector<int> q = {0};
        int n = level_order.size();
        while (!q.empty()) {
            vector<int> row;
            vector<int> nxt;
            for (int idx : q) {
                if (level_order[idx] != nullptr) {
                    row.push_back(level_order[idx]);
                    if (2 * idx + 1 < n && level_order[2 * idx + 1] != nullptr) nxt.push_back(2 * idx + 1);
                    if (2 * idx + 2 < n && level_order[2 * idx + 2] != nullptr) nxt.push_back(2 * idx + 2);
                }
            }
            if (!row.empty()) res.push_back(row);
            q = nxt;
        }
        return res;
    }
};`,
    java: `class Solution {
    public List<List<Integer>> level_order_values(Object[] level_order) {
        if (level_order.length == 0 || level_order[0] == null) return new ArrayList<>();
        List<List<Integer>> res = new ArrayList<>();
        List<Integer> q = new int[] { 0 };
        int n = level_order.length;
        while (!q.isEmpty()) {
            List<Integer> row = new ArrayList<>();
            List<Integer> nxt = new ArrayList<>();
            for (int idx : q) {
                if (level_order[idx] != null) {
                    row.add(level_order[idx]);
                    if (2 * idx + 1 < n && level_order[2 * idx + 1] != null) nxt.add(2 * idx + 1);
                    if (2 * idx + 2 < n && level_order[2 * idx + 2] != null) nxt.add(2 * idx + 2);
                }
            }
            if (!row.isEmpty()) res.add(row);
            q = nxt;
        }
        return res;
    }
}`,
    go: `func level_order_values(level_order []int) [][]int {
    if len(level_order) == 0 || level_order[0] == nil {
        return [][]int{}
    }
    res := [][]int{}
    q := []int{0}
    n := len(level_order)
    for len(q) > 0 {
        row := []int{}
        nxt := []int{}
        for _, idx := range q {
            if level_order[idx] != nil {
                row = append(row, level_order[idx])
                if 2*idx+1 < n && level_order[2*idx+1] != nil {
                    nxt = append(nxt, 2*idx+1)
                }
                if 2*idx+2 < n && level_order[2*idx+2] != nil {
                    nxt = append(nxt, 2*idx+2)
                }
            }
        }
        if len(row) > 0 {
            res = append(res, row)
        }
        q = nxt
    }
    return res
}`,
  },

  "top-k-frequent-elements": {
    javascript: `function top_k_frequent(nums, k) {
  const counts = new Map();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map((e) => e[0]);
}`,
    typescript: `function top_k_frequent(nums: number[], k: number): number[] {
  const counts = new Map<number, number>();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map((e) => e[0]);
}`,
    cpp: `class Solution {
public:
    vector<int> top_k_frequent(vector<int>& nums, int k) {
        unordered_map<int, int> counts;
        for (int x : nums) counts[x] = counts[x] + 1;
        vector<vector<int>> buckets;
        for (int i = 0; i <= nums.size(); i++) buckets.push_back({});
        for (auto val : counts.keys()) {
            int f = counts[val];
            buckets[f].push_back(val);
        }
        vector<int> res;
        for (int f = nums.size(); f >= 1 && res.size() < k; f--) {
            for (int v : buckets[f]) {
                res.push_back(v);
                if (res.size() == k) return res;
            }
        }
        return res;
    }
};`,
    java: `class Solution {
    public List<Integer> top_k_frequent(int[] nums, int k) {
        Map<Integer, Integer> counts = new HashMap<>();
        for (int x : nums) counts.put(x, counts.getOrDefault(x, 0) + 1);
        List<Integer> keys = counts.keys();
        keys.sort((a, b) -> counts.get(b) - counts.get(a));
        return keys.slice(0, k);
    }
}`,
    go: `func top_k_frequent(nums []int, k int) []int {
    counts := make(map[int]int)
    for _, x := range nums {
        counts[x] = counts[x] + 1
    }
    keys := counts.keys()
    keys.sort(func(a, b int) int {
        return counts[b] - counts[a]
    })
    return keys[:k]
}`,
  },

  "coin-change-min-dp": {
    javascript: `function min_coins(coins, amount) {
  const dp = new Array(amount + 1).fill(amount + 1);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      if (a - c >= 0 && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
    }
  }
  return dp[amount] > amount ? -1 : dp[amount];
}`,
    typescript: `function min_coins(coins: number[], amount: number): number {
  const dp: number[] = new Array(amount + 1).fill(amount + 1);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      if (a - c >= 0 && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
    }
  }
  return dp[amount] > amount ? -1 : dp[amount];
}`,
    cpp: `class Solution {
public:
    int min_coins(vector<int>& coins, int amount) {
        vector<int> dp(amount + 1, amount + 1);
        dp[0] = 0;
        for (int a = 1; a <= amount; a++) {
            for (int c : coins) {
                if (a - c >= 0 && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
            }
        }
        return dp[amount] > amount ? -1 : dp[amount];
    }
};`,
    java: `class Solution {
    public int min_coins(int[] coins, int amount) {
        int[] dp = new int[amount + 1];
        Arrays.fill(dp, amount + 1);
        dp[0] = 0;
        for (int a = 1; a <= amount; a++) {
            for (int c : coins) {
                if (a - c >= 0 && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
            }
        }
        return dp[amount] > amount ? -1 : dp[amount];
    }
}`,
    go: `func min_coins(coins []int, amount int) int {
    dp := make([]int, amount+1)
    for a := 0; a <= amount; a++ {
        dp[a] = amount + 1
    }
    dp[0] = 0
    for a := 1; a <= amount; a++ {
        for _, c := range coins {
            if a-c >= 0 && dp[a-c]+1 < dp[a] {
                dp[a] = dp[a-c] + 1
            }
        }
    }
    if dp[amount] > amount {
        return -1
    }
    return dp[amount]
}`,
  },

  "word-break-prefixes": {
    javascript: `function can_word_break(s, word_dict) {
  const n = s.length;
  const dp = new Array(n + 1).fill(false);
  dp[n] = true;
  for (let i = n - 1; i >= 0; i--) {
    for (const w of word_dict) {
      if (i + w.length <= n && s.slice(i, i + w.length) === w && dp[i + w.length]) {
        dp[i] = true;
        break;
      }
    }
  }
  return dp[0];
}`,
    typescript: `function can_word_break(s: string, word_dict: string[]): boolean {
  const n: number = s.length;
  const dp: boolean[] = new Array(n + 1).fill(false);
  dp[n] = true;
  for (let i = n - 1; i >= 0; i--) {
    for (const w of word_dict) {
      if (i + w.length <= n && s.slice(i, i + w.length) === w && dp[i + w.length]) {
        dp[i] = true;
        break;
      }
    }
  }
  return dp[0];
}`,
    cpp: `class Solution {
public:
    bool can_word_break(string s, vector<string>& word_dict) {
        int n = s.size();
        vector<int> dp(n + 1, false);
        dp[n] = true;
        for (int i = n - 1; i >= 0; i--) {
            for (const auto& w : word_dict) {
                if (i + w.size() <= n && s.substr(i, w.size()) == w && dp[i + w.size()]) {
                    dp[i] = true;
                    break;
                }
            }
        }
        return dp[0];
    }
};`,
    java: `class Solution {
    public boolean can_word_break(String s, List<String> word_dict) {
        int n = s.length();
        boolean[] dp = new boolean[n + 1];
        Arrays.fill(dp, false);
        dp[n] = true;
        for (int i = n - 1; i >= 0; i--) {
            for (String w : word_dict) {
                if (i + w.length() <= n && s.substring(i, i + w.length()).equals(w) && dp[i + w.length()]) {
                    dp[i] = true;
                    break;
                }
            }
        }
        return dp[0];
    }
}`,
    go: `func can_word_break(s string, word_dict []string) bool {
    n := len(s)
    dp := make([]bool, n+1)
    for k := 0; k <= n; k++ {
        dp[k] = false
    }
    dp[n] = true
    for i := n - 1; i >= 0; i-- {
        for _, w := range word_dict {
            if i+len(w) <= n && s[i:i+len(w)] == w && dp[i+len(w)] {
                dp[i] = true
                break
            }
        }
    }
    return dp[0]
}`,
  },

  "edit-distance-dp-hard": {
    javascript: `function min_edit_distance(w1, w2) {
  const m = w1.length, n = w2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (w1[i - 1] === w2[j - 1]) dp[i][j] = dp[i - 1][j - 1];
      else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}`,
    typescript: `function min_edit_distance(w1: string, w2: string): number {
  const m: number = w1.length, n: number = w2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (w1[i - 1] === w2[j - 1]) dp[i][j] = dp[i - 1][j - 1];
      else dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}`,
    cpp: `class Solution {
public:
    int min_edit_distance(string w1, string w2) {
        int m = w1.size(), n = w2.size();
        vector<vector<int>> dp(m + 1, vector<int>(n + 1, 0));
        for (int i = 0; i <= m; i++) dp[i][0] = i;
        for (int j = 0; j <= n; j++) dp[0][j] = j;
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (w1[i - 1] == w2[j - 1]) dp[i][j] = dp[i - 1][j - 1];
                else dp[i][j] = 1 + min(dp[i - 1][j], min(dp[i][j - 1], dp[i - 1][j - 1]));
            }
        }
        return dp[m][n];
    }
};`,
    java: `class Solution {
    public int min_edit_distance(String w1, String w2) {
        int m = w1.length(), n = w2.length();
        int[][] dp = Array.from({ length: m + 1 }, () -> new int[n + 1]);
        for (int i = 0; i <= m; i++) dp[i][0] = i;
        for (int j = 0; j <= n; j++) dp[0][j] = j;
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (w1.charAt(i - 1) == w2.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
                else dp[i][j] = 1 + Math.min(dp[i - 1][j], Math.min(dp[i][j - 1], dp[i - 1][j - 1]));
            }
        }
        return dp[m][n];
    }
}`,
    go: `func min_edit_distance(w1 string, w2 string) int {
    m := len(w1)
    n := len(w2)
    dp := [][]int{}
    for i := 0; i <= m; i++ {
        row := make([]int, n+1)
        row[0] = i
        dp = append(dp, row)
    }
    for j := 0; j <= n; j++ {
        dp[0][j] = j
    }
    for i := 1; i <= m; i++ {
        for j := 1; j <= n; j++ {
            if w1[i-1] == w2[j-1] {
                dp[i][j] = dp[i-1][j-1]
            } else {
                best := dp[i-1][j]
                if dp[i][j-1] < best { best = dp[i][j-1] }
                if dp[i-1][j-1] < best { best = dp[i-1][j-1] }
                dp[i][j] = 1 + best
            }
        }
    }
    return dp[m][n]
}`,
  },

  "n-queens-count-hard": {
    javascript: `function count_n_queens(n) {
  const cols = new Set(), d1 = new Set(), d2 = new Set();
  function dfs(r) {
    if (r === n) return 1;
    let total = 0;
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || d1.has(r + c) || d2.has(r - c)) continue;
      cols.add(c); d1.add(r + c); d2.add(r - c);
      total += dfs(r + 1);
      cols.delete(c); d1.delete(r + c); d2.delete(r - c);
    }
    return total;
  }
  return dfs(0);
}`,
    typescript: `function count_n_queens(n: number): number {
  const cols = new Set<number>(), d1 = new Set<number>(), d2 = new Set<number>();
  function dfs(r: number): number {
    if (r === n) return 1;
    let total: number = 0;
    for (let c = 0; c < n; c++) {
      if (cols.has(c) || d1.has(r + c) || d2.has(r - c)) continue;
      cols.add(c); d1.add(r + c); d2.add(r - c);
      total += dfs(r + 1);
      cols.delete(c); d1.delete(r + c); d2.delete(r - c);
    }
    return total;
  }
  return dfs(0);
}`,
    cpp: `class Solution {
public:
    int dfsQ(int r, int n, unordered_set<int>& cols, unordered_set<int>& d1, unordered_set<int>& d2) {
        if (r == n) return 1;
        int cnt = 0;
        for (int c = 0; c < n; c++) {
            if (cols.count(c) || d1.count(r + c) || d2.count(r - c)) continue;
            cols.insert(c); d1.insert(r + c); d2.insert(r - c);
            cnt += dfsQ(r + 1, n, cols, d1, d2);
            cols.erase(c); d1.erase(r + c); d2.erase(r - c);
        }
        return cnt;
    }
    int count_n_queens(int n) {
        unordered_set<int> cols;
        unordered_set<int> d1;
        unordered_set<int> d2;
        return dfsQ(0, n, cols, d1, d2);
    }
};`,
    java: `class Solution {
    public int dfsQ(int r, int n, Set<Integer> cols, Set<Integer> d1, Set<Integer> d2) {
        if (r == n) return 1;
        int cnt = 0;
        for (int c = 0; c < n; c++) {
            if (cols.contains(c) || d1.contains(r + c) || d2.contains(r - c)) continue;
            cols.add(c); d1.add(r + c); d2.add(r - c);
            cnt += dfsQ(r + 1, n, cols, d1, d2);
            cols.remove(c); d1.remove(r + c); d2.remove(r - c);
        }
        return cnt;
    }
    public int count_n_queens(int n) {
        Set<Integer> cols = new HashSet<>();
        Set<Integer> d1 = new HashSet<>();
        Set<Integer> d2 = new HashSet<>();
        return dfsQ(0, n, cols, d1, d2);
    }
}`,
    go: `func dfsQueens(r, n int, cols, d1, d2 map[int]bool) int {
    if r == n {
        return 1
    }
    cnt := 0
    for c := 0; c < n; c++ {
        if cols[c] || d1[r+c] || d2[r-c] {
            continue
        }
        cols[c] = true
        d1[r+c] = true
        d2[r-c] = true
        cnt += dfsQueens(r+1, n, cols, d1, d2)
        delete(cols, c)
        delete(d1, r+c)
        delete(d2, r-c)
    }
    return cnt
}
func count_n_queens(n int) int {
    return dfsQueens(0, n, make(map[int]bool), make(map[int]bool), make(map[int]bool))
}`,
  },

  "word-ladder-bfs-hard": {
    javascript: `function shortest_word_ladder(begin_word, end_word, word_list) {
  const pool = new Set(word_list);
  if (!pool.has(end_word)) return 0;
  if (begin_word === end_word) return 1;
  let q = [begin_word];
  const visited = new Set([begin_word]);
  let steps = 1;
  while (q.length > 0) {
    const nxt = [];
    for (const word of q) {
      if (word === end_word) return steps;
      for (const cand of word_list) {
        if (visited.has(cand) || cand.length !== word.length) continue;
        let diff = 0;
        for (let k = 0; k < word.length; k++) {
          if (word[k] !== cand[k]) { diff++; if (diff > 1) break; }
        }
        if (diff === 1) { visited.add(cand); nxt.push(cand); }
      }
    }
    q = nxt;
    steps++;
  }
  return 0;
}`,
    typescript: `function shortest_word_ladder(begin_word: string, end_word: string, word_list: string[]): number {
  const pool = new Set<string>(word_list);
  if (!pool.has(end_word)) return 0;
  if (begin_word === end_word) return 1;
  let q: string[] = [begin_word];
  const visited = new Set<string>([begin_word]);
  let steps: number = 1;
  while (q.length > 0) {
    const nxt: string[] = [];
    for (const word of q) {
      if (word === end_word) return steps;
      for (const cand of word_list) {
        if (visited.has(cand) || cand.length !== word.length) continue;
        let diff: number = 0;
        for (let k = 0; k < word.length; k++) {
          if (word[k] !== cand[k]) { diff++; if (diff > 1) break; }
        }
        if (diff === 1) { visited.add(cand); nxt.push(cand); }
      }
    }
    q = nxt;
    steps++;
  }
  return 0;
}`,
    cpp: `class Solution {
public:
    int shortest_word_ladder(string begin_word, string end_word, vector<string>& word_list) {
        unordered_set<string> pool;
        for (const auto& w : word_list) pool.insert(w);
        if (!pool.count(end_word)) return 0;
        if (begin_word == end_word) return 1;
        vector<string> q = {begin_word};
        unordered_set<string> visited;
        visited.insert(begin_word);
        int steps = 1;
        while (!q.empty()) {
            vector<string> nxt;
            for (const auto& word : q) {
                if (word == end_word) return steps;
                for (const auto& cand : word_list) {
                    if (visited.count(cand) || cand.size() != word.size()) continue;
                    int diff = 0;
                    for (int k = 0; k < word.size(); k++) {
                        if (word[k] != cand[k]) { diff++; if (diff > 1) break; }
                    }
                    if (diff == 1) { visited.insert(cand); nxt.push_back(cand); }
                }
            }
            q = nxt;
            steps++;
        }
        return 0;
    }
};`,
    java: `class Solution {
    public int shortest_word_ladder(String begin_word, String end_word, List<String> word_list) {
        if (!word_list.contains(end_word)) return 0;
        if (begin_word.equals(end_word)) return 1;
        List<String> q = new ArrayList<>();
        q.add(begin_word);
        Set<String> visited = new HashSet<>();
        visited.add(begin_word);
        int steps = 1;
        while (!q.isEmpty()) {
            List<String> nxt = new ArrayList<>();
            for (String word : q) {
                if (word.equals(end_word)) return steps;
                for (String cand : word_list) {
                    if (visited.contains(cand) || cand.length() != word.length()) continue;
                    int diff = 0;
                    for (int k = 0; k < word.length(); k++) {
                        if (!word.substring(k, k + 1).equals(cand.substring(k, k + 1))) {
                            diff++;
                            if (diff > 1) break;
                        }
                    }
                    if (diff == 1) { visited.add(cand); nxt.add(cand); }
                }
            }
            q = nxt;
            steps++;
        }
        return 0;
    }
}`,
    go: `func shortest_word_ladder(begin_word string, end_word string, word_list []string) int {
    pool := make(map[string]bool)
    for _, w := range word_list {
        pool[w] = true
    }
    if !pool[end_word] {
        return 0
    }
    if begin_word == end_word {
        return 1
    }
    q := []string{begin_word}
    visited := make(map[string]bool)
    visited[begin_word] = true
    steps := 1
    for len(q) > 0 {
        nxt := []string{}
        for _, word := range q {
            if word == end_word {
                return steps
            }
            for _, cand := range word_list {
                if visited[cand] || len(cand) != len(word) {
                    continue
                }
                diff := 0
                for k := 0; k < len(word); k++ {
                    if word[k] != cand[k] {
                        diff++
                        if diff > 1 {
                            break
                        }
                    }
                }
                if diff == 1 {
                    visited[cand] = true
                    nxt = append(nxt, cand)
                }
            }
        }
        q = nxt
        steps++
    }
    return 0
}`,
  },

  "valid-palindrome-clean": {
    javascript: `function is_palindrome_clean(s) {
  let clean = "";
  for (const ch of s.toLowerCase()) {
    if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) clean += ch;
  }
  let l = 0, r = clean.length - 1;
  while (l < r) {
    if (clean[l] !== clean[r]) return false;
    l++; r--;
  }
  return true;
}`,
    typescript: `function is_palindrome_clean(s: string): boolean {
  let clean: string = "";
  for (const ch of s.toLowerCase()) {
    if ((ch >= "a" && ch <= "z") || (ch >= "0" && ch <= "9")) clean += ch;
  }
  let l: number = 0, r: number = clean.length - 1;
  while (l < r) {
    if (clean[l] !== clean[r]) return false;
    l++; r--;
  }
  return true;
}`,
    cpp: `class Solution {
public:
    bool is_palindrome_clean(string s) {
        string clean = "";
        for (char ch : s) {
            auto low = Character.toLowerCase(ch);
            if (Character.isLetterOrDigit(low)) clean += low;
        }
        int l = 0, r = clean.size() - 1;
        while (l < r) {
            if (clean[l] != clean[r]) return false;
            l++; r--;
        }
        return true;
    }
};`,
    java: `class Solution {
    public boolean is_palindrome_clean(String s) {
        String clean = "";
        for (int i = 0; i < s.length(); i++) {
            String ch = s.substring(i, i + 1);
            if (Character.isLetterOrDigit(ch)) clean += Character.toLowerCase(ch);
        }
        int l = 0, r = clean.length() - 1;
        while (l < r) {
            if (!clean.substring(l, l + 1).equals(clean.substring(r, r + 1))) return false;
            l++; r--;
        }
        return true;
    }
}`,
    go: `func is_palindrome_clean(s string) bool {
    clean := ""
    for _, ch := range s {
        low := Character.toLowerCase(ch)
        if Character.isLetterOrDigit(low) {
            clean += low
        }
    }
    l := 0
    r := len(clean) - 1
    for l < r {
        if clean[l] != clean[r] {
            return false
        }
        l++
        r--
    }
    return true
}`,
  },

  "missing-number-xor": {
    javascript: `function missing_number(nums) {
  let acc = nums.length;
  for (let i = 0; i < nums.length; i++) acc ^= i ^ nums[i];
  return acc;
}`,
    typescript: `function missing_number(nums: number[]): number {
  let acc: number = nums.length;
  for (let i = 0; i < nums.length; i++) acc ^= i ^ nums[i];
  return acc;
}`,
    cpp: `class Solution {
public:
    int missing_number(vector<int>& nums) {
        int acc = nums.size();
        for (int i = 0; i < nums.size(); i++) acc ^= i ^ nums[i];
        return acc;
    }
};`,
    java: `class Solution {
    public int missing_number(int[] nums) {
        int acc = nums.length;
        for (int i = 0; i < nums.length; i++) acc ^= i ^ nums[i];
        return acc;
    }
}`,
    go: `func missing_number(nums []int) int {
    acc := len(nums)
    for i, v := range nums {
        acc ^= i ^ v
    }
    return acc
}`,
  },

  "insert-merge-interval": {
    javascript: `function insert_interval(intervals, new_iv) {
  const res = [];
  let s = new_iv[0], e = new_iv[1], placed = false;
  for (const iv of intervals) {
    if (iv[1] < s) {
      res.push(iv);
    } else if (iv[0] > e) {
      if (!placed) { res.push([s, e]); placed = true; }
      res.push(iv);
    } else {
      s = Math.min(s, iv[0]);
      e = Math.max(e, iv[1]);
    }
  }
  if (!placed) res.push([s, e]);
  return res;
}`,
    typescript: `function insert_interval(intervals: number[][], new_iv: number[]): number[][] {
  const res: number[][] = [];
  let s: number = new_iv[0], e: number = new_iv[1], placed: boolean = false;
  for (const iv of intervals) {
    if (iv[1] < s) {
      res.push(iv);
    } else if (iv[0] > e) {
      if (!placed) { res.push([s, e]); placed = true; }
      res.push(iv);
    } else {
      s = Math.min(s, iv[0]);
      e = Math.max(e, iv[1]);
    }
  }
  if (!placed) res.push([s, e]);
  return res;
}`,
    cpp: `class Solution {
public:
    vector<vector<int>> insert_interval(vector<vector<int>>& intervals, vector<int>& new_iv) {
        vector<vector<int>> res;
        int s = new_iv[0], e = new_iv[1];
        bool placed = false;
        for (const auto& iv : intervals) {
            if (iv[1] < s) {
                res.push_back(iv);
            } else if (iv[0] > e) {
                if (!placed) { vector<int> box = {s, e}; res.push_back(box); placed = true; }
                res.push_back(iv);
            } else {
                s = min(s, iv[0]);
                e = max(e, iv[1]);
            }
        }
        if (!placed) { vector<int> box = {s, e}; res.push_back(box); }
        return res;
    }
};`,
    java: `class Solution {
    public List<List<Integer>> insert_interval(int[][] intervals, int[] new_iv) {
        List<List<Integer>> res = new ArrayList<>();
        int s = new_iv[0], e = new_iv[1];
        boolean placed = false;
        for (int[] iv : intervals) {
            if (iv[1] < s) {
                res.add(iv);
            } else if (iv[0] > e) {
                if (!placed) { res.add(new int[] { s, e }); placed = true; }
                res.add(iv);
            } else {
                s = Math.min(s, iv[0]);
                e = Math.max(e, iv[1]);
            }
        }
        if (!placed) res.add(new int[] { s, e });
        return res;
    }
}`,
    go: `func insert_interval(intervals [][]int, new_iv []int) [][]int {
    res := [][]int{}
    s := new_iv[0]
    e := new_iv[1]
    placed := false
    for _, iv := range intervals {
        if iv[1] < s {
            res = append(res, iv)
        } else if iv[0] > e {
            if !placed {
                res = append(res, []int{s, e})
                placed = true
            }
            res = append(res, iv)
        } else {
            if iv[0] < s { s = iv[0] }
            if iv[1] > e { e = iv[1] }
        }
    }
    if !placed {
        res = append(res, []int{s, e})
    }
    return res
}`,
  },

  "sum-range-loop-basics": {
    javascript: `function range_sum_queries(nums, queries) {
  const prefix = [0];
  let run = 0;
  for (const x of nums) { run += x; prefix.push(run); }
  return queries.map((q) => prefix[q[1] + 1] - prefix[q[0]]);
}`,
    typescript: `function range_sum_queries(nums: number[], queries: number[][]): number[] {
  const prefix: number[] = [0];
  let run: number = 0;
  for (const x of nums) { run += x; prefix.push(run); }
  return queries.map((q) => prefix[q[1] + 1] - prefix[q[0]]);
}`,
    cpp: `class Solution {
public:
    vector<int> range_sum_queries(vector<int>& nums, vector<vector<int>>& queries) {
        vector<int> prefix = {0};
        int run = 0;
        for (int x : nums) { run += x; prefix.push_back(run); }
        vector<int> ans;
        for (const auto& q : queries) ans.push_back(prefix[q[1] + 1] - prefix[q[0]]);
        return ans;
    }
};`,
    java: `class Solution {
    public List<Integer> range_sum_queries(int[] nums, int[][] queries) {
        List<Integer> prefix = new ArrayList<>();
        prefix.add(0);
        int run = 0;
        for (int x : nums) { run += x; prefix.add(run); }
        List<Integer> ans = new ArrayList<>();
        for (int[] q : queries) ans.add(prefix.get(q[1] + 1) - prefix.get(q[0]));
        return ans;
    }
}`,
    go: `func range_sum_queries(nums []int, queries [][]int) []int {
    prefix := []int{0}
    run := 0
    for _, x := range nums {
        run += x
        prefix = append(prefix, run)
    }
    ans := []int{}
    for _, q := range queries {
        ans = append(ans, prefix[q[1]+1]-prefix[q[0]])
    }
    return ans
}`,
  },

  "trie-autocomplete-prefix": {
    javascript: `function top_autocomplete(words, prefix) {
  return [...words]
    .sort()
    .filter((w) => w.startsWith(prefix))
    .slice(0, 3);
}`,
    typescript: `function top_autocomplete(words: string[], prefix: string): string[] {
  return [...words]
    .sort()
    .filter((w) => w.startsWith(prefix))
    .slice(0, 3);
}`,
    cpp: `class Solution {
public:
    vector<string> top_autocomplete(vector<string>& words, string prefix) {
        vector<string> ordered = words.slice();
        sort(ordered.begin(), ordered.end());
        vector<string> out;
        for (const auto& w : ordered) {
            if (w.size() >= prefix.size() && w.substr(0, prefix.size()) == prefix) {
                out.push_back(w);
                if (out.size() == 3) break;
            }
        }
        return out;
    }
};`,
    java: `class Solution {
    public List<String> top_autocomplete(List<String> words, String prefix) {
        List<String> ordered = new ArrayList<>(words);
        ordered.sort();
        List<String> out = new ArrayList<>();
        for (String w : ordered) {
            if (w.startsWith(prefix)) {
                out.add(w);
                if (out.size() == 3) break;
            }
        }
        return out;
    }
}`,
    go: `func top_autocomplete(words []string, prefix string) []string {
    ordered := append([]string{}, words...)
    sort(ordered)
    out := []string{}
    for _, w := range ordered {
        if len(w) >= len(prefix) && w[0:len(prefix)] == prefix {
            out = append(out, w)
            if len(out) == 3 {
                break
            }
        }
    }
    return out
}`,
  },

  "combination-sum-backtrack": {
    javascript: `function comb_sum(candidates, target) {
  const res = [], path = [];
  function dfs(start, total) {
    if (total === target) { res.push([...path]); return; }
    if (total > target) return;
    for (let i = start; i < candidates.length; i++) {
      path.push(candidates[i]);
      dfs(i, total + candidates[i]);
      path.pop();
    }
  }
  dfs(0, 0);
  return res;
}`,
    typescript: `function comb_sum(candidates: number[], target: number): number[][] {
  const res: number[][] = [], path: number[] = [];
  function dfs(start: number, total: number): void {
    if (total === target) { res.push([...path]); return; }
    if (total > target) return;
    for (let i = start; i < candidates.length; i++) {
      path.push(candidates[i]);
      dfs(i, total + candidates[i]);
      path.pop();
    }
  }
  dfs(0, 0);
  return res;
}`,
    cpp: `class Solution {
public:
    void dfsComb(vector<int>& cand, int target, int start, int total, vector<int>& path, vector<vector<int>>& res) {
        if (total == target) { res.push_back(path.slice()); return; }
        if (total > target) return;
        for (int i = start; i < cand.size(); i++) {
            path.push_back(cand[i]);
            dfsComb(cand, target, i, total + cand[i], path, res);
            path.pop_back();
        }
    }
    vector<vector<int>> comb_sum(vector<int>& candidates, int target) {
        vector<vector<int>> res;
        vector<int> path;
        dfsComb(candidates, target, 0, 0, path, res);
        return res;
    }
};`,
    java: `class Solution {
    public void dfsComb(int[] cand, int target, int start, int total, List<Integer> path, List<List<Integer>> res) {
        if (total == target) { res.add(new ArrayList<>(path)); return; }
        if (total > target) return;
        for (int i = start; i < cand.length; i++) {
            path.add(cand[i]);
            dfsComb(cand, target, i, total + cand[i], path, res);
            path.pop();
        }
    }
    public List<List<Integer>> comb_sum(int[] candidates, int target) {
        List<List<Integer>> res = new ArrayList<>();
        List<Integer> path = new ArrayList<>();
        dfsComb(candidates, target, 0, 0, path, res);
        return res;
    }
}`,
    go: `func dfsComb(cand []int, target, start, total int, path []int, res [][]int) [][]int {
    if total == target {
        return append(res, append([]int{}, path...))
    }
    if total > target {
        return res
    }
    for i := start; i < len(cand); i++ {
        res = dfsComb(cand, target, i, total+cand[i], append(path, cand[i]), res)
    }
    return res
}
func comb_sum(candidates []int, target int) [][]int {
    return dfsComb(candidates, target, 0, 0, []int{}, [][]int{})
}`,
  },

  "course-schedule-cycle": {
    javascript: `function can_finish_courses(num_courses, prerequisites) {
  const adj = Array.from({ length: num_courses }, () => []);
  const indeg = new Array(num_courses).fill(0);
  for (const [c, pre] of prerequisites) {
    adj[pre].push(c);
    indeg[c]++;
  }
  let q = [];
  for (let i = 0; i < num_courses; i++) if (indeg[i] === 0) q.push(i);
  let taken = 0;
  while (q.length) {
    const nxt = [];
    for (const u of q) {
      taken++;
      for (const v of adj[u]) {
        indeg[v]--;
        if (indeg[v] === 0) nxt.push(v);
      }
    }
    q = nxt;
  }
  return taken === num_courses;
}`,
    typescript: `function can_finish_courses(num_courses: number, prerequisites: number[][]): boolean {
  const adj: number[][] = Array.from({ length: num_courses }, () => []);
  const indeg: number[] = new Array(num_courses).fill(0);
  for (const [c, pre] of prerequisites) {
    adj[pre].push(c);
    indeg[c]++;
  }
  let q: number[] = [];
  for (let i = 0; i < num_courses; i++) if (indeg[i] === 0) q.push(i);
  let taken: number = 0;
  while (q.length) {
    const nxt: number[] = [];
    for (const u of q) {
      taken++;
      for (const v of adj[u]) {
        indeg[v]--;
        if (indeg[v] === 0) nxt.push(v);
      }
    }
    q = nxt;
  }
  return taken === num_courses;
}`,
    cpp: `class Solution {
public:
    bool can_finish_courses(int num_courses, vector<vector<int>>& prerequisites) {
        vector<vector<int>> adj;
        for (int i = 0; i < num_courses; i++) adj.push_back({});
        vector<int> indeg(num_courses, 0);
        for (const auto& pair : prerequisites) {
            adj[pair[1]].push_back(pair[0]);
            indeg[pair[0]]++;
        }
        vector<int> q;
        for (int i = 0; i < num_courses; i++) if (indeg[i] == 0) q.push_back(i);
        int taken = 0;
        while (!q.empty()) {
            vector<int> nxt;
            for (int u : q) {
                taken++;
                for (int v : adj[u]) {
                    indeg[v]--;
                    if (indeg[v] == 0) nxt.push_back(v);
                }
            }
            q = nxt;
        }
        return taken == num_courses;
    }
};`,
    java: `class Solution {
    public boolean can_finish_courses(int num_courses, int[][] prerequisites) {
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < num_courses; i++) adj.add(new ArrayList<>());
        int[] indeg = new int[num_courses];
        for (int[] p : prerequisites) {
            adj.get(p[1]).add(p[0]);
            indeg[p[0]]++;
        }
        List<Integer> q = new ArrayList<>();
        for (int i = 0; i < num_courses; i++) if (indeg[i] == 0) q.add(i);
        int taken = 0;
        while (!q.isEmpty()) {
            List<Integer> nxt = new ArrayList<>();
            for (int u : q) {
                taken++;
                for (int v : adj.get(u)) {
                    indeg[v]--;
                    if (indeg[v] == 0) nxt.add(v);
                }
            }
            q = nxt;
        }
        return taken == num_courses;
    }
}`,
    go: `func can_finish_courses(num_courses int, prerequisites [][]int) bool {
    adj := [][]int{}
    for i := 0; i < num_courses; i++ {
        adj = append(adj, []int{})
    }
    indeg := make([]int, num_courses)
    for _, pair := range prerequisites {
        c := pair[0]
        pre := pair[1]
        adj[pre] = append(adj[pre], c)
        indeg[c]++
    }
    q := []int{}
    for i := 0; i < num_courses; i++ {
        if indeg[i] == 0 {
            q = append(q, i)
        }
    }
    taken := 0
    for len(q) > 0 {
        nxt := []int{}
        for _, u := range q {
            taken++
            for _, v := range adj[u] {
                indeg[v]--
                if indeg[v] == 0 {
                    nxt = append(nxt, v)
                }
            }
        }
        q = nxt
    }
    return taken == num_courses
}`,
  },
};
