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

const INLINE = new RegExp(
  [
    '(`+)([^`]|[^`][\\s\\S]*?[^`])\\1(?!`)', // 1,2 code
    '\\*\\*(?!\\s)([\\s\\S]+?)\\*\\*', // 3 strong
    '__(?!\\s)([\\s\\S]+?)__(?!\\w)', // 4 strong
    '~~([\\s\\S]+?)~~', // 5 strike
    '\\[([^\\]\\n]+)\\]\\(([^)\\s]+)\\)', // 6,7 link
    '(?<![\\w*])\\*(?![\\s*])([^*\\n]+?)\\*(?![\\w*])', // 8 em
    '(?<![\\w_])_(?![\\s_])([^_\\n]+?)_(?![\\w_])', // 9 em
    '(https?:\\/\\/[^\\s<>()]+[^\\s<>().,;:!?\'"`])', // 10 bare url
  ].join('|'),
)

function inline(t: Table, s: string, key = 'i'): any[] {
  const { Text } = t
  const out: any[] = []
  let rest = s
  let n = 0
  while (rest.length > 0) {
    const m = INLINE.exec(rest)
    if (!m) {
      out.push(rest)
      break
    }
    if (m.index > 0) out.push(rest.slice(0, m.index))
    const k = `${key}.${n++}`
    if (m[2] !== undefined) {
      out.push(<Text key={k} color={C.code}>{m[2]}</Text>)
    } else if (m[3] !== undefined || m[4] !== undefined) {
      out.push(<Text key={k} color={C.strong}>{inline(t, (m[3] ?? m[4]) as string, k)}</Text>)
    } else if (m[5] !== undefined) {
      out.push(<Text key={k} strikethrough dimColor>{inline(t, m[5], k)}</Text>)
    } else if (m[6] !== undefined) {
      const label = m[6]
      const href = m[7] as string
      out.push(<Text key={k} color={C.enumeration} underline>{label}</Text>)
      if (label !== href) out.push(<Text key={`${k}u`} color={C.muted}>{` (${href})`}</Text>)
    } else if (m[8] !== undefined || m[9] !== undefined) {
      out.push(<Text key={k} color={C.emph} italic>{inline(t, (m[8] ?? m[9]) as string, k)}</Text>)
    } else if (m[10] !== undefined) {
      out.push(<Text key={k} color={C.bullet} underline>{m[10]}</Text>)
    }
    rest = rest.slice(m.index + m[0].length)
  }
  return out
}

// ---------- block markdown ----------

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)/
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/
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

    // paragraph: soft-wrapped lines join with a space, as markdown does
    const para: string[] = []
    while (i < lines.length) {
      const next = lines[i] as string
      if (next.trim() === '' || FENCE.test(next) || TABLE.test(next) || HEADING.test(next) || RULE.test(next) || QUOTE.test(next) || LIST.test(next)) break
      para.push(next.replace(/\s+$/, ''))
      i++
    }
    push(<Text key={k}>{inline(t, para.join(' '), k)}</Text>)
  }
  return out
}

// ---------- prompt highlighting ----------

// Refs: #85, JIRA-123, plus the person's own pattern (`refPattern`).
function promptPattern(extraRefs: string): RegExp {
  const refs = ['#\\d+', '[A-Z][A-Z0-9]+-\\d+']
  if (extraRefs && compiles(extraRefs)) refs.unshift(`(?:${extraRefs})`)
  return new RegExp(
    [
      '(`[^`\\n]+`)', // 1 code
      '(https?:\\/\\/[^\\s<>()]+[^\\s<>().,;:!?\'"`])', // 2 url
      '(\\[Pasted text[^\\]]*\\]|\\[Image[^\\]]*\\])', // 3 paste markers
      '((?<![\\w/.-])(?:~|\\.{1,2})?\\/?(?:[\\w.-]+\\/)+[\\w.-]+(?::\\d+)?)', // 4 path
      `((?<![\\w-])(?:${refs.join('|')})(?![\\w-]))`, // 5 refs
      '("[^"\\n]{2,}")', // 6 quoted
    ].join('|'),
    'g',
  )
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

function promptSpans(t: Table, s: string): any[] {
  const { Text } = t
  const out: any[] = []
  let last = 0
  let n = 0
  for (const m of s.matchAll(PROMPT)) {
    const at = m.index ?? 0
    if (at > last) out.push(s.slice(last, at))
    const k = `p${n++}`
    if (m[1]) out.push(<Text key={k} color={C.code}>{m[1]}</Text>)
    else if (m[2]) out.push(<Text key={k} color={C.bullet} underline>{m[2]}</Text>)
    else if (m[3]) out.push(<Text key={k} dimColor>{m[3]}</Text>)
    else if (m[4]) out.push(<Text key={k} color={C.enumeration}>{m[4]}</Text>)
    else if (m[5]) out.push(<Text key={k} color={C.strong}>{m[5]}</Text>)
    else if (m[6]) out.push(<Text key={k} color={C.emph}>{m[6]}</Text>)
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
  PROD = prod && compiles(prod) ? new RegExp(prod) : null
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
    // Once Claude has read them, the notice shows the messages (ctrl+o: the notice).
    const kept = isNotice ? await read($, board) : {}
    const read_ = noticeIds(text).flatMap(id => (kept[id] ? [[id, kept[id]] as const] : []))
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={1} flexShrink={0} backgroundColor={C.peer} />
        <Box flexDirection="column" flexGrow={1} flexShrink={1} paddingLeft={1}>
          <Text color={C.peer} bold>{isNotice ? '✉ Communicator board message' : `✉ Message from ${e.props.from?.name ?? 'another Claude session'}`}</Text>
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
    if (!e.agentId && isPeer(e.origin.kind, e.text)) $.ui.toast('✉ New message from another Claude session', { key: 'focus-colors-peer' })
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
