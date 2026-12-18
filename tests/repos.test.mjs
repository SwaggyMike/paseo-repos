import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  symlinkSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { discover, status, diff } from "../server/git.ts";
import { editorUrl } from "../client/editor.ts";
import { preferences } from "../shared/repos.ts";

test("independent branches, combined diffs and guarded previews", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "repos-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const api = join(root, "api");
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.invalid",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd: api },
    );
  mkdirSync(api);
  git("init", "-q", "-b", "feature");
  const file = "a[1].txt";
  writeFileSync(join(api, file), "before\n");
  writeFileSync(join(api, "a1.txt"), "unrelated\n");
  git("add", ".");
  git("commit", "-qm", "base");
  git("worktree", "add", "-q", "-b", "other", join(root, "ui"));
  symlinkSync(api, join(root, "link"), "dir");
  mkdirSync(join(root, "plain"));
  assert.deepEqual(await discover(root), ["api", "ui"]);
  assert.equal((await status(root, "ui")).branch, "other");
  writeFileSync(join(api, file), "staged\n");
  git("add", ".");
  writeFileSync(join(api, file), "working\n");
  writeFileSync(join(api, "a1.txt"), "extra\n");
  writeFileSync(join(api, "new file"), "new");
  symlinkSync("../ui/a1.txt", join(api, "shortcut"));
  const report = await status(root, "api");
  assert.equal(report.branch, "feature");
  assert.equal(report.files.find((f) => f.path === file).status, "MM");
  assert.deepEqual(report.files.find((f) => f.path === file).stats, {
    added: 1,
    removed: 1,
  });
  const d = await diff(root, "api", file);
  assert.match(d.diff, /-before/);
  assert.match(d.diff, /\+working/);
  assert.doesNotMatch(d.diff, /staged/);
  assert.doesNotMatch(d.diff, /extra/);
  assert.equal((await diff(root, "api", "new file")).diff, "+new");
  assert.match((await diff(root, "api", "shortcut")).diff, /skipped/);
  await assert.rejects(diff(root, "api", "../ui/a1.txt"));
  await assert.rejects(diff(root, "link", "new file"));
  assert.deepEqual(await status(root, "api"), report);
});
test("local and remote editor targets", () => {
  assert.equal(
    editorUrl("/work", "ui", "dev", "x #?.ts"),
    "vscode://vscode-remote/ssh-remote+dev/work/ui/x%20%23%3F.ts:1",
  );
  assert.equal(
    editorUrl("/work", "ui", "dev"),
    "vscode://vscode-remote/ssh-remote+dev/work/ui/",
  );
  assert.equal(editorUrl("C:\\work", ".", ""), "vscode://file/C:/work");
  assert.equal(editorUrl("/work", "api", ""), "vscode://file/work/api");
});

test("settings saved before the VS Code option keep it on", () => {
  const savedBefore = preferences.parse({ names: ["ui"], ssh: "dev" });
  assert.equal(savedBefore.vscode, true);
  const turnedOff = preferences.parse({ names: [], ssh: "", vscode: false });
  assert.equal(turnedOff.vscode, false);
});

test("a staged file in a repo without commits shows as one added diff", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "repos-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const fresh = join(root, "fresh");
  mkdirSync(fresh);
  execFileSync("git", ["init", "-q"], { cwd: fresh });
  writeFileSync(join(fresh, "note.txt"), "first\n");
  execFileSync("git", ["add", "."], { cwd: fresh });
  writeFileSync(join(fresh, "note.txt"), "first\nsecond\n");
  const d = await diff(root, "fresh", "note.txt");
  assert.match(d.diff, /\+first/);
  assert.match(d.diff, /\+second/);
});
