export type Cell = { number: number; text: string; changed: boolean };
export type Row = { header: string } | { before?: Cell; after?: Cell };

// Git emits adjacent blocks of deletions and additions. Align each pair
// before continuing with unchanged context or the next hunk.
export function splitDiff(lines: string[]): Row[] | null {
  const rows: Row[] = [];
  const removed: Cell[] = [];
  const added: Cell[] = [];
  let before = 0;
  let after = 0;
  let inHunk = false;
  let last: Cell[] = [];

  function flush() {
    const count = Math.max(removed.length, added.length);
    for (let i = 0; i < count; i++) {
      rows.push({ before: removed[i], after: added[i] });
    }
    removed.length = 0;
    added.length = 0;
  }

  for (const line of lines) {
    const range = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (range) {
      flush();
      inHunk = true;
      before = Number(range[1]);
      after = Number(range[2]);
      rows.push({ header: line });
      last = [];
      continue;
    }
    if (!inHunk) continue;
    if (line.startsWith("\\")) {
      for (const cell of last) cell.text += "\n" + line;
      continue;
    }
    if (!line) continue;
    const text = line.slice(1);
    if (line.startsWith("-")) {
      const cell = { number: before++, text, changed: true };
      removed.push(cell);
      last = [cell];
    } else if (line.startsWith("+")) {
      const cell = { number: after++, text, changed: true };
      added.push(cell);
      last = [cell];
    } else if (line.startsWith(" ")) {
      flush();
      const left = { number: before++, text, changed: false };
      const right = { number: after++, text, changed: false };
      rows.push({ before: left, after: right });
      last = [left, right];
    } else {
      return null;
    }
  }
  flush();
  // Untracked text previews consist entirely of added lines.
  if (!inHunk && lines.every((line) => line.startsWith("+"))) {
    return lines.map((line, i) => ({
      after: { number: i + 1, text: line.slice(1), changed: true },
    }));
  }
  return inHunk ? rows : null;
}

// Preserve Git's ordering while numbering the two revisions independently.
export function unifiedLines(lines: string[]) {
  let oldLine = 0;
  let newLine = 0;
  let hunk = lines.every((line) => line.startsWith("+"));
  if (hunk) newLine = 1;
  const numbered = lines.map((text) => {
    const range = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(text);
    if (range) {
      oldLine = Number(range[1]);
      newLine = Number(range[2]);
      hunk = true;
    }
    const kind = hunk && /^[ +\-]/.test(text) ? text[0] : "meta";
    const left = kind === " " || kind === "-" ? String(oldLine++) : "";
    const right = kind === " " || kind === "+" ? String(newLine++) : "";
    return { kind, text, left, right };
  });
  const width = numbered.reduce(
    (w, line) => Math.max(w, line.left.length, line.right.length),
    3,
  );
  return numbered.map(({ kind, text, left, right }) => ({
    kind,
    text,
    gutter:
      kind === "meta"
        ? ""
        : left.padStart(width) + " " + right.padStart(width) + "  ",
  }));
}

export type UnifiedLine = ReturnType<typeof unifiedLines>[number];

export type DiffSection<T> =
  | { kind: "visible"; items: T[] }
  | { kind: "collapsible"; id: string; items: T[] };

// Collapse runs of unchanged lines outside the context window around edits
// so users can expand and re-collapse hidden unchanged sections on demand.
export function groupDiffSections<T>(
  items: T[],
  isChanged: (item: T) => boolean,
  isHeader: (item: T) => boolean,
  contextLines = 3,
  minCollapsible = 2,
): DiffSection<T>[] {
  const hasAnyChange = items.some(isChanged);
  if (!hasAnyChange) {
    return items.length ? [{ kind: "visible", items }] : [];
  }

  // Drop a single full-file @@ header since collapsible sections replace it.
  const headerIndexes: number[] = [];
  for (let i = 0; i < items.length; i++) {
    if (isHeader(items[i])) headerIndexes.push(i);
  }
  const dropSingleHeader =
    headerIndexes.length === 1 && headerIndexes[0] === 0;
  const working = dropSingleHeader ? items.slice(1) : items;

  const keep = new Array<boolean>(working.length).fill(false);
  for (let i = 0; i < working.length; i++) {
    if (isHeader(working[i])) {
      keep[i] = true;
      continue;
    }
    if (!isChanged(working[i])) continue;
    const start = Math.max(0, i - contextLines);
    const end = Math.min(working.length - 1, i + contextLines);
    for (let j = start; j <= end; j++) {
      keep[j] = true;
    }
  }

  // Don't collapse tiny 1-line gaps that would take just as much vertical space.
  let idx = 0;
  while (idx < working.length) {
    if (keep[idx]) {
      idx++;
      continue;
    }
    let end = idx;
    while (end < working.length && !keep[end]) end++;
    if (end - idx < minCollapsible) {
      for (let j = idx; j < end; j++) keep[j] = true;
    }
    idx = end;
  }

  const sections: DiffSection<T>[] = [];
  let collapsibleIndex = 0;
  idx = 0;
  while (idx < working.length) {
    const visible = keep[idx];
    let end = idx;
    while (end < working.length && keep[end] === visible) end++;
    const slice = working.slice(idx, end);
    if (visible) {
      sections.push({ kind: "visible", items: slice });
    } else {
      sections.push({
        kind: "collapsible",
        id: "gap-" + collapsibleIndex++,
        items: slice,
      });
    }
    idx = end;
  }
  return sections;
}
