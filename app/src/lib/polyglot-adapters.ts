import type { WorkbenchProblem } from "./schemas";
import type { SupportedLanguage } from "./language-config";

type LangBundle = Partial<Record<Exclude<SupportedLanguage, "python">, string>>;

/**
 * Idiomatic multi-language starter templates across all curated problems,
 * tailored to run seamlessly in both our AST stepper sandbox and cloud compilers.
 */
const CURATED_STARTERS: Record<string, LangBundle> = {
  "two-sum-index-lookup": {
    javascript: `function two_sum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const val = nums[i];
    const need = target - val;
    if (seen.has(need)) {
      return [seen.get(need), i];
    }
    seen.set(val, i);
  }
  return [];
}
`,
    typescript: `function two_sum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const val = nums[i];
    const need = target - val;
    if (seen.has(need)) {
      return [seen.get(need)!, i];
    }
    seen.set(val, i);
  }
  return [];
}
`,
    cpp: `vector<int> two_sum(vector<int>& nums, int target) {
  unordered_map<int, int> seen;
  for (int i = 0; i < nums.size(); i++) {
    int val = nums[i];
    int need = target - val;
    if (seen.count(need)) {
      return {seen[need], i};
    }
    seen[val] = i;
  }
  return {};
}
`,
    java: `class Solution {
    public int[] two_sum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int val = nums[i];
            int need = target - val;
            if (seen.containsKey(need)) {
                return new int[] { seen.get(need), i };
            }
            seen.put(val, i);
        }
        return new int[] {};
    }
}
`,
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
}
`,
  },

  "valid-anagram-counts": {
    javascript: `function is_anagram(s, t) {
  if (s.length !== t.length) return false;
  const counts = {};
  for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
  for (const ch of t) {
    if (!counts[ch]) return false;
    counts[ch] -= 1;
  }
  return true;
}
`,
    typescript: `function is_anagram(s: string, t: string): boolean {
  if (s.length !== t.length) return false;
  const counts: Record<string, number> = {};
  for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
  for (const ch of t) {
    if (!counts[ch]) return false;
    counts[ch] -= 1;
  }
  return true;
}
`,
    cpp: `bool is_anagram(string s, string t) {
  if (s.size() != t.size()) return false;
  unordered_map<char, int> counts;
  for (auto ch : s) counts[ch] = counts[ch] + 1;
  for (auto ch : t) {
    if (!counts[ch]) return false;
    counts[ch] -= 1;
  }
  return true;
}
`,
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
            if (counts.getOrDefault(ch, 0) == 0) return false;
            counts.put(ch, counts.get(ch) - 1);
        }
        return true;
    }
}
`,
    go: `func is_anagram(s string, t string) bool {
    if len(s) != len(t) { return false }
    counts := make(map[string]int)
    for i := 0; i < len(s); i++ {
        ch := s[i:i+1]
        counts[ch] = counts[ch] + 1
    }
    for i := 0; i < len(t); i++ {
        ch := t[i:i+1]
        if counts[ch] == 0 { return false }
        counts[ch] = counts[ch] - 1
    }
    return true
}
`,
  },

  "longest-unique-window": {
    javascript: `function longest_unique(s) {
  const seen = new Map();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (seen.has(ch) && seen.get(ch) >= left) {
      left = seen.get(ch) + 1;
    }
    seen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}
`,
    typescript: `function longest_unique(s: string): number {
  const seen = new Map<string, number>();
  let left = 0;
  let best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (seen.has(ch) && seen.get(ch)! >= left) {
      left = seen.get(ch)! + 1;
    }
    seen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}
`,
    cpp: `int longest_unique(string s) {
  unordered_map<char, int> seen;
  int left = 0;
  int best = 0;
  for (int right = 0; right < s.size(); right++) {
    auto ch = s[right];
    if (seen.count(ch) && seen[ch] >= left) {
      left = seen[ch] + 1;
    }
    seen[ch] = right;
    best = max(best, right - left + 1);
  }
  return best;
}
`,
    java: `class Solution {
    public int longest_unique(String s) {
        Map<String, Integer> seen = new HashMap<>();
        int left = 0;
        int best = 0;
        for (int right = 0; right < s.length(); right++) {
            String ch = s.substring(right, right + 1);
            if (seen.containsKey(ch) && seen.get(ch) >= left) {
                left = seen.get(ch) + 1;
            }
            seen.put(ch, right);
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
`,
    go: `func longest_unique(s string) int {
    seen := make(map[string]int)
    left := 0
    best := 0
    for right := 0; right < len(s); right++ {
        ch := s[right:right+1]
        if prev, ok := seen[ch]; ok && prev >= left {
            left = prev + 1
        }
        seen[ch] = right
        if right - left + 1 > best { best = right - left + 1 }
    }
    return best
}
`,
  },

  "input-replay-concept-demo": {
    javascript: `const name = "Explorer";
let count = 3;
let stepSum = 0;
for (let i = 1; i <= count; i++) {
  stepSum += i * 10;
  console.log("Turn", i, "-> sum =", stepSum);
}
console.log("Finished run for", name);
`,
    typescript: `const name: string = "Explorer";
const count: number = 3;
let stepSum: number = 0;
for (let i = 1; i <= count; i++) {
  stepSum += i * 10;
  console.log("Turn", i, "-> sum =", stepSum);
}
console.log("Finished run for", name);
`,
    cpp: `int main() {
  string name = "Explorer";
  int count = 3;
  int stepSum = 0;
  for (int i = 1; i <= count; i++) {
    stepSum += i * 10;
    cout << "Turn " << i << " sum=" << stepSum << endl;
  }
  return 0;
}
`,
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
}
`,
    go: `package main
