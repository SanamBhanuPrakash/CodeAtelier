import type { Metadata } from "next";
import { WorkbenchClient } from "@/components/WorkbenchClient";
import { getStage1LocalToken } from "@/lib/local-auth-token";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "BYOP Custom Python Debugger",
  description:
    "Paste any custom Python algorithm or coding prompt, decode concrete analogies, and trace execution in the isolated Pyodide sandbox.",
};

export default function ByopSolvePage() {
  const localToken = getStage1LocalToken();
  return <WorkbenchClient localToken={localToken} initialOpenByop />;
}
