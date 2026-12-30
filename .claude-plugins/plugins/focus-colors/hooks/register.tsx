import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { BoardMessage } from '../types'

// The markdown colours of opencode's default theme
// (github.com/anomalyco/opencode, packages/tui/src/theme/assets/opencode.json).
const DARK = {
  strong: '#f5a742', // orange: **important** bits, instead of bold
  emph: '#e5c07b', // yellow: *emphasis*, blockquotes
  code: '#7fd88f', // green: `inline code`
  heading: '#9d7cd8', // purple
  bullet: '#fab283', // peach: list bullets, prompt bar, urls
  enumeration: '#56b6c2', // cyan: 1. 2. 3., link text, paths
  muted: '#808080', // grey: rules, link targets
  danger: '#e06c75', // red: PROD marker
  peer: '#5fafff', // blue: messages from another Claude session
}

const LIGHT: typeof DARK = {
  strong: '#d68c27',
  emph: '#b0851f',
  code: '#3d9a57',
  heading: '#7b5bb6',
  bullet: '#3b7dd8',
  enumeration: '#318795',
  muted: '#8a8a8a',
  danger: '#d1383d',
  peer: '#1f6fd1',
}

// Set from the plugin's options in `register`; a change of option reloads the module.
let C = DARK

type Table = { Box: any; Text: any; Code: any; Markdown: any }

// ---------- inline markdown ----------

// A URL may hold balanced brackets (a wiki page's), and ends before a full stop.
const URL = 'https?:\\/\\/(?:[^\\s<>()]|\\([^\\s<>()]*\\))*(?:[^\\s<>().,;:!?\'"`]|\\([^\\s<>()]*\\))'

const INLINE = new RegExp(
  [
    '\\\\(?<esc>[!-\\/:-@\\[-`{-~])', // a backslash escape: the character itself
    '(?<tick>`+)(?<code>[^`]|[^`][\\s\\S]*?[^`])\\k<tick>(?!`)',
    '\\*\\*(?!\\s)(?<strong>[\\s\\S]+?)\\*\\*',
    '__(?!\\s)(?<strong2>[\\s\\S]+?)__(?!\\w)',
    '~~(?<strike>[\\s\\S]+?)~~',
    // the two parts of a label share no character, or a line of code spans takes forever
    '\\[(?<label>(?:`[^`\\n]*`|[^\\]\\n`])+)\\]\\((?<href>(?:[^()\\s]|\\([^()\\s]*\\))+)\\)',
    // a closing mark does not follow a space, so `*.ts and *.js` stays as typed
    '(?<![\\w*])\\*(?![\\s*])(?<em>[^*\\n]+?)(?<!\\s)\\*(?![\\w*])',
    '(?<![\\w_])_(?![\\s_])(?<em2>[^_\\n]+?)(?<!\\s)_(?![\\w_])',
    `(?<url>${URL})`,
  ].join('|'),
  'g',
)

function inline(t: Table, s: string, key = 'i'): any[] {
  const { Text } = t
  const out: any[] = []
  let last = 0
  let n = 0
  // Over the whole string, so a lookbehind sees what came before the match.
  for (const m of s.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push(s.slice(last, at))
    last = at + m[0].length
    const g = m.groups ?? {}
    const k = `${key}.${n++}`
    const strong = g.strong ?? g.strong2
    const em = g.em ?? g.em2
    if (g.esc !== undefined) {
      out.push(g.esc)
    } else if (g.code !== undefined) {
      out.push(<Text key={k} color={C.code}>{g.code}</Text>)
    } else if (strong !== undefined) {
      out.push(<Text key={k} color={C.strong}>{inline(t, strong, k)}</Text>)
    } else if (g.strike !== undefined) {
      out.push(<Text key={k} strikethrough dimColor>{inline(t, g.strike, k)}</Text>)
    } else if (g.label !== undefined) {
      const href = g.href as string
      out.push(<Text key={k} color={C.enumeration} underline>{inline(t, g.label, k)}</Text>)
      if (g.label !== href) out.push(<Text key={`${k}u`} color={C.muted}>{` (${href})`}</Text>)
    } else if (em !== undefined) {
      out.push(<Text key={k} color={C.emph} italic>{inline(t, em, k)}</Text>)
    } else if (g.url !== undefined) {
      out.push(<Text key={k} color={C.bullet} underline>{g.url}</Text>)
    }
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}

// ---------- block markdown ----------

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)/
// A closing run of #s needs a space before it: `## C#` keeps its name.
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const QUOTE = /^\s*>\s?(.*)$/
const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(\[[ xX]\]\s+)?(.*)$/
const TABLE = /^\s*\|/

