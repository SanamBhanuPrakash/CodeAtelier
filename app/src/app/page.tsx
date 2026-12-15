import type { Metadata } from "next";
import { LandingPage } from "@/components/LandingPage";

export const metadata: Metadata = {
  title: "CodeAtelier — Visual Algorithm Workbench & 3D Execution Studio",
  description:
    "Trace Python line-by-line inside an isolated browser WebAssembly sandbox with 30-degree CAD schematics, Three.js conductors, Error-Lock Autopsy, and 14 FAANG patterns.",
};

export default function HomePage() {
  return <LandingPage />;
}
