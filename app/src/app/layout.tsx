import type { Metadata } from "next";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/500.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "CodeAtelier — Trace-First Algorithm & 3D Execution Studio",
    template: "%s | CodeAtelier",
  },
  description:
    "Trace-first deterministic multi-language coding workbench with 44 Basic-to-Hard DSA problems across 14 canonical tracks, Error-Locked wrong-vs-right autopsy, Probe-and-Catch validation, and 10 programmatic 2D/3D/Particle/CAD execution engines.",
  openGraph: {
    title: "CodeAtelier — Trace-First Algorithm & 3D Execution Studio",
    description:
      "Inspect exact memory, pointer calipers, particle fields, Paper-CAD blueprints, packet topologies, and 3D conductor spatial rigs across Python, JavaScript, TypeScript, C++, Java, and Go.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-[var(--ember-soft)] selection:text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
