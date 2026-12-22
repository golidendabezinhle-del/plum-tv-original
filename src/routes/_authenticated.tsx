import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { currentPlumSession } from "@/lib/plum/auth.functions";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async () => {
    const session = await currentPlumSession();
    if (!session || session["is_admin"] !== true) throw redirect({ to: "/auth", search: { redirect: undefined } });
  },
  component: () => <Outlet />,
});
