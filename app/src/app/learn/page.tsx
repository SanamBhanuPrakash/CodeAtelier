import type { Metadata } from "next";
import { LearnHubClient } from "@/components/LearnHubClient";

export const metadata: Metadata = {
  title: "Foundations Academy (20 PRIMM Units) | CodeAtelier",
  description:
    "Master how programs actually run: variables, references, memory layout, pointers, OOP slots, closures, UTF-8 strings, and CPython internals with live Predict-Run-Fix drills.",
};

export default function LearnPage() {
  return <LearnHubClient />;
}
