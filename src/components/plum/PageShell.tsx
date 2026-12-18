import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "./SiteHeader";

export function PageShell({ children, padTop = true }: { children: ReactNode; padTop?: boolean | undefined }) {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className={padTop ? "pt-20" : undefined}>{children}</main>
      <SiteFooter />
    </div>
  );
}