function blocks(t: Table, md: string, columns: number): any[] {
  const { Box, Text, Code, Markdown } = t
  const lines = md.replace(/\r\n?/g, '\n').split('\n')
  const out: any[] = []
  let i = 0
  let gap = false
  const push = (node: any) => {
    if (gap && out.length > 0) out.push(<Text key={`gap${out.length}`}> </Text>)
    gap = false
    out.push(node)
  }

  while (i < lines.length) {
    const line = lines[i] as string
    const k = `b${i}`

    if (line.trim() === '') {
      gap = true
      i++
      continue
    }

    const fence = FENCE.exec(line)
    if (fence) {
      const marker = fence[2] as string
      const body: string[] = []
      i++
      while (i < lines.length && !(lines[i] as string).trim().startsWith(marker)) body.push(lines[i++] as string)
      i++
      push(<Code key={k} source={body.join('\n')} language={fence[3] || undefined} />)
      continue
    }

    if (TABLE.test(line)) {
      const rows: string[] = []
      while (i < lines.length && TABLE.test(lines[i] as string)) rows.push(lines[i++] as string)
      push(<Markdown key={k} text={rows.join('\n')} />)
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      push(<Text key={k} color={C.heading} bold>{inline(t, heading[2] as string, k)}</Text>)
      i++
      continue
    }

    if (RULE.test(line)) {
      push(<Text key={k} color={C.muted}>{'─'.repeat(Math.max(3, Math.min(columns - 4, 80)))}</Text>)
      i++
      continue
    }

    if (QUOTE.test(line)) {
      const body: string[] = []
      while (i < lines.length && QUOTE.test(lines[i] as string)) body.push((QUOTE.exec(lines[i++] as string) as RegExpExecArray)[1] as string)
      push(
        <Box key={k} flexDirection="row">
          <Box width={2} flexShrink={0}><Text color={C.emph}>▌</Text></Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Text color={C.emph} italic>{inline(t, body.join('\n'), k)}</Text>
          </Box>
        </Box>,
      )
      continue
    }

    const item = LIST.exec(line)
    if (item) {
      const indent = Math.floor((item[1] as string).replace(/\t/g, '  ').length / 2) * 2
      const marker = item[2] as string
      const isNumber = /\d/.test(marker)
      const check = item[3] ? (/x/i.test(item[3]) ? '☑ ' : '☐ ') : ''
      const parts = [item[4] as string]
      i++
      // continuation lines: indented, not a new item or block
      while (i < lines.length) {
        const next = lines[i] as string
        if (next.trim() === '' || LIST.test(next) || FENCE.test(next) || TABLE.test(next) || !/^\s+/.test(next)) break
        parts.push(next.trim())
        i++
      }
      const glyph = isNumber ? marker : '•'
      const width = glyph.length + 1
      // items in one list sit together; a blank line before keeps its gap
      push(
        <Box key={k} flexDirection="row" marginLeft={indent}>
          <Box width={width} flexShrink={0}>
            <Text color={isNumber ? C.enumeration : C.bullet}>{glyph}</Text>
          </Box>
          <Box flexGrow={1} flexShrink={1}>
            <Text>{check}{inline(t, parts.join(' '), k)}</Text>
          </Box>
        </Box>,
      )
      continue
    }

    // paragraph: soft-wrapped lines join with a space, as markdown does; a line
    // ending in two spaces or a backslash breaks there
    let para = ''
    let glue = ''
    while (i < lines.length) {
      const next = lines[i] as string
      if (next.trim() === '' || FENCE.test(next) || TABLE.test(next) || HEADING.test(next) || RULE.test(next) || QUOTE.test(next) || LIST.test(next)) break
      const isBreak = / {2,}$|\\$/.test(next)
      para += glue + next.replace(/(\s+|\\)$/, '')
      glue = isBreak ? '\n' : ' '
      i++
    }
    // A backslash with no line after it is text: `C:\`.
    if ((lines[i - 1] as string).endsWith('\\')) para += '\\'
    push(<Text key={k}>{inline(t, para, k)}</Text>)
  }
  return out
}

