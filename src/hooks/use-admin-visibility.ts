import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { parseAudienceReport } from "@/lib/plum/audience-report";

export const ADMIN_VISIBILITY_QUERY_KEY = ["admin-visibility"] as const;

/** Share the private dashboard request; never use sanitized public catalogue totals. */
export function usePrivateTitleViews(titleId: string, isAdmin: boolean) {
  const { data } = useQuery({
    queryKey: ["admin", "audience-counts"],
    enabled: isAdmin,
    queryFn: async () => {
      const result = await supabase.rpc("get_admin_analytics");
      if (result.error) throw result.error;
      return parseAudienceReport(result.data);
    },
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: 1,
  });
  return isAdmin ? data?.topMovies.find((title) => title.id === titleId)?.views ?? null : null;
}

/** True only after the backend confirms the current user is an administrator. */
export function useAdminVisibility() {
  const { data, refetch } = useQuery({
    queryKey: ADMIN_VISIBILITY_QUERY_KEY,
    queryFn: async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) return false;
      const { data: isAdmin, error } = await supabase.rpc("has_role", {
        _user_id: auth.user.id,
        _role: "admin",
      });
      return !error && isAdmin === true;
    },
    staleTime: 5 * 60_000,
  });
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      window.setTimeout(() => { void refetch(); }, 0);
    });
    return () => subscription.unsubscribe();
  }, [refetch]);
  return data === true;
}