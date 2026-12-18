import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Panel, DiffPanel, diffTarget } from "./client/panel";

export default function contribute(client: PluginClientContext) {
  client.addWorkspacePanel({
    id: "repos",
    title: "Repos",
    icon: "GitBranch",
    context: "workspace",
    locations: ["workspace", "explorer"],
    Component: Panel,
  });
  client.addWorkspacePanel({
    id: "review",
    title: "Repo diff",
    icon: "GitBranch",
    locations: ["workspace"],
    params: diffTarget,
    Component: DiffPanel,
  });
  client.addCommandCenterItem({
    id: "show-repos",
    title: "Open Repos",
    icon: "GitBranch",
    context: "workspace",
    onSelect({ workspaceLayout }) {
      workspaceLayout.open({ panelId: "repos" });
    },
  });
  return () => {};
}
