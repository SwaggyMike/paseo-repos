import {
  useRpc,
  useTabState,
  useWorkspace,
  useWorkspaceLayout,
  type PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  Text,
  View,
  Pressable,
  ScrollView,
  TextInput,
  Platform,
} from "react-native";
import {
  scan,
  save,
  preview,
  preferences,
  type Preferences,
  type Repo,
} from "../shared/repos";
import { z } from "zod";
import { groupChanges } from "./groups";
import { DiffBlock } from "./diff-block";
import { editorUrl } from "./editor";
import { openExternal } from "./web";

const viewSchema = z.object({ split: z.boolean() });

export const diffTarget = z.object({
  name: z.string().min(1),
  path: z.string().min(1),
});
type Target = z.infer<typeof diffTarget>;
type Props = PluginWorkspacePanelProps & { target?: Target };

export function DiffPanel(props: PluginWorkspacePanelProps<Target>) {
  return <Panel {...props} target={props.params} />;
}

export function Panel(props: Props) {
  const cacheKey = useWorkspace(props.workspaceId, (w) => w.ref.key);
  if (!cacheKey)
    return (
      <Text style={{ color: props.theme.colors.foreground }}>
        Workspace unavailable
      </Text>
    );
  return <Repos key={cacheKey} cacheKey={cacheKey} {...props} />;
}
function Repos({
  workspaceId,
  theme,
  layout,
  tab,
  cacheKey,
  target,
}: Props & { cacheKey: string }) {
  const workspaceLayout = useWorkspaceLayout(workspaceId);
  const [view, setView] = useTabState(tab, viewSchema, { split: false });
  const colors = theme.colors;
  const normal = { color: colors.foreground, fontSize: 14 };
  const muted = { color: colors.foregroundMuted, fontSize: 13 };
  const row = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    flexWrap: "wrap" as const,
    gap: 8,
  };
  const [draft, setDraft] = useState<Preferences | null>(null);
  const inSidebar = useWorkspaceLayout(workspaceId, (state) =>
    state.panes.some((p) => p.kind === "explorer" && p.tabIds.includes(tab.id)),
  );
  const active = target;
  const [width, setWidth] = useState(0);
  const narrow = width > 0 && width < 470;
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const [folderActions, setFolderActions] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const scanRepos = useRpc(scan);
  const saveRepos = useRpc(save);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  function toggle(items: string[], key: string) {
    return items.includes(key)
      ? items.filter((item) => item !== key)
      : [...items, key];
  }
  const query = useQuery({
    queryKey: ["paseo-repos", cacheKey],
    queryFn: () => scanRepos({ workspaceId }),
    retry: false,
    refetchInterval: draft || active ? false : 10000,
    refetchOnWindowFocus: true,
  });
  const update = useMutation({
    mutationFn: saveRepos,
    onSuccess: async () => {
      await query.refetch();
      setDraft(null);
    },
  });
  function button(label: string, action: () => void, selected = false) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={action}
        style={{
          paddingHorizontal: 9,
          paddingVertical: 7,
          borderRadius: 6,
          backgroundColor: selected ? colors.accent : colors.surface2,
        }}
      >
        <Text
          style={{
            ...normal,
            color: selected ? colors.accentForeground : colors.foreground,
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  const data = query.data;
  if (!data)
    return (
      <View style={{ padding: 14 }}>
        <Text style={normal}>
          {query.isError
            ? "Could not read workspace."
            : "Looking for repositories..."}
        </Text>
        {query.isError && button("Retry", () => void query.refetch())}
      </View>
    );
  const selection = data.selection ?? { names: [], ssh: "" };
  const editing = draft ?? selection;
  async function open(name: string, path?: string) {
    try {
      setLinkError(false);
      await openExternal(editorUrl(data!.root, name, selection.ssh, path));
    } catch {
      setLinkError(true);
    }
  }
  function edit(file: { name: string; path: string }) {
    const path = file.name === "." ? file.path : file.name + "/" + file.path;
    workspaceLayout.open(
      { panelId: "paseo/file", params: { path } },
      { placement: { type: "beside" } },
    );
  }
  function totals(files: Repo["files"]) {
    let added = 0,
      removed = 0,
      counted = 0;
    for (const file of files) {
      if (!file.stats) continue;
      added += file.stats.added;
      removed += file.stats.removed;
      counted++;
    }
    if (!counted) return null;
    return (
      <Text numberOfLines={1} style={{ ...muted, flexShrink: 0 }}>
        <Text
          style={{
            backgroundColor: "rgba(46,170,95,0.24)",
            color: colors.foreground,
          }}
        >
          {" "}
          +{added}{" "}
        </Text>
        {"  "}
        <Text
          style={{
            backgroundColor: "rgba(220,65,65,0.23)",
            color: colors.foreground,
          }}
        >
          {" "}
          -{removed}{" "}
        </Text>
        {counted < files.length ? " partial" : ""}
      </Text>
    );
  }
  function renderPreview(file: Target) {
    const change = data?.repos
      .find((r) => r.name === file.name)
      ?.files.find((f) => f.path === file.path);
    const canEdit = change && !change.status.includes("D");
    return (
      <FilePreview
        key={JSON.stringify(file)}
        active={file}
        workspaceId={workspaceId}
        cacheKey={cacheKey}
        theme={theme}
        split={view.split}
        onSplit={(split) => setView({ split })}
        onEdit={canEdit ? () => edit(file) : undefined}
        onCode={canEdit ? () => void open(file.name, file.path) : undefined}
      />
    );
  }
  const count = data.repos.reduce((sum, r) => sum + r.files.length, 0);
  return (
    <ScrollView
      key={active ? JSON.stringify(active) : "repos"}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flex: 1, backgroundColor: colors.surface0 }}
      contentContainerStyle={{
        padding: narrow || layout.compact ? 8 : 14,
        gap: 10,
      }}
    >
      {query.isError && (
        <Text style={muted}>Refresh failed. Showing previous results.</Text>
      )}
      {linkError && (
        <Text style={muted}>
          Could not launch VS Code. Check the client URL handler.
        </Text>
      )}
      {active ? (
        <>
          <Text selectable style={normal}>
            {active.name + " / " + active.path}
          </Text>
          {renderPreview(active)}
        </>
      ) : draft || !data.selection ? (
        <>
          <Text style={{ ...normal, fontWeight: "600" }}>
            Select trusted repositories
          </Text>
          <Text style={muted}>
            Only selected repos run Git. Selection is shared by this workspace.
          </Text>
          {!data.available.length && (
            <Text style={normal}>
              No repositories here or one directory below.
            </Text>
          )}
          {data.available.map((name) => {
            const checked = editing.names.includes(name);
            return (
              <View key={name}>
                {button(
                  (checked ? "✓  " : "") + name,
                  () =>
                    setDraft({
                      ...editing,
                      names: checked
                        ? editing.names.filter((n) => n !== name)
                        : [...editing.names, name],
                    }),
                  checked,
                )}
              </View>
            );
          })}
          <Text style={muted}>
            VS Code Remote - SSH hostname (requires the Remote - SSH extension
            in VS Code; leave blank for local files)
          </Text>
          <View style={row}>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={
                data.hostname
                  ? `e.g. ${data.hostname} (matches "SSH: ..." in VS Code)`
                  : 'Matches "SSH: ..." in VS Code'
              }
              placeholderTextColor={colors.foregroundMuted}
              style={{
                ...normal,
                flex: 1,
                minWidth: 180,
                padding: 10,
                backgroundColor: colors.surface2,
                borderRadius: 6,
              }}
              value={editing.ssh}
              onChangeText={(ssh) => setDraft({ ...editing, ssh })}
            />
            {!editing.ssh &&
              data.hostname &&
              preferences.shape.ssh.safeParse(data.hostname).success &&
              button("Use " + data.hostname, () =>
                setDraft({ ...editing, ssh: data.hostname }),
              )}
          </View>
          <View style={row}>
            {preferences.safeParse(editing).success ? (
              button(
                update.isPending ? "Saving..." : "Save",
                () => {
                  if (!update.isPending)
                    update.mutate({ workspaceId, selection: editing });
                },
                true,
              )
            ) : (
              <Text style={muted}>
                Use a simple SSH alias and up to 64 repos.
              </Text>
            )}
            {data.selection && button("Cancel", () => setDraft(null))}
            {button("Rescan", () => void query.refetch())}
          </View>
          {update.isError && (
            <Text style={muted}>
              Could not save. Rescan and check the workspace.
            </Text>
          )}
        </>
      ) : (
        <>
          <View style={row}>
            <Text style={{ ...normal, fontWeight: "600" }}>
              {data.repos.length} repos · {count}{" "}
              {count === 1 ? "file" : "files"}
            </Text>
            {totals(data.repos.flatMap((repo) => repo.files))}
            {narrow && <View style={{ width: "100%", height: 0 }} />}
            {button("Select", () => setDraft(selection))}
            {button(
              query.isFetching ? "Updating..." : "Refresh",
              () => void query.refetch(),
            )}
          </View>
          {expanded.length > 0 &&
            button("Collapse files", () => setExpanded([]))}
          {selection.names
            .filter((n) => !data.available.includes(n))
            .map((n) => (
              <Text key={n} style={muted}>
                {n} unavailable
              </Text>
            ))}
          {data.repos.map((repo) => {
            const visible = !collapsed.includes(repo.name);
            const label = repo.name === "." ? data.root : repo.name;
            return (
              <View
                key={repo.name}
                style={{
                  backgroundColor: colors.surface1,
                  padding: 10,
                  borderRadius: 8,
                  gap: 6,
                }}
              >
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: visible }}
                    accessibilityLabel={label}
                    style={{ flex: 1, minWidth: 0, paddingVertical: 4 }}
                    onPress={() =>
                      setCollapsed((old) => toggle(old, repo.name))
                    }
                  >
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="middle"
                      style={{ ...normal, fontWeight: "600" }}
                    >
                      {visible ? "▾  " : "▸  "}
                      {label}
                    </Text>
                  </Pressable>
                  {totals(repo.files)}
                  <Pressable
                    accessibilityLabel={"Options for " + label}
                    accessibilityRole="button"
                    accessibilityState={{
                      expanded: folderActions === repo.name,
                    }}
                    onPress={() =>
                      setFolderActions(
                        folderActions === repo.name ? null : repo.name,
                      )
                    }
                    style={{ padding: 5 }}
                  >
                    <Text style={normal}>•••</Text>
                  </Pressable>
                </View>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
                >
                  <Text
                    selectable
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={{ ...muted, flex: 1, minWidth: 0 }}
                  >
                    {repo.branch}
                  </Text>
                  <Text style={muted}>
                    {repo.files.length
                      ? repo.files.length + " changed"
                      : repo.notice
                        ? ""
                        : "Clean"}
                  </Text>
                </View>
                {folderActions === repo.name &&
                  button("Open folder in VS Code", () => {
                    setFolderActions(null);
                    void open(repo.name);
                  })}
                {!!repo.notice && <Text style={muted}>{repo.notice}</Text>}
                {visible &&
                  groupChanges(repo.files).map(
                    ({ folder, items, directory }) => {
                      const key = JSON.stringify([repo.name, directory]);
                      const isOpen = !folder || openGroups.includes(key);
                      return (
                        <View key={key} style={{ gap: 6 }}>
                          {folder && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={folder}
                              accessibilityState={{ expanded: isOpen }}
                              onPress={() =>
                                setOpenGroups((old) => toggle(old, key))
                              }
                              style={{
                                flexDirection: "row",
                                gap: 6,
                                paddingVertical: 5,
                              }}
                            >
                              <Text
                                numberOfLines={1}
                                style={{ ...normal, flex: 1, minWidth: 0 }}
                              >
                                {isOpen ? "▾  " : "▸  "}
                                {folder}
                              </Text>
                              <Text style={muted}>{items.length} files</Text>
                            </Pressable>
                          )}
                          {isOpen &&
                            items.map((file) => {
                              const id = JSON.stringify([repo.name, file.path]);
                              const shown = expanded.includes(id);
                              const isSelected = inSidebar && selectedId === id;
                              return (
                                <View key={id} style={{ gap: 6 }}>
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={file.path}
                                    accessibilityState={
                                      inSidebar
                                        ? { selected: isSelected }
                                        : { expanded: shown }
                                    }
                                    onPress={() => {
                                      if (inSidebar) {
                                        setSelectedId(id);
                                        workspaceLayout.open(
                                          {
                                            panelId: "review",
                                            params: {
                                              name: repo.name,
                                              path: file.path,
                                            },
                                          },
                                          { placement: { type: "focused" } },
                                        );
                                      } else {
                                        setExpanded((old) => toggle(old, id));
                                      }
                                    }}
                                    style={{
                                      flexDirection: "row",
                                      alignItems: "center",
                                      gap: 6,
                                      paddingVertical: 5,
                                      paddingHorizontal: 6,
                                      marginHorizontal: -6,
                                      borderRadius: 6,
                                      backgroundColor: isSelected
                                        ? colors.surface2
                                        : undefined,
                                      borderLeftWidth: isSelected ? 3 : 0,
                                      borderLeftColor: isSelected
                                        ? colors.accent
                                        : undefined,
                                    }}
                                  >
                                    {!inSidebar && (
                                      <Text style={muted}>
                                        {shown ? "▾" : "▸"}
                                      </Text>
                                    )}
                                    <Text
                                      style={{
                                        ...muted,
                                        fontFamily:
                                          Platform.OS === "ios"
                                            ? "Menlo"
                                            : "monospace",
                                      }}
                                    >
                                      {file.status}
                                    </Text>
                                    <Text
                                      numberOfLines={1}
                                      ellipsizeMode="middle"
                                      style={{
                                        ...normal,
                                        flex: 1,
                                        minWidth: 0,
                                      }}
                                    >
                                      {folder
                                        ? file.path.slice(folder.length)
                                        : file.path}
                                    </Text>
                                    {totals([file])}
                                  </Pressable>
                                  {!inSidebar &&
                                    shown &&
                                    renderPreview({
                                      name: repo.name,
                                      path: file.path,
                                    })}
                                </View>
                              );
                            })}
                        </View>
                      );
                    },
                  )}
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

function FilePreview({
  active,
  workspaceId,
  cacheKey,
  theme,
  split,
  onSplit,
  onEdit,
  onCode,
}: {
  active: { name: string; path: string };
  workspaceId: string;
  cacheKey: string;
  theme: PluginWorkspacePanelProps["theme"];
  split: boolean;
  onSplit: (value: boolean) => void;
  onEdit?: () => void;
  onCode?: () => void;
}) {
  const colors = theme.colors;
  const muted = { color: colors.foregroundMuted, fontSize: 13 };
  const getDiff = useRpc(preview);
  const changes = useQuery({
    queryKey: ["paseo-repos-preview", cacheKey, active],

    queryFn: () => getDiff({ workspaceId, ...active }),
    retry: false,
    gcTime: 0,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });
  const [width, setWidth] = useState(0);
  const [editMenuOpen, setEditMenuOpen] = useState(false);
  const wide = width >= 760;
  const showSplit = wide && split;
  function action(label: string, fn: () => void, selected = false) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={fn}
        style={{
          paddingHorizontal: 8,
          paddingVertical: 6,
          borderRadius: 5,
          backgroundColor: selected ? colors.accent : colors.surface2,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontSize: 13,
            color: selected ? colors.accentForeground : colors.foreground,
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  }
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        gap: 8,
        minWidth: 0,
        backgroundColor: colors.surface0,
        padding: 6,
        borderRadius: 6,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          flexWrap: "wrap",
          zIndex: 20,
        }}
      >
        {wide && action("Unified", () => onSplit(false), !split)}
        {wide && action("Side by side", () => onSplit(true), split)}
        {onEdit && (
          <View style={{ position: "relative", zIndex: 20 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "stretch",
                borderRadius: 5,
                overflow: "hidden",
                backgroundColor: colors.surface2,
              }}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setEditMenuOpen(false);
                  onEdit();
                }}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 6,
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 13, color: colors.foreground }}
                >
                  Edit
                </Text>
              </Pressable>
              {onCode && (
                <>
                  <View
                    style={{
                      width: 1,
                      backgroundColor: colors.surface0,
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="More edit options"
                    accessibilityState={{ expanded: editMenuOpen }}
                    onPress={() => setEditMenuOpen((open) => !open)}
                    style={{
                      paddingHorizontal: 7,
                      paddingVertical: 6,
                      justifyContent: "center",
                      backgroundColor: editMenuOpen
                        ? colors.accent
                        : colors.surface2,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        color: editMenuOpen
                          ? colors.accentForeground
                          : colors.foreground,
                      }}
                    >
                      ▾
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
            {editMenuOpen && onCode && (
              <View
                style={{
                  position: "absolute",
                  top: "100%",
                  left: 0,
                  marginTop: 4,
                  minWidth: 148,
                  padding: 4,
                  borderRadius: 6,
                  backgroundColor: colors.surface1,
                  borderWidth: 1,
                  borderColor: colors.surface2,
                  zIndex: 30,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setEditMenuOpen(false);
                    onCode();
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 4,
                    backgroundColor: colors.surface2,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 13, color: colors.foreground }}
                  >
                    Edit in VS Code
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
        {action("Refresh", () => {
          setEditMenuOpen(false);
          void changes.refetch();
        })}
      </View>
      {changes.isError ? (
        <Text style={muted}>
          Preview unavailable. Check file size or refresh the repo list.
        </Text>
      ) : changes.data ? (
        <>
          <DiffBlock
            title="Staged"
            value={changes.data.staged}
            theme={theme}
            split={showSplit}
          />
          <DiffBlock
            title="Working tree"
            value={changes.data.working}
            theme={theme}
            split={showSplit}
          />
          {!changes.data.staged && !changes.data.working && (
            <Text style={muted}>No diff. Refresh the repo list.</Text>
          )}
        </>
      ) : (
        <Text style={muted}>Loading diff...</Text>
      )}
    </View>
  );
}
