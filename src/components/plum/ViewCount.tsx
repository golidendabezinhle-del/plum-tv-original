import { Eye } from "lucide-react";
import { useAdminVisibility, usePrivateTitleViews } from "@/hooks/use-admin-visibility";

export function ViewCount({ titleId }: { titleId: string }) {
  const isAdmin = useAdminVisibility();
  const views = usePrivateTitleViews(titleId, isAdmin);
  if (!isAdmin) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Eye aria-hidden="true" className="h-3 w-3 shrink-0" />
      {views === null ? "Views unavailable" : `${views.toLocaleString("en-US")} views`}
    </span>
  );
}