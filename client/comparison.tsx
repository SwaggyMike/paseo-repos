import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Platform, Text, View } from "react-native";
import type { Cell, Row } from "./split";

export function Comparison({
  rows,
  theme,
}: {
  rows: Row[];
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
  return (
    <View style={{ backgroundColor: colors.surface1 }}>
      <View style={{ flexDirection: "row" }}>
        <Text style={label}>Before</Text>
        <Text style={label}>After</Text>
      </View>
      {rows.map((row, index) =>
        "header" in row ? (
          <Text
            key={index}
            selectable
            style={{ ...code, color: colors.accent, padding: 5 }}
          >
            {row.header}
          </Text>
        ) : (
          <View key={index} style={{ flexDirection: "row" }}>
            {column(row.before, "before")}
            {column(row.after, "after")}
          </View>
        ),
      )}
    </View>
  );
}
