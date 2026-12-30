# branch-out

`/branch-out:session` forks the current conversation into a new tmux
window, or a new tab of the front terminal window (`claude --resume <session> --fork-session`, started in
the same working directory). The original session is left untouched, so you can
try a different approach there and keep going here.

Inside tmux it works on any system. Outside tmux it is macOS only and works in
[Ghostty](https://ghostty.org) and [iTerm2](https://iterm2.com), driven over
AppleScript; the first run asks macOS to let your terminal control itself.
Anywhere else it prints the command to run by hand.

The terminal is detected from `TMUX` and `TERM_PROGRAM`. Set
`BRANCH_OUT_TERMINAL` to `tmux`, `ghostty` or `iterm` to override that, e.g.
`ghostty` to get a Ghostty tab from inside tmux.

The skill only runs when you invoke it; Claude never starts it on its own.
