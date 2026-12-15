import type { Metadata } from "next";
import { StudioRouteClient } from "@/components/StudioRouteClient";

export const metadata: Metadata = {
  title: "Graphics & Shader Animation Studio",
  description:
    "Interactive WebGL2, GLSL fragment shaders, Verlet cloth physics, boids, and procedural L-system graphics laboratory.",
};

export default function StudioPage() {
  return <StudioRouteClient />;
}
