import { execFile } from "node:child_process";
import { lstat, readdir, open } from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import { promisify } from "node:util";
import type { Repo } from "../shared/repos";

const run = promisify(execFile);
async function git(cwd: string, args: string[]) {
  const { stdout } = await run(
    "git",
    [
      "--no-optional-locks",
      "--literal-pathspecs",
      "-c",
      "core.fsmonitor=false",
      "-c",
      "core.untrackedCache=false",
      ...args,
    ],
    {
      cwd,
      timeout: 6000,
      maxBuffer: 512 * 1024,
      windowsHide: true,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_ALLOW_PROTOCOL: "",
        GIT_NO_LAZY_FETCH: "1",
      },
    },
  );
  return stdout;
}

export async function discover(root: string) {
  if (!isAbsolute(root)) throw new Error("Workspace directory is unavailable.");
  const entries = await readdir(root, { withFileTypes: true });
  const names = [
    ".",
    ...entries
      .filter((e) => e.isDirectory() && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort(),
  ];
  const found: string[] = [];
  for (const name of names) {
    const marker = await lstat(join(root, name, ".git")).catch(() => null);
    if (marker?.isFile() || marker?.isDirectory()) found.push(name);
  }
  return found;
}

async function lineCounts(cwd: string) {
  const output = await git(cwd, [
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    "--ignore-submodules=all",
    "--numstat",
    "-z",
    "HEAD",
    "--",
  ]);
  const counts = new Map<string, { added: number; removed: number }>();
  for (const record of output.split("\0")) {
    const match = /^(\d+)\t(\d+)\t([\s\S]+)$/.exec(record);
    if (match)
      counts.set(match[3], {
        added: Number(match[1]),
        removed: Number(match[2]),
      });
  }
  return counts;
}
export async function status(
  root: string,
  name: string,
  includeStats = true,
): Promise<Repo> {
  try {
    const cwd = join(root, name);
    const raw = await git(cwd, [
      "status",
      "--porcelain=v1",
      "-z",
      "-b",
      "--no-renames",
      "--untracked-files=all",
      "--ignore-submodules=all",
    ]);
    const [header, ...records] = raw.split("\0");
    let branch = header.slice(3).split("...")[0];
    if (branch.startsWith("HEAD "))
      branch =
        "Detached " + (await git(cwd, ["rev-parse", "--short", "HEAD"])).trim();
    const files: Repo["files"] = records
      .filter(Boolean)
      .map((row) => ({ status: row.slice(0, 2), path: row.slice(3) }));
    // Compare to HEAD once, so staged and unstaged edits never count twice.
    if (includeStats && files.some((f) => f.status !== "??")) {
      const counts = await lineCounts(cwd).catch(() => null);
      for (const file of files) {
        const stats = counts?.get(file.path);
        if (stats) file.stats = stats;
      }
    }
    return {
      name,
      branch,
      files: files.slice(0, 300),
      notice: files.length > 300 ? "Showing first 300 changes" : "",
    };
  } catch {
    return {
      name,
      branch: "",
      files: [],
      notice:
        "Status unavailable. Check Git access, repository size or timeout.",
    };
  }
}

export async function diff(root: string, name: string, path: string) {
  if (!(await discover(root)).includes(name))
    throw new Error("Unknown repository.");
  const file = (await status(root, name, false)).files.find(
    (f) => f.path === path,
  );
  if (!file || isAbsolute(path) || path.split(/[\\/]/).includes(".."))
    throw new Error("Change no longer available. Refresh the list.");
  const cwd = join(root, name);
  if (file.status === "??") {
    const target = join(cwd, path);
    const info = await lstat(target);
    if (!info.isFile() || info.size > 128 * 1024)
      return { diff: "Large or non-regular file. Preview skipped." };
    const handle = await open(target, "r");
    try {
      const buffer = Buffer.alloc(128 * 1024 + 1);
      const { bytesRead } = await handle.read(buffer);
      const data = buffer.subarray(0, bytesRead);
      const added = data.includes(0)
        ? "Binary file"
        : data
            .toString()
            .replace(/\n$/, "")
            .split("\n")
            .map((line) => "+" + line)
            .join("\n");
      return { diff: added };
    } finally {
      await handle.close();
    }
  }
  // One diff against the last commit, so staged and unstaged edits show together.
  const flags = [
    "diff",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    "--ignore-submodules=all",
    await lastCommitOrEmptyTree(cwd),
  ];
  try {
    return { diff: await git(cwd, [...flags, "-U99999", "--", path]) };
  } catch {
    return { diff: await git(cwd, [...flags, "--", path]) };
  }
}

async function lastCommitOrEmptyTree(cwd: string) {
  try {
    await git(cwd, ["rev-parse", "--verify", "--quiet", "HEAD"]);
    return "HEAD";
  } catch {
    const emptyTree = await git(cwd, [
      "hash-object",
      "-t",
      "tree",
      "/dev/null",
    ]);
    return emptyTree.trim();
  }
}
