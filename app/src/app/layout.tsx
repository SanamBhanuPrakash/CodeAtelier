import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/500.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "CodeAtelier — Precision DSA & 3D Execution Studio",
    template: "%s | CodeAtelier",
  },
  description:
    "Trace algorithms step-by-step inside isolated browser WebAssembly with Isometric Flow CAD, 2D pointer/memory lenses, demand-rendered 3D spatial rigs, Error AST Autopsy, and 6-language parity.",
  openGraph: {
    title: "CodeAtelier — Precision DSA & 3D Execution Studio",
    description:
      "Inspect exact memory, pointer calipers, particle fields, isometric flow schematics, and 3D spatial structures across Python, JavaScript, TypeScript, C++, Java, and Go.",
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
      <body className="min-h-screen antialiased bg-[var(--bg-canvas)] text-[var(--ink-primary)] selection:bg-[var(--ember-soft)] selection:text-[var(--ink-primary)]">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
