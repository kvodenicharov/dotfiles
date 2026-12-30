---
name: session
description: Fork the current conversation into a new tmux window, or a new tab of the current Ghostty or iTerm2 window, so a different path can be explored without touching this one.
disable-model-invocation: true
allowed-tools: Bash(branch-out-tab:*)
---

Run `branch-out-tab "$CLAUDE_CODE_SESSION_ID" "$PWD"` once (if it is not found on PATH, call `"${CLAUDE_PLUGIN_ROOT}/bin/branch-out-tab"`). If it succeeds, reply with one short line confirming the fork was opened, nothing else. If it fails, show the error.
