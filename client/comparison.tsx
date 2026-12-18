import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Platform, Pressable, Text, View } from "react-native";
import type { Cell, DiffSection, Row } from "./split";

export function Comparison({
  sections,
  expandedIds,
  onToggleSection,
  theme,
}: {
  sections: DiffSection<Row>[];
  expandedIds: string[];
  onToggleSection: (id: string) => void;
  theme: PluginWorkspacePanelProps["theme"];
}) {
  const colors = theme.colors;
  const code = {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12,
    lineHeight: 19,
    color: colors.foreground,
  };
  const label = {
    flex: 1,
    color: colors.foregroundMuted,
    fontSize: 12,
    padding: 6,
  };
  function column(cell: Cell | undefined, side: "before" | "after") {
    const old = side === "before";
    const highlight = old ? "rgba(220,65,65,0.18)" : "rgba(46,170,95,0.20)";
    return (
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: "row",
          backgroundColor: cell?.changed ? highlight : colors.surface0,
          borderRightWidth: old ? 1 : 0,
          borderColor: colors.surface2,
        }}
      >
        {cell && (
          <>
            <Text
              style={{
                ...code,
                color: colors.foregroundMuted,
                minWidth: 42,
                textAlign: "right",
                paddingRight: 6,
              }}
            >
              {cell.number}
              {cell.changed ? (old ? "-" : "+") : " "}
            </Text>
            <Text selectable style={{ ...code, flex: 1, minWidth: 0 }}>
              {cell.text}
            </Text>
          </>
        )}
      </View>
    );
  }
  function renderRow(row: Row, key: string) {
    if ("header" in row) {
      return (
        <Text
          key={key}
          selectable
          style={{ ...code, color: colors.accent, padding: 5 }}
        >
          {row.header}
        </Text>
      );
    }
    return (
      <View key={key} style={{ flexDirection: "row" }}>
        {column(row.before, "before")}
        {column(row.after, "after")}
      </View>
    );
  }
  function toggleBar(id: string, count: number, expanded: boolean) {
    const verb = expanded ? "▾  Hide" : "▸  Show";
    const noun = count === 1 ? "unchanged line" : "unchanged lines";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => onToggleSection(id)}
        style={{
          backgroundColor: expanded ? colors.surface1 : colors.surface2,
          paddingVertical: 5,
          paddingHorizontal: 10,
          borderTopWidth: 1,
          borderBottomWidth: 1,
          borderColor: expanded ? colors.surface2 : colors.surface1,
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
    <View style={{ backgroundColor: colors.surface1 }}>
      <View style={{ flexDirection: "row" }}>
        <Text style={label}>Before</Text>
        <Text style={label}>After</Text>
      </View>
      {sections.map((section, sectionIndex) => {
        if (section.kind === "visible") {
          return section.items.map((row, rowIndex) =>
            renderRow(row, `v-${sectionIndex}-${rowIndex}`),
          );
        }
        const isExpanded = expandedIds.includes(section.id);
        return (
          <View key={section.id}>
            {toggleBar(section.id, section.items.length, isExpanded)}
            {isExpanded &&
              section.items.map((row, rowIndex) =>
                renderRow(row, `${section.id}-${rowIndex}`),
              )}
            {isExpanded &&
              section.items.length > 30 &&
              toggleBar(section.id, section.items.length, true)}
          </View>
        );
      })}
    </View>
  );
}
