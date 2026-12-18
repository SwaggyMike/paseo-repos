import type { Repo } from "../shared/repos";
type Files = Repo["files"];

// Fold large directories into one row without changing small repo layouts.
export function groupChanges(files: Files) {
  const folders = new Map<string, Files>();
  for (const file of files) {
    const slash = file.path.lastIndexOf("/");
    const folder = slash < 0 ? "" : file.path.slice(0, slash + 1);
    const group = folders.get(folder);
    if (group) group.push(file);
    else folders.set(folder, [file]);
  }
  return Array.from(folders, ([folder, items]) => ({
    directory: folder,
    folder: items.length >= 10 ? folder : "",
    items,
  }));
}
