import { hostname } from "node:os";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { scan, save, preview, preferences } from "./shared/repos";
import { discover, diff, status } from "./server/git";

export default function contribute(server: PluginServerContext) {
  server.handle(scan, async ({ workspaceId }, { paseo }) => {
    const workspace = await paseo.workspaces.ref(workspaceId).refresh();
    const root = workspace?.workspaceDirectory;
    if (!root) throw new Error("Workspace directory unavailable.");
    const available = await discover(root);
    const stored = preferences.safeParse(workspace.metadata?.paseoRepos);
    const selection = stored.success ? stored.data : null;
    const names = available.filter((name) => selection?.names.includes(name));
    const repos = [];
    for (let i = 0; i < names.length; i += 4) {
      repos.push(
        ...(await Promise.all(
          names.slice(i, i + 4).map((name) => status(root, name)),
        )),
      );
    }
    return { root, hostname: hostname(), available, selection, repos };
  });
  server.handle(save, async ({ workspaceId, selection }, { paseo }) => {
    const ref = paseo.workspaces.ref(workspaceId);
    const workspace = await ref.refresh();
    if (!workspace?.workspaceDirectory)
      throw new Error("Workspace unavailable.");
    const available = await discover(workspace.workspaceDirectory);
    if (selection.names.some((n) => !available.includes(n)))
      throw new Error("Repository list changed.");
    await ref.setMetadata({ paseoRepos: selection });
    return true;
  });
  server.handle(preview, async ({ workspaceId, name, path }, { paseo }) => {
    const workspace = await paseo.workspaces.ref(workspaceId).refresh();
    const selection = preferences.parse(workspace?.metadata?.paseoRepos);
    if (!workspace?.workspaceDirectory || !selection.names.includes(name))
      throw new Error("Select this repository first.");
    try {
      return await diff(workspace.workspaceDirectory, name, path);
    } catch {
      throw new Error("Preview unavailable. Refresh or check the file size.");
    }
  });
  return () => {};
}
