# Repos for Paseo

Review changes in related Git repositories from a single workspace or Explorer panel. The plugin uses the host's Git and the UI libraries included in Paseo. No installation script or additional runtime packages are required.

## Install and use

1. Use Paseo 0.21.5 or later. Copy the extracted paseo-repos folder to a stable location on the daemon host. Keep the folder there.
2. With plugins enabled for that host, open Settings > Plugins. Paste the absolute folder path into Plugin source and choose Install plugin. Alternatively run `paseo plugin install /absolute/path/to/paseo-repos` on the daemon.
3. Open the parent directory as a workspace and run **Open Repos** from Command Center. Select trusted repositories and save. A dot represents the workspace root. Reopen Settings to change the list or the VS Code SSH host.
4. Each card shows the checked-out branch and changed files. The two Git status columns represent the index and working tree. A pair of question marks marks an untracked file. Click a repo heading to hide or show its files. In the right sidebar, click + next to Changes and choose Repos. Clicking a filename there opens or updates a Repo diff tab in the main area. In that tab the file name and buttons stay pinned at the top while the diff scrolls. In a main Repos tab, click filenames to toggle their diffs inline. Each diff shows everything changed since the last commit, staged or not, in one block. Multiple files can stay open across repos. Collapse files closes all previews. Directories with ten or more changes start collapsed. Choose Unified (default) or Side by side. Paseo remembers your choice per tab. Below 760 px of preview width the panel switches to unified with horizontal scrolling. Widening restores the selected layout. Binary and metadata-only changes retain their original messages. The list refreshes every 10 seconds and when the window regains focus, but pauses while Settings or a diff is open; use Refresh to update it then. Open diffs refresh every 5 seconds and on focus.
5. Use the three dots on a repo to open its folder in VS Code, or click Edit in VS Code on a file preview. Repos does not edit files itself; VS Code saves only when you save. This needs VS Code on the computer you use Paseo from. If you do not use VS Code, turn off Show Edit in VS Code in Settings to hide these controls. On first setup the SSH host field is filled in with the daemon's hostname. Leave it blank only when VS Code runs on the same computer as the Paseo daemon. Otherwise install VS Code Remote SSH on the client and make sure the field holds the host alias from that client's SSH config, such as devbox. Use the same alias on every client of the workspace. The client must allow vscode:// links. Browser, desktop or mobile policy may block them.

## Reviewing lines

The file, repo and overall counts show net tracked text changes against HEAD. A partial total omits files without numbers such as untracked or binary files. Both layouts show old and new line numbers. After you save in VS Code, an open preview updates within 5 seconds.

## Scope and review

- This is a separate panel. It does not change Paseo's native Changes view, create worktrees, limit agent access, switch branches, stage files, commit, or fetch.
- Discovery checks the workspace and its immediate non-hidden child directories for a .git file or directory. It skips symlinked directories. Use one common parent. Submodule changes in a parent are ignored. Renames appear as delete and add.
- Repo names, the optional SSH alias and the Show Edit in VS Code choice are stored under paseoRepos in shared workspace metadata. Selection is a display preference, not an access control boundary. File contents are requested when opening a diff and sent to the connected Paseo client. Untracked files may contain sensitive data. No analytics, AI integration, external service calls or update mechanism are included.
- Install only on trusted hosts and use trusted checkouts. Paseo plugins are unsandboxed. Git runs via execFile without a shell, with optional locks, filesystem monitor, external diffs, text conversion and lazy fetching disabled. Git itself may run configured helpers such as clean filters. VS Code links can initiate an SSH connection when clicked.
- Up to 64 selected repos, 4 status checks in parallel, 300 changes shown per repo. Git commands have a 6 second timeout and 512 KiB output limit per stream. Untracked text previews are limited to 128 KiB. Diffs render in full up to 5,000 lines, with a Show all button above that limit. Large scans can hit host RPC limits.
- Disable or remove Repos through Settings > Plugins. To clear saved names and alias first, deselect all repos, clear the SSH alias and save.

## Development

Use Node 24 and Git. Run `npm test` without installing packages. For typechecking only, run `npm install --ignore-scripts` and `npm run typecheck`. These development packages are not shipped in the install archive. The server entry registers the three RPCs. server/git.ts contains all Git and local file operations. client/editor.ts builds the editor links.
