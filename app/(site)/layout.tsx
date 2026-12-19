import type { ReactNode } from "react";
import { LabShell } from "./_components/lab-shell";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <LabShell>{children}</LabShell>;
}
