# focus-colors

Colours the Claude Code transcript in the terminal so the important parts of a
reply stand out, the way [opencode](https://github.com/anomalyco/opencode)'s
default theme does:

| In a reply | Drawn as |
|---|---|
| `**important**` | orange, instead of bold |
| `*emphasis*`, `> quotes` | yellow (quotes with a `▌` bar) |
| `` `inline code` `` | green |
| headings | purple, bold |
| list bullets | peach `•` |
| `1.` `2.` markers, link text | cyan |

Code blocks and tables keep Claude Code's own rendering, syntax highlighting
included.

Your prompts get a coloured bar on the left. Inline code, file paths, URLs,
quoted text and references (`#85`, Jira keys such as `ABC-1234`) are
highlighted. Slash and `!` commands keep their usual look.

A message from another Claude session (the communicator plugin's board
notices, a `SendMessage` from a parallel session) gets a blue bar and a
`✉ Message from …` header instead of looking like one of your prompts, and its
arrival raises a toast, so it is hard to miss. A communicator board notice
names message ids only. Once Claude has read them with `read_messages`, the
notice shows the messages in its bar: id, sender, task or repo, and text.
ctrl+o still shows the notice as it came.

A Bash call whose command matches the PROD pattern gets a red `▲ PROD` line
under it, so a read against production can't pass for a local one at a glance.

Terminal only: the desktop app keeps its own look. ctrl+o still shows the raw
transcript, and the stored messages are never changed.

## Settings

Change them in `/config` (the plugin's rows), or under `pluginConfigs` in your
settings:

| Setting | Default | What it does |
|---|---|---|
| `palette` | `dark` | `light` for a light terminal background. |
| `prodPattern` | `(?<![a-z])prod(uction)?(?![a-z])` | A JavaScript regex, matched without regard to case; a Bash command it matches gets the PROD marker. The default marks `prod`, `PROD`, `prod_db`, `prod1` and `production`, not `product` or `nonprod`. Empty turns it off. Example: `my-project-123\|\bkubectl\b` |
| `refPattern` | empty | Extra references to highlight in prompts, e.g. `D\d{2,4}` for design decisions. |

A pattern that doesn't compile is ignored.

## Developing

```sh
claude plugin validate plugins/focus-colors
claude plugin test plugins/focus-colors
```

The markdown renderer and the colours are in `hooks/register.tsx`.
