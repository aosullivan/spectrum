import type { Metadata } from "next";

import { Barrowkeep } from "@/components/Barrowkeep";

export const metadata: Metadata = {
  title: "BARROWKEEP",
  description:
    "A ZX Spectrum 128 screen maze: the crown lies in four, in the grounds and the keep.",
};

export default function BarrowkeepPage() {
  // The rebuild button shells out to z88dk, which only exists on a development
  // machine; a deployed copy just boots the committed snapshot.
  return <Barrowkeep canRebuild={process.env.NODE_ENV !== "production"} />;
}
