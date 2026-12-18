import { createServerFn } from "@tanstack/react-start";
import { viewerCredentials } from "./viewer-auth";

export const signInViewer = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => viewerCredentials.parse(data))
  .handler(async ({ data }) => {
    const { authenticateViewer } = await import("./viewer-auth.server");
    return authenticateViewer(data);
  });
export const getViewerSession = createServerFn({ method: "GET" }).handler(async () => {
  const { readViewer } = await import("./viewer-auth.server");
  return readViewer();
});
export const signOutViewer = createServerFn({ method: "POST" }).handler(async () => {
  const { readViewer } = await import("./viewer-auth.server");
  await readViewer(true);
  return { success: true };
});