func main() {
    name := "Explorer"
    count := 3
    stepSum := 0
    for i := 1; i <= count; i++ {
        stepSum += i * 10
        fmt.Println("Turn", i, "sum=", stepSum, name)
    }
}
`,
  },
};

function pythonParamsFromStarter(starterPy: string, entryFn: string): string[] {
  const m = new RegExp(`def\\s+${entryFn}\\s*\\(([^)]*)\\)`).exec(starterPy);
  if (!m?.[1]) return ["nums"];
  return m[1]
    .split(",")
    .map((p) => p.split(":")[0]?.split("=")[0]?.trim() || "")
    .filter(Boolean);
}

/**
 * Generates idiomatic starter code in Python, JS, TS, C++, Java, or Go for any problem.
 */
export function getStarterCodeForLanguage(
  problem: WorkbenchProblem,
  lang: SupportedLanguage
): string {
  if (lang === "python") return problem.starterCode;

  const custom = CURATED_STARTERS[problem.id]?.[lang];
  if (custom) return custom;

  const fn = problem.entryFunction || "solve";
  const params = pythonParamsFromStarter(problem.starterCode, fn);
  const typedJsParams = params.map((p) => `${p}: any`).join(", ");
  const cppParams = params.map((p) => (p.includes("s") && p.length <= 4 ? `string ${p}` : `vector<int>& ${p}`)).join(", ");
  const javaParams = params.map((p) => (p.includes("s") && p.length <= 4 ? `String ${p}` : `int[] ${p}`)).join(", ");
  const goParams = params.map((p) => (p.includes("s") && p.length <= 4 ? `${p} string` : `${p} []int`)).join(", ");

  // Provide clean working algorithmic scaffolds converted from Python starter logic cleanly when not in CURATED_STARTERS
  switch (lang) {
    case "javascript":
      return `// ${problem.title} (${problem.patternTag})\nfunction ${fn}(${params.join(", ")}) {\n  // Translate or implement your O(N) logic below\n  return null;\n}\n`;
    case "typescript":
      return `// ${problem.title} (${problem.patternTag})\nfunction ${fn}(${typedJsParams}): any {\n  // Implement solution with explicit types\n  return null;\n}\n`;
    case "cpp":
      return `// ${problem.title} (${problem.patternTag})\nauto ${fn}(${cppParams}) {\n  // Write C++20 DSA logic (vector, unordered_map, for, if/else)\n  return 0;\n}\n`;
    case "java":
      return `class Solution {\n    public Object ${fn}(${javaParams}) {\n        // Write Java 21 DSA logic (Map, List, arrays, for loops)\n        return null;\n    }\n}\n`;
    case "go":
      return `func ${fn}(${goParams}) interface{} {\n    // Write Go 1.23 DSA logic (slices, maps, range loops)\n    return nil\n}\n`;
  }
}
