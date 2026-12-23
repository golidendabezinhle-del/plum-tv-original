import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { currentPlumSession } from "@/lib/plum/auth.functions";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ location }) => {
    const session = await currentPlumSession();
    if (!session || session["is_admin"] !== true) {
      const redirectTo = location.pathname + location.searchStr + location.hash;
      throw redirect({ to: "/auth", search: { redirect: redirectTo } });
    }
  },
  component: () => <Outlet />,
});