// ---------- prompt highlighting ----------

// Names shaped like a Jira key that are not one.
const NOT_REFS = 'UTF|UTC|GMT|SHA|MD|ISO|RFC|CVE|HTTP|TLS|SSL|AES|RSA|GPT|COVID|IPV|ES|CP'

// Refs: #85, JIRA-123, plus the person's own pattern (`refPattern`). The groups
// are named, so a group in that pattern does not renumber them.
function promptPattern(extraRefs: string): RegExp {
  const refs = ['#\\d+', `(?!(?:${NOT_REFS})-)[A-Z][A-Z0-9]+-\\d+`]
  if (extraRefs && compiles(extraRefs)) refs.unshift(`(?:${extraRefs})`)
  const source = (r: string[]) =>
    [
      '(?<fcCode>`[^`\\n]+`)',
      `(?<fcUrl>${URL})`,
      '(?<fcPaste>\\[Pasted text[^\\]]*\\]|\\[Image[^\\]]*\\])',
      // ends on a letter, digit or dash, so a sentence's full stop stays outside
      '(?<fcPath>(?<![\\w/.-])(?:~|\\.{1,2})?\\/?(?:[\\w.-]+\\/)+[\\w.-]*[\\w-](?::\\d+)?)',
      `(?<fcRef>(?<![\\w-])(?:${r.join('|')})(?![\\w-]))`,
      '(?<fcQuoted>"[^"\\n]{2,}")',
    ].join('|')
  try {
    return new RegExp(source(refs), 'g')
  } catch {
    // The person's pattern compiles alone but not here (a group named as ours).
    return new RegExp(source(refs.slice(-2)), 'g')
  }
}

function compiles(source: string): boolean {
  try {
    new RegExp(source)
    return true
  } catch {
    return false
  }
}

let PROMPT = promptPattern('')

