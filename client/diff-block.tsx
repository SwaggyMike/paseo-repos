import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Comparison } from "./comparison";
import {
  groupDiffSections,
  splitDiff,
  unifiedLines,
  type DiffSection,
  type Row,
  type UnifiedLine,
} from "./split";

const SOFT_ROW_LIMIT = 5000;

type Props = {
  title: string;
  value: string;
  theme: PluginWorkspacePanelProps["theme"];
  split: boolean;
};

function limitSections<T>(
  sections: DiffSection<T>[],
  expandedIds: string[],
  maxRows: number,
) {
  const out: DiffSection<T>[] = [];
  let remaining = maxRows;
  let totalVisible = 0;

  for (const section of sections) {
    const isExpanded =
      section.kind === "visible" || expandedIds.includes(section.id);
    if (!isExpanded) {
      out.push(section);
      continue;
    }
    totalVisible += section.items.length;
    if (remaining <= 0) continue;
    if (section.items.length <= remaining) {
      out.push(section);
      remaining -= section.items.length;
    } else {
      out.push({
        ...section,
        items: section.items.slice(0, remaining),
      });
      remaining = 0;
    }
  }
  return { sections: out, totalVisible, hiddenByLimit: Math.max(0, totalVisible - maxRows) };
}

export function DiffBlock({ title, value, theme, split }: Props) {
  const colors = theme.colors;
  const muted = { color: colors.foregroundMuted, fontSize: 13 };
  const [showAll, setShowAll] = useState(false);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  const diff = useMemo(() => {
    const raw = value.split("\n");
    const hunk = raw.findIndex((line) => line.startsWith("@@ "));
    const lines = hunk < 0 ? raw : raw.slice(hunk);
    if (lines.at(-1) === "") lines.pop();
    const rows = split ? splitDiff(lines) : null;
    if (rows) {
      const rowSections = groupDiffSections<Row>(
        rows,
        (row) => !("header" in row) && Boolean(row.before?.changed || row.after?.changed),
        (row) => "header" in row,
      );
      return { rowSections, lineSections: null };
    }
    const parsedLines = unifiedLines(lines);
    const lineSections = groupDiffSections<UnifiedLine>(
      parsedLines,
      (line) => line.kind === "+" || line.kind === "-",
      (line) => line.kind === "meta" && line.text.startsWith("@@ "),
    );
    return { rowSections: null, lineSections };
  }, [value, split]);

  if (!value) return null;

  const allSections = diff.rowSections ?? diff.lineSections ?? [];
  const collapsibleIds = allSections
    .filter((s): s is Extract<typeof s, { kind: "collapsible" }> => s.kind === "collapsible")
    .map((s) => s.id);
  const allExpanded =
    collapsibleIds.length > 0 &&
    collapsibleIds.every((id) => expandedIds.includes(id));

  function toggleSection(id: string) {
    setExpandedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function toggleAllSections() {
    setExpandedIds(allExpanded ? [] : collapsibleIds);
  }

  const maxRows = showAll ? Number.POSITIVE_INFINITY : SOFT_ROW_LIMIT;
  const limitedRows = diff.rowSections
    ? limitSections(diff.rowSections, expandedIds, maxRows)
    : null;
  const limitedLines = diff.lineSections
    ? limitSections(diff.lineSections, expandedIds, maxRows)
    : null;
  const hiddenByLimit =
    limitedRows?.hiddenByLimit ?? limitedLines?.hiddenByLimit ?? 0;
  const totalVisible =
    limitedRows?.totalVisible ?? limitedLines?.totalVisible ?? 0;

  function renderUnifiedBlock(lines: UnifiedLine[], key: string) {
    return (
      <ScrollView horizontal key={key}>
        <Text
          selectable
          style={{
            fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
            fontSize: 12,
            lineHeight: 19,
            color: colors.foreground,
          }}
        >
          {lines.map(({ kind, text, gutter }, i) => (
            <Text
              key={i}
              style={{
                backgroundColor:
                  kind === "+"
                    ? "rgba(46,170,95,0.20)"
                    : kind === "-"
                      ? "rgba(220,65,65,0.18)"
                      : undefined,
                color: text.startsWith("@@")
                  ? colors.accent
                  : colors.foreground,
              }}
            >
              <Text style={{ color: colors.foregroundMuted }}>{gutter}</Text>
              {text + "\n"}
            </Text>
          ))}
        </Text>
      </ScrollView>
    );
  }

  function unifiedToggleBar(id: string, count: number, expanded: boolean) {
    const verb = expanded ? "▾  Hide" : "▸  Show";
    const noun = count === 1 ? "unchanged line" : "unchanged lines";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => toggleSection(id)}
        style={{
          backgroundColor: expanded ? colors.surface1 : colors.surface2,
          paddingVertical: 5,
          paddingHorizontal: 10,
          borderRadius: 4,
          borderLeftWidth: 3,
          borderLeftColor: expanded ? colors.surface2 : colors.accent,
        }}
      >
        <Text
          style={{
            fontSize: 12,
            color: expanded ? colors.foregroundMuted : colors.foreground,
          }}
        >
          {verb} {count} {noun}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 6, minWidth: 0 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        <Text style={muted}>{title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {hiddenByLimit > 0 && (
            <Text style={muted}>
              Showing first {SOFT_ROW_LIMIT} of {totalVisible} lines
            </Text>
          )}
          {collapsibleIds.length > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={toggleAllSections}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 5,
                backgroundColor: colors.surface2,
              }}
            >
              <Text style={{ fontSize: 12, color: colors.foreground }}>
                {allExpanded ? "Collapse unchanged" : "Expand all"}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
      {limitedRows ? (
        <Comparison
          theme={theme}
          sections={limitedRows.sections}
          expandedIds={expandedIds}
          onToggleSection={toggleSection}
        />
      ) : (
        <View style={{ gap: 4 }}>
          {limitedLines?.sections.map((section, idx) => {
            if (section.kind === "visible") {
              return renderUnifiedBlock(section.items, `uv-${idx}`);
            }
            const isExpanded = expandedIds.includes(section.id);
            return (
              <View key={section.id} style={{ gap: 4 }}>
                {unifiedToggleBar(section.id, section.items.length, isExpanded)}
                {isExpanded &&
                  renderUnifiedBlock(section.items, `ue-${section.id}`)}
                {isExpanded &&
                  section.items.length > 30 &&
                  unifiedToggleBar(section.id, section.items.length, true)}
              </View>
            );
          })}
        </View>
      )}
      {hiddenByLimit > 0 && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 4,
            gap: 8,
          }}
        >
          <Text style={muted}>
            {hiddenByLimit} more lines hidden for responsiveness
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowAll(true)}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 5,
              borderRadius: 5,
              backgroundColor: colors.surface2,
            }}
          >
            <Text style={{ fontSize: 12, color: colors.foreground }}>
              Show all {totalVisible} lines
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
