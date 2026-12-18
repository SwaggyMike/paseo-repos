import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Comparison } from "./comparison";
import { splitDiff, unifiedLines } from "./split";

const SOFT_ROW_LIMIT = 5000;

type Props = {
  title: string;
  value: string;
  theme: PluginWorkspacePanelProps["theme"];
  split: boolean;
};

export function DiffBlock({ title, value, theme, split }: Props) {
  const colors = theme.colors;
  const muted = { color: colors.foregroundMuted, fontSize: 13 };
  const [showAll, setShowAll] = useState(false);

  const diff = useMemo(() => {
    const raw = value.split("\n");
    const hunk = raw.findIndex((line) => line.startsWith("@@ "));
    const lines = hunk < 0 ? raw : raw.slice(hunk);
    if (lines.at(-1) === "") lines.pop();
    const rows = split ? splitDiff(lines) : null;
    if (rows) return { rows, lines: null, count: rows.length };
    return { rows: null, lines: unifiedLines(lines), count: lines.length };
  }, [value, split]);

  if (!value) return null;

  const limited = !showAll && diff.count > SOFT_ROW_LIMIT;
  const shownCount = limited ? SOFT_ROW_LIMIT : diff.count;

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
        {limited && (
          <Text style={muted}>
            Showing first {shownCount} of {diff.count} lines
          </Text>
        )}
      </View>
      {diff.rows ? (
        <Comparison theme={theme} rows={diff.rows.slice(0, shownCount)} />
      ) : (
        <ScrollView horizontal>
          <Text
            selectable
            style={{
              fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
              fontSize: 12,
              lineHeight: 19,
              color: colors.foreground,
            }}
          >
            {diff.lines.slice(0, shownCount).map(({ kind, text, gutter }, i) => (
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
      )}
      {limited && (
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
            {diff.count - shownCount} more lines hidden for responsiveness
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
              Show all {diff.count} lines
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
