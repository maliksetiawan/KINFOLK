"use client";

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";

/** Menghormati preferensi "reduce motion" pengguna untuk seluruh animasi. */
export default function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
