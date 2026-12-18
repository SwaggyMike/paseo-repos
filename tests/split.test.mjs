import { test } from "node:test";
import assert from "node:assert/strict";
import { splitDiff } from "../client/split.ts";

test("aligns unequal edits, unchanged lines and separate hunks", () => {
  const rows = splitDiff([
    "--- a/file",
    "+++ b/file",
    "@@ -3,4 +7,3 @@",
    " same",
    "-removed",
    "-extra",
    "+replacement",
    " end",
    "@@ -20 +27 @@",
    "---old",
    "+++new",
    "",
  ]);
  assert.deepEqual(
    rows
      .filter((r) => !r.header)
      .map((r) => [r.before?.number, r.after?.number]),
    [
      [3, 7],
      [4, 8],
      [5, undefined],
      [6, 9],
      [20, 27],
    ],
  );
  assert.equal(rows[1].before.changed, false);
  assert.equal(rows[2].after.text, "replacement");
  assert.equal(rows.at(-1).after.text, "++new");
});
test("added and removed lines, including missing final newline", () => {
  const rows = splitDiff([
    "@@ -1 +1 @@",
    "-old",
    "\\ No newline at end of file",
    "+new",
  ]);
  assert.match(rows[1].before.text, /No newline/);
  assert.equal(rows[1].after.text, "new");
  assert.equal(splitDiff(["@@ -0,0 +1 @@", "+new"])[1].before, undefined);
  assert.equal(splitDiff(["@@ -1 +0,0 @@", "-gone"])[1].after, undefined);
  assert.equal(splitDiff(["+new", "+"])[1].after.number, 2);
});
test("keeps metadata and binary notices readable in unified view", () => {
  assert.equal(splitDiff(["Binary files differ"]), null);
  assert.equal(splitDiff(["old mode 100644", "new mode 100755"]), null);
});

import { unifiedLines } from "../client/split.ts";
test("unified numbering separates headers, deletions and insertions", () => {
  const rows = unifiedLines([
    "--- a/x",
    "+++ b/x",
    "@@ -4,2 +9,2 @@",
    "-a",
    "+b",
    " c",
  ]);
  assert.equal(rows[1].kind, "meta");
  assert.deepEqual(
    rows.slice(3).map((r) => r.gutter.trim()),
    ["4", "9", "5  10"],
  );
});

import { groupChanges } from "../client/groups.ts";
test("large folders collapse together without swallowing neighboring files", () => {
  const files = Array.from({ length: 25 }, (_, i) => ({
    path: "fixtures/" + i + ".csv",
    status: "A ",
  }));
  const other = { path: "scripts/check-shipping.sh", status: " M" };
  const groups = groupChanges([...files, other]);
  assert.deepEqual(
    groups.map((g) => g.folder),
    ["fixtures/", ""],
  );
  assert.deepEqual(
    groups.flatMap((g) => g.items),
    [...files, other],
  );
});
test("Bash patch with long lines keeps numbering across 250-row page breaks", () => {
  const lines = ["@@ -1 +1,2001 @@", " #!/usr/bin/env bash"];
  for (let i = 0; i < 2000; i++) lines.push("+echo " + i);
  assert.equal(splitDiff(lines).at(-1).after.number, 2001);
  assert.equal(unifiedLines(lines)[250].gutter.trim(), "250");
});

import { groupDiffSections } from "../client/split.ts";
test("groups unchanged runs outside 3-line context into collapsible sections", () => {
  const lines = ["@@ -1,25 +1,25 @@"];
  for (let i = 1; i <= 25; i++) {
    if (i === 10) {
      lines.push("-old 10", "+new 10");
    } else if (i === 20) {
      lines.push("-old 20", "+new 20");
    } else {
      lines.push(" line " + i);
    }
  }
  const rows = splitDiff(lines);
  const sections = groupDiffSections(
    rows,
    (row) => !("header" in row) && Boolean(row.before?.changed || row.after?.changed),
    (row) => "header" in row,
  );
  assert.deepEqual(
    sections.map((s) => [s.kind, s.items.length]),
    [
      ["collapsible", 6], // lines 1..6 (lines 7..9 are 3-line context before line 10)
      ["visible", 7], // lines 7..13
      ["collapsible", 3], // lines 14..16 (lines 17..19 are 3-line context before line 20)
      ["visible", 7], // lines 17..23
      ["collapsible", 2], // lines 24..25
    ],
  );
});
