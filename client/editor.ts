export function editorUrl(
  root: string,
  name: string,
  ssh: string,
  file?: string,
) {
  const parts = [root];
  if (name !== ".") parts.push(name);
  if (file) parts.push(file);
  let path = parts.join("/");
  if (/^[a-z]:[\\/]/i.test(root)) path = "/" + path.replaceAll("\\", "/");
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Unsupported workspace path");
  const encoded = path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")
    .replace(/^\/(\w)%3A\//, "/$1:/");
  const host = ssh ? "vscode-remote/ssh-remote+" + ssh : "file";
  // VS Code's remote URI handler treats paths without :line as folders.
  const suffix = ssh ? (file ? ":1" : encoded.endsWith("/") ? "" : "/") : "";
  return "vscode://" + host + encoded + suffix;
}
