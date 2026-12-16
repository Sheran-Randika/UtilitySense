import type { Metadata } from "next";
import { WorkspaceShell } from "./WorkspaceShell";

/** Signed-in app pages hold private household data: keep them out of search results. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
