import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const workspaceId = z.string().min(1);
export const preferences = z.object({
  names: z.array(z.string().min(1)).max(64),
  ssh: z
    .string()
    .regex(/^([a-zA-Z0-9_][a-zA-Z0-9_.-]*)?$/)
    .max(128),
  vscode: z.boolean().default(true),
});
export type Preferences = z.infer<typeof preferences>;
const file = z.object({
  stats: z.object({ added: z.number(), removed: z.number() }).optional(),
  path: z.string(),
  status: z.string(),
});
const repo = z.object({
  name: z.string(),
  branch: z.string(),
  files: z.array(file),
  notice: z.string(),
});
export type Repo = z.infer<typeof repo>;
export const scan = defineRpc({
  name: "repos.scan",
  input: z.object({ workspaceId }),
  output: z.object({
    root: z.string(),
    hostname: z.string(),
    available: z.array(z.string()),
    selection: preferences.nullable(),
    repos: z.array(repo),
  }),
});
export const save = defineRpc({
  name: "repos.save",
  input: z.object({ workspaceId, selection: preferences }),
  output: z.boolean(),
});
export const preview = defineRpc({
  name: "repos.preview",
  input: z.object({ workspaceId, name: z.string(), path: z.string() }),
  output: z.object({ staged: z.string(), working: z.string() }),
});
