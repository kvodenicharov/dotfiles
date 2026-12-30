# changed-files

A sidebar beside the chat that lists the files changed in your repository,
whoever changed them: Claude's edits, shell commands or you.

It docks beside the chat only in Claude Code's fullscreen layout: run
`/tui fullscreen`, or set `"tui": "fullscreen"` in `~/.claude/settings.json`
for every session. There it opens by itself when the first file changes, on a
terminal of 144 columns or more. `/changed-files` shows or hides it; in the
classic layout it draws above the prompt.

## The list

Changes against `HEAD`, by folder, with their added and removed lines:

| Mark | Meaning |
|---|---|
| `M` `A` `D` `R` `?` | modified, added (staged), deleted, renamed, untracked |
| `✎` `✎3` | Claude edited the file, and how many times, since it was last committed |
| `●` | changed in the last turn that changed anything |
| `✓` | you marked it reviewed; goes away when the file changes |

Files Claude edited outside the repository, or that git ignores, are listed
apart, with no diff.

Below the list: the branch, commit and model, the context used, your rate
limits, the session's cost and whether the prompt cache is warm, each when Claude Code reports it.
The context is measured against the window Claude Code compacts at, which can
be smaller than the model's.

## Keys

Click a file for its diff. Buttons can be clicked, or pressed by key while the
sidebar has the keyboard (click it, or ctrl+x tab).

| In the list | |
|---|---|
| `a` | ask Claude to review all changes |
| `c` | ask Claude to draft a commit message, without committing |
| `r` | refresh |

| In a diff | |
|---|---|
| `b` | back to the list |
| `n` `p` | next and previous file |
| `v` | mark reviewed, or unmark |
| `o` | open in your editor at the first changed line; quitting returns to Claude Code |
| `r` | reload |
| `a` `e` | ask Claude to review or explain the change |

The ask buttons only fill the prompt: you edit it and press Enter.

The editor is `$VISUAL`, then `$EDITOR`, else vim. It runs through your shell
when that is zsh or bash, so an alias such as `vim=nvim` works and a value with
flags (`code -w`) is split as the shell splits it. vi, vim, nvim, nano, emacs,
micro, kak, VS Code and its forks, Sublime Text, Zed and Helix open at the
line; any other editor gets the file alone.

## Settings

Change them in `/config` (the plugin's rows), or under `pluginConfigs` in your
settings:

| Setting | Default | What it does |
|---|---|---|
| `autoOpen` | `true` | Open the sidebar when the first file changes. |
| `nudgeFiles` | `8` | Suggest a commit when a turn ends with this many uncommitted files; again only after the count drops below. `0` turns it off. |
| `refreshSeconds` | `5` | While the sidebar is shown, look for changes every this many seconds. `0` turns it off. |

## Limits

- Claude Code reads at most 500 changed files, and cuts a file's diff at 400
  lines; the sidebar says so when it does.
- Your own edits show within `refreshSeconds` while the sidebar is shown;
  with that off, at the next turn or shell command, or on `r`.

## Developing

```sh
claude plugin validate plugins/changed-files
claude plugin test plugins/changed-files
```