// `and/or` and `12/30/2026` have a path's shape: a path starts at a root or a
// dot, names a file with an extension, or is three parts deep with a letter.
function isPath(s: string): boolean {
  if (/^(?:~|\.{0,2})\//.test(s)) return true
  if (/\.[A-Za-z][\w-]*(?::\d+)?$/.test(s)) return true
  return /[A-Za-z]/.test(s) && s.split('/').length > 2
}

function promptSpans(t: Table, s: string): any[] {
  const { Text } = t
  const out: any[] = []
  let last = 0
  let n = 0
  for (const m of s.matchAll(PROMPT)) {
    const at = m.index ?? 0
    if (at > last) out.push(s.slice(last, at))
    const g = m.groups ?? {}
    const k = `p${n++}`
    if (g.fcCode) out.push(<Text key={k} color={C.code}>{g.fcCode}</Text>)
    else if (g.fcUrl) out.push(<Text key={k} color={C.bullet} underline>{g.fcUrl}</Text>)
    else if (g.fcPaste) out.push(<Text key={k} dimColor>{g.fcPaste}</Text>)
    else if (g.fcPath && isPath(g.fcPath)) out.push(<Text key={k} color={C.enumeration}>{g.fcPath}</Text>)
    else if (g.fcRef) out.push(<Text key={k} color={C.strong}>{g.fcRef}</Text>)
    else if (g.fcQuoted) out.push(<Text key={k} color={C.emph}>{g.fcQuoted}</Text>)
    // Whatever matched is drawn: text is never dropped.
    else out.push(m[0])
    last = at + m[0].length
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}

// ---------- prod detection for tool rows ----------

let PROD: RegExp | null = null

function touchesProd(input: unknown): boolean {
  if (!PROD || !input || typeof input !== 'object') return false
  const cmd = (input as { command?: unknown }).command
  return typeof cmd === 'string' && PROD.test(cmd)
}

// ---------- messages from other sessions ----------

// A peer's message arrives as `peer` (SendMessage) or `peer-send-message`; the
// communicator plugin writes its board notices straight to the session's
// messaging socket, which the engine may not place and stamps `unclassified`,
// so those are known by the plugin's own prefix.
const PEER_KINDS = new Set(['peer', 'peer-send-message'])
const FRAMING = /^\s*Another Claude session sent a message:?\s*/

function isPeer(kind: string, text: string): boolean {
  if (PEER_KINDS.has(kind)) return true
  return kind !== 'composer' && /^\s*(Another Claude session sent a message:?\s*)?\[communicator\]/.test(text)
}

// ---------- communicator board messages ----------

// The notice names ids only; Claude then calls read_messages. Its result is kept
// here by id, so the notice row can show the messages themselves in its bar.
const board = atom({ plugin: 'focus-colors', key: 'board' } as const, {} as Record<string, BoardMessage>)
const READ_MESSAGES = 'mcp__plugin_communicator_communicator__read_messages'
const KEEP = 100

// One line per message: `#459 <time> <developer>[ to <login>] [<task/repo>] (<reached>): <text>`,
// a message's own newlines carried on until the next `#<id> <time>` line.
const BOARD_LINE = /^#(\d+) \S+ (\S+)(?: to \S+)? \[([^\]]*)\] \([^)]*\): ?([\s\S]*)$/

export function parseBoard(text: string): Record<string, BoardMessage> {
  let body = text
  try {
    const j = JSON.parse(text)
    if (j && typeof j.result === 'string') body = j.result
  } catch {}
  const out: Record<string, BoardMessage> = {}
  for (const chunk of body.split(/\n(?=#\d+ \d{4}-)/)) {
    const m = BOARD_LINE.exec(chunk.trim())
    if (m) out[m[1] as string] = { from: m[2] as string, where: m[3] as string, text: (m[4] as string).trim() }
  }
  return out
}

function noticeIds(text: string): string[] {
  const head = /new board message\(s\)[^:]*:\s*((?:#\d+(?:,\s*)?)+)/.exec(text)
  return head ? [...(head[1] as string).matchAll(/#(\d+)/g)].map(m => m[1] as string) : []
}

// ---------- hooks ----------

export const register: Register = (on, options) => {
  C = options.palette === 'light' ? LIGHT : DARK
  const prod = typeof options.prodPattern === 'string' ? options.prodPattern : ''
  // Without regard to case: a marker that misses PROD is worse than one too many.
  PROD = prod && compiles(prod) ? new RegExp(prod, 'i') : null
  PROMPT = promptPattern(typeof options.refPattern === 'string' ? options.refPattern : '')

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)
    const t = $.ui.resolve(e) as unknown as Table
    const { Box } = t
    const { Text } = t
    const columns = e.viewport?.columns ?? 100
    // The engine's own row: a blank line above each block, the reply's opening
    // bullet in a two-column gutter, the text indented beside it.
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={2} flexShrink={0}>{e.props.isFirstOfReply ? <Text>●</Text> : null}</Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>{blocks(t, e.props.text, columns - 2)}</Box>
      </Box>
    )
  })

  // A message from another Claude session (the communicator's board notices
  // among them): a blue bar and a header naming the sender, so it can't pass
  // for one of your own prompts.
  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || !isPeer(e.props.origin.kind, e.props.text)) return next(e)
    const t = $.ui.resolve(e) as unknown as Table
    const { Box, Text } = t
    const text = e.props.text.replace(FRAMING, '').trim()
    const body = e.props.isExpanded ? text : (text.split('\n')[0] as string)
    const isNotice = text.startsWith('[communicator]')
    // The plugin's other notices (a task announced, a warning) carry no message.
    const isBoard = noticeIds(text).length > 0
    // Once Claude has read them, the notice shows the messages (ctrl+o: the notice).
    const kept = isNotice ? await read($, board) : {}
    const read_ = noticeIds(text).flatMap(id => (kept[id] ? [[id, kept[id]] as const] : []))
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={1} flexShrink={0} backgroundColor={C.peer} />
        <Box flexDirection="column" flexGrow={1} flexShrink={1} paddingLeft={1}>
          <Text color={C.peer} bold>{isBoard ? '✉ Communicator board message' : isNotice ? '✉ Communicator notice' : `✉ Message from ${e.props.from?.name ?? 'another Claude session'}`}</Text>
          {read_.length > 0 && !e.props.isExpanded
            ? read_.map(([id, m]) => (
                <Text key={id}>
                  <Text color={C.strong}>{`#${id} `}</Text>
                  <Text color={C.peer}>{m.from}</Text>
                  {m.where ? <Text color={C.muted}>{` [${m.where}]`}</Text> : null}
                  {': '}
                  {promptSpans(t, m.text)}
                </Text>
              ))
            : <Text>{promptSpans(t, body)}</Text>}
        </Box>
      </Box>
    )
  })

  on('tool.call', { tool: READ_MESSAGES }, async ($, e, next) => {
    const r = await next(e)
    // `text` as the model read it; a result without one (a hook's own answer) as its JSON
    const raw = 'deny' in r && r.deny ? '' : typeof r.text === 'string' ? r.text : typeof r.result === 'string' ? r.result : JSON.stringify(r.result ?? '')
    const found = parseBoard(raw)
    if (Object.keys(found).length > 0) {
      await update($, board, prev => {
        const all = { ...prev, ...found }
        const ids = Object.keys(all).sort((a, b) => Number(a) - Number(b)).slice(-KEEP)
        return Object.fromEntries(ids.map(id => [id, all[id] as BoardMessage]))
      })
    }
    return r
  })

  // Its arrival also raises a toast, for when the transcript is scrolled away.
  on('session.receive', async ($, e, next) => {
    if (!e.agentId && isPeer(e.origin.kind, e.text)) {
      const isNotice = !PEER_KINDS.has(e.origin.kind) && noticeIds(e.text).length === 0
      $.ui.toast(isNotice ? '✉ Communicator notice' : '✉ New message from another Claude session', { key: 'focus-colors-peer' })
    }
    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.origin.kind !== 'composer') return next(e)
    const text = e.props.text
    if (text.startsWith('/') || text.startsWith('!') || text.startsWith('<')) return next(e)
    const t = $.ui.resolve(e) as unknown as Table
    const { Box, Text } = t
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={1} flexShrink={0} backgroundColor={C.bullet} />
        <Box flexGrow={1} flexShrink={1} paddingLeft={1}>
          <Text>{promptSpans(t, text)}</Text>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.tool !== 'Bash' || !touchesProd(e.props.input)) return next(e)
    const t = $.ui.resolve(e) as unknown as Table
    const { Box, Text } = t
    const row = await next(e)
    return (
      <Box flexDirection="column">
        {row}
        <Text color={C.danger} bold>  ▲ PROD</Text>
      </Box>
    )
  })
}
