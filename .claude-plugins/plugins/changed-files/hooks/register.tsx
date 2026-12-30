import { atom, read, update } from 'claude-code'
import type {
  EngineInterface,
  Register,
  SessionContextUsage,
  SessionCost,
  SessionPromptCache,
  SessionRateLimit,
} from 'claude-code'
import type { Detail, FileRow, FileStatus, Snapshot, Touch, Usage } from '../types'

const P = 'changed-files'
const PANE = 'changed-files'
const TITLE = 'Changed files'
// One drawing holds 100000 characters at most; leave room for the rest.
const MAX_PATCH = 80_000
// A longer line (minified code) is cut on screen.
const MAX_LINE = 1_000
// A new file's diff shows this many lines, as git's own patches are cut.
const MAX_NEW_LINES = 400
const MAX_NEW_BYTES = 256 * 1024

// Change a shape tag when that value's fields change: it declines what an
// earlier version stored, which outlives a reload.
const EMPTY: Snapshot = { root: null, branch: null, revision: null, files: [], ignored: [], unknown: null }
const snapshot = atom({ plugin: 'changed-files', key: 'snapshot' } as const, EMPTY, { shape: 'snapshot-4' })
const touched = atom({ plugin: 'changed-files', key: 'touched' } as const, {} as Record<string, Touch>, {
  shape: 'touched-2',
})
const reviewed = atom({ plugin: 'changed-files', key: 'reviewed' } as const, {} as Record<string, string>, {
  shape: 'reviewed-1',
})
const turn = atom({ plugin: 'changed-files', key: 'turn' } as const, 0)
const lastTurn = atom({ plugin: 'changed-files', key: 'lastTurn' } as const, [] as string[], { shape: 'last-1' })
const detail = atom({ plugin: 'changed-files', key: 'detail' } as const, null as Detail | null, {
  shape: 'detail-2',
})
const autoOpened = atom({ plugin: 'changed-files', key: 'autoOpened' } as const, false)
const NO_USAGE: Usage = {
  model: null,
  contextPercent: null,
  contextTokens: null,
  contextWindow: null,
  limits: [],
  usd: null,
  isCacheWarm: null,
  cacheTtl: null,
}
const usage = atom({ plugin: 'changed-files', key: 'usage' } as const, NO_USAGE, { shape: 'usage-1' })

type $ = EngineInterface

// ---------- module state (starts over at each reload) ----------

let vcsName = 'git'
let pending: { cancel: () => void } | null = null
let running: Promise<Snapshot> | null = null
let isDirty = false
let turnStart: Promise<Map<string, string> | null> | null = null
let isNudged = false
// Whether a pane opened now would sit beside the chat, as the last drawing said.
let canDock = false
// Goes up with each diff asked for or left, so a slow answer is dropped.
let detailAsk = 0
// What the person last asked to see: a file's diff, or null for the list.
// Not yet known after a reload, when the stored diff stands.
let wanted: string | null | undefined
// The timer that refreshes while the pane is shown.
let ticker: { cancel: () => void } | null = null
// Line counts of untracked files by path, good while the version stands.
let lineCounts = new Map<string, { version: string; lines: number | 'binary' | null }>()

// ---------- helpers ----------

const abs = (root: string, rel: string) => `${root}/${rel}`

function signatures(snap: Snapshot): Map<string, string> {
  const root = snap.root
  return new Map(root ? snap.files.map(f => [abs(root, f.path), f.version]) : [])
}

function isInside(root: string | null, path: string): root is string {
  return root !== null && path.startsWith(`${root}/`)
}

const relative = (root: string | null, path: string) => (isInside(root, path) ? path.slice(root.length + 1) : path)

// The files Claude edited that git shows no change for: those outside the
// repository and those it ignores. Listed apart, with no diff.
function outsideRepo(snap: Snapshot, edits: Record<string, Touch>): string[] {
  return Object.keys(edits)
    .filter(p => !isInside(snap.root, p) || snap.ignored.includes(p))
    .sort()
}

// The files by folder, in the order the list draws them.
function byFolder(files: readonly FileRow[]): [string, FileRow[]][] {
  const groups = new Map<string, FileRow[]>()
  for (const f of files) {
    const slash = f.path.lastIndexOf('/')
    const dir = slash < 0 ? '' : f.path.slice(0, slash)
    const rows = groups.get(dir)
    if (rows) rows.push(f)
    else groups.set(dir, [f])
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
}

function pathsInOrder(snap: Snapshot, edits: Record<string, Touch>): string[] {
  const root = snap.root ?? ''
  return [...byFolder(snap.files).flatMap(([, rows]) => rows.map(f => abs(root, f.path))), ...outsideRepo(snap, edits)]
}

function plural(n: number, one: string) {
  return `${n} ${one}${n === 1 ? '' : 's'}`
}

// A drawing that holds a control character is refused whole: show a picture of it.
function printable(text: string): string {
  return text
    .replace(/\r$/gm, '')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, c => String.fromCharCode(0x2400 + c.charCodeAt(0)))
    .replace(/[\u007f-\u009f]/g, '\ufffd')
}

// One line of text, for a file name.
const oneLine = (text: string) => printable(text).replace(/[\n\t]/g, '\ufffd')

type Fitted = { patch: string; changed: number; line: number }

// Rewrites a patch so it always draws: control characters made visible, long
// lines cut, and hunk headers recounted, since one cut midway does not parse.
// Tells how many changed lines it holds and the first one's number.
function fitPatch(raw: string): Fitted {
  const out: string[] = []
  let size = 0
  let changed = 0
  let line = 0
  const hunks = raw.split(/(?<=\n)(?=@@ )/).filter(h => h.startsWith('@@ '))
  for (const hunk of hunks) {
    const [head = '', ...body] = hunk.replace(/\n$/, '').split('\n')
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(head)
    if (!m) continue
    const [, oldStart = '0', newStart = '0', rest = ''] = m
    const kept: string[] = []
    let olds = 0
    let news = 0
    for (const full of body) {
      const text = printable(full.length > MAX_LINE ? `${full.slice(0, MAX_LINE)}…` : full)
      if (size + text.length + 1 > MAX_PATCH) break
      const kind = text.charAt(0)
      if (kind === '+' || kind === '-') {
        if (line === 0) line = Math.max(1, Number(newStart) + news)
        changed++
      }
      if (kind === '+') news++
      else if (kind === '-') olds++
      else if (kind !== '\\') {
        olds++
        news++
      }
      size += text.length + 1
      kept.push(text)
    }
    if (kept.length > 0) out.push(`@@ -${oldStart},${olds} +${newStart},${news} @@${printable(rest)}`, ...kept)
    if (kept.length < body.length) break
  }
  return { patch: out.length > 0 ? `${out.join('\n')}\n` : '', changed, line: Math.max(1, line) }
}

// ---------- reading the working copy ----------

const MAX_COUNTED = 200
const MAX_COUNT_BYTES = 1024 * 1024

// A path as git knows it: its folder's links followed, a link's own name kept.
async function realPath($: $, path: string): Promise<string> {
  const slash = path.lastIndexOf('/')
  const dir = slash > 0 ? path.slice(0, slash) : '/'
  const st = await $.fs.stat(dir, { resolve: true }).catch(() => null)
  return st?.realPath ? `${st.realPath === '/' ? '' : st.realPath}/${path.slice(slash + 1)}` : path
}

// An untracked file, which git gives no hunks for, as one hunk adding its
// first lines; `note` says why there is none.
async function newFilePatch($: $, path: string): Promise<{ patch: string; note: string | null }> {
  try {
    const st = await $.fs.stat(path)
    if (st.kind !== 'file') return { patch: '', note: 'Not a regular file.' }
    if (st.size === 0) return { patch: '', note: 'Empty file.' }
    const text = await $.fs.read(path, { offset: 0, length: MAX_NEW_BYTES })
    if (text.includes('\0')) return { patch: '', note: 'Binary file.' }
    const lines = text.split('\n')
    if (text.endsWith('\n')) lines.pop()
    const shown = lines.slice(0, MAX_NEW_LINES)
    return { patch: `@@ -0,0 +1,${shown.length} @@\n${shown.map(l => `+${l}`).join('\n')}\n`, note: null }
  } catch {
    return { patch: '', note: 'The file could not be read.' }
  }
}

// The lines of a new file, 'binary' for one holding a NUL, null when too big or unreadable.
async function countLines($: $, path: string, size: number): Promise<number | 'binary' | null> {
  if (size > MAX_COUNT_BYTES) return null
  if (size === 0) return 0
  try {
    const text = await $.fs.read(path)
    if (text.includes('\0')) return 'binary'
    return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  } catch {
    return null
  }
}

// Runs git with no program of the repository's settings: `core.fsmonitor` is off,
// and the commands below read no file's content, so no filter runs.
const GIT = ['git', '--no-optional-locks', '-c', 'core.fsmonitor=false']

// The files staged as added or deleted, which `vcs.diff` does not tell. One
// deleted but not staged is known by its absence.
async function addedAndDeleted($: $, root: string): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  if (vcsName !== 'git') return found
  const flags = ['--ita-visible-in-index', '--no-ext-diff', '--no-renames', '--diff-filter=AD', '--name-status', '-z']
  const argv = [...GIT, 'diff', '--cached', ...flags, 'HEAD']
  const ran = await $.process.run(argv, { cwd: root }).catch(() => null)
  if (ran?.exitCode !== 0) return found
  const parts = ran.stdout.split('\0')
  for (let i = 0; i + 1 < parts.length; i += 2) found.set(parts[i + 1] ?? '', parts[i] ?? '')
  return found
}

// Which of these files inside the repository git ignores. A file with no
// change is either committed or ignored, and only git tells the two apart.
const MAX_CHECKED = 200

async function ignoredAmong($: $, root: string, paths: string[]): Promise<string[]> {
  if (vcsName !== 'git' || paths.length === 0) return []
  const rels = paths.slice(0, MAX_CHECKED).map(p => relative(root, p))
  const argv = [...GIT, 'check-ignore', '-z', '--stdin']
  // Exits 1 when it ignores none of them.
  const ran = await $.process.run(argv, { cwd: root, stdin: rels.map(rel => `${rel}\0`).join('') }).catch(() => null)
  if (ran?.exitCode !== 0) return []
  const named = new Set(ran.stdout.split('\0').filter(Boolean))
  return paths.filter(p => named.has(relative(root, p))).sort()
}

// `edited`: the files Claude edited, to tell the ignored ones among them.
async function readSnapshot($: $, edited: string[]): Promise<Snapshot> {
  // The project root, which a shell `cd` into another repository does not move.
  const repo = await $.vcs.detect({ path: await $.session.root() }).catch(() => null)
  if (!repo) return EMPTY
  vcsName = repo.vcs
  const real = await $.fs.stat(repo.root, { resolve: true }).catch(() => null)
  const root = real?.realPath ?? repo.root
  const where = { root, branch: repo.branch, revision: repo.revision }

  const [diff, named] = await Promise.all([
    $.vcs.diff({ path: root, vcs: repo.vcs, base: 'head', isStatOnly: true }),
    addedAndDeleted($, root),
  ])
  if (diff.unknown !== undefined) {
    return { ...where, files: [], ignored: [], unknown: diff.unknown ?? 'not a git working copy' }
  }

  let counted = 0
  const counts: typeof lineCounts = new Map()
  const files = await Promise.all(
    diff.files.map(async (f): Promise<FileRow> => {
      const path = abs(root, f.path)
      const st = await $.fs.stat(path).catch(() => null)
      const version = st ? `${st.mtimeMs}:${st.size}` : 'gone'
      const row: FileRow = {
        path: f.path,
        renamedFrom: f.renamedFrom,
        added: f.added,
        removed: f.removed,
        isBinary: f.isBinary,
        status: 'M',
        version,
      }
      if (f.isUntracked) {
        row.status = '?'
        // git counts no lines for an untracked file: count small ones here,
        // again only once they change.
        if (f.added === 0 && !f.isBinary && st?.kind === 'file') {
          let known = lineCounts.get(path)
          if (known?.version !== version && counted++ < MAX_COUNTED) {
            known = { version, lines: await countLines($, path, st.size) }
          }
          if (known?.version === version) {
            counts.set(path, known)
            if (known.lines === 'binary') row.isBinary = true
            else if (known.lines !== null) row.added = known.lines
          }
        }
      } else if (f.renamedFrom) row.status = 'R'
      else if (named.get(f.path) === 'A') row.status = 'A'
      else if (named.get(f.path) === 'D' || !st) row.status = 'D'
      return row
    }),
  )
  lineCounts = counts
  files.sort((a, b) => a.path.localeCompare(b.path))

  const changed = new Set(files.map(f => abs(root, f.path)))
  const ignored = await ignoredAmong($, root, edited.filter(p => isInside(root, p) && !changed.has(p)))

  return { ...where, files, ignored, unknown: null }
}

// Read the working copy and keep it, forgetting the marks of files with no changes left.
async function takeSnapshot($: $): Promise<Snapshot> {
  // Read first: an edit noted while git runs may not be in its answer.
  const before = await read($, touched)
  const snap = await readSnapshot($, Object.keys(before))
  // Written only when it differs: the timer's refreshes then draw nothing.
  if (JSON.stringify(await read($, snapshot)) !== JSON.stringify(snap)) await update($, snapshot, () => snap)

  if (snap.root && snap.unknown === null) {
    const changed = signatures(snap)
    const isGone = (path: string) => isInside(snap.root, path) && !changed.has(path) && !snap.ignored.includes(path)
    if (Object.keys(before).some(isGone)) {
      await update($, touched, all =>
        Object.fromEntries(
          Object.entries(all).filter(([path, t]) => !isGone(path) || before[path]?.edits !== t.edits),
        ),
      )
    }
    if (Object.keys(await read($, reviewed)).some(isGone)) {
      await update($, reviewed, all => Object.fromEntries(Object.entries(all).filter(([path]) => !isGone(path))))
    }
  }
  return snap
}

// Refresh now; calls that land while one runs fold into one more run.
function refreshNow($: $): Promise<Snapshot> {
  if (running) {
    isDirty = true
    return running
  }
  running = (async () => {
    try {
      let snap: Snapshot
      do {
        isDirty = false
        snap = await takeSnapshot($)
        await afterRefresh($, snap)
      } while (isDirty)
      return snap
    } finally {
      // In the same step as the check above, so no call falls between them.
      running = null
    }
  })()
  return running
}

function refreshQuietly($: $) {
  void refreshNow($).catch(err => $.ui.log(`${P}: refresh failed: ${String(err)}`, { to: 'debug' }))
}

// Refresh shortly, once for a burst of tool calls.
function refreshSoon($: $) {
  pending?.cancel()
  pending = $.clock.after(250, () => {
    pending = null
    refreshQuietly($)
  })
}

async function afterRefresh($: $, snap: Snapshot) {
  // Unasked only as a sidebar: above the prompt it would push the chat away.
  if (options.autoOpen && canDock && !(await read($, autoOpened))) {
    const outside = outsideRepo(snap, await read($, touched)).length
    if (snap.files.length + outside > 0) {
      await update($, autoOpened, () => true)
      void openPane($).catch(() => undefined)
    }
  }

  // Keep an open diff in step with its file, unless the person has left it
  // since: the stored diff may not say so yet.
  const shown = await read($, detail)
  const isStillWanted = wanted === undefined || wanted === shown?.path
  if (shown && isStillWanted && isInside(snap.root, shown.path) && signatures(snap).get(shown.path) !== (shown.version ?? undefined)) {
    await loadDiff($, shown.path).catch(() => false)
  }
}

async function readDiff($: $, path: string): Promise<Detail> {
  const snap = await read($, snapshot)
  const root = snap.root
  const none = { path, patch: '', version: null, line: 1 }
  if (!isInside(root, path)) return { ...none, note: 'Outside the repository: no diff to show.' }
  if (snap.ignored.includes(path)) return { ...none, note: 'Ignored by git: no diff to show.' }

  const rel = relative(root, path)
  const row = snap.files.find(f => f.path === rel)
  const at = { ...none, version: row?.version ?? null }
  // With its old path too, or git shows a renamed file as all new.
  const paths = row?.renamedFrom ? [rel, row.renamedFrom] : [rel]
  const diff = await $.vcs.diff({ path: root, vcs: vcsName, base: 'head', paths })
  if (diff.unknown !== undefined) return { ...at, note: diff.unknown ?? 'No diff.' }
  const file = diff.files.find(f => f.path === rel)
  if (!file) return { ...at, note: 'No longer changed.' }
  if (file.isBinary) return { ...at, note: 'Binary file.' }

  let raw = file.patch ?? ''
  if (!raw && file.isUntracked) {
    const made = await newFilePatch($, path)
    if (made.note) return { ...at, note: made.note }
    raw = made.patch
  }
  const { patch, changed, line } = fitPatch(raw)
  // git's counts where it has them, else those of the row.
  const all = file.added + file.removed || (row ? row.added + row.removed : 0)
  let note: string | null = null
  if (!patch) note = all > 0 ? 'This diff is too large to show.' : 'No line changes (mode only).'
  else if (changed < all) note = `First ${changed} of ${all} changed lines; o opens the whole file.`
  else if (file.isUntracked && all === 0) note = 'Start of a large file; o opens all of it.'
  return { ...at, patch, line, note }
}

// Resolves whether this diff is the one now shown.
async function loadDiff($: $, path: string): Promise<boolean> {
  const ask = ++detailAsk
  const next = await readDiff($, path)
  if (ask !== detailAsk) return false
  await update($, detail, () => next)
  return true
}

async function showDiff($: $, path: string) {
  wanted = path
  if (await loadDiff($, path)) await $.ui.scroll({ in: PANE, to: 'start' }).catch(() => undefined)
}

async function showList($: $) {
  wanted = null
  detailAsk++
  await update($, detail, () => null)
}

// Transparent, so the terminal's own background shows and the pane reads as
// part of the transcript; a narrow dock leaves the chat its room.
function openPane($: $) {
  return $.ui.open({ id: PANE, title: TITLE, backgroundColor: 'transparent', columns: 48 })
}

// ---------- the editor ----------

// How an editor is told the line to open at; one not known gets the file alone.
function editorArgs(name: string, path: string, line: number): string[] {
  if (/^(code|code-insiders|codium|cursor|windsurf)$/.test(name)) return ['--goto', `${path}:${line}`]
  if (/^(subl|zed|hx|helix)$/.test(name)) return [`${path}:${line}`]
  if (/^(vi|vim|nvim|view|gvim|mvim|nano|pico|emacs|emacsclient|micro|kak|joe|mg|ne)$/.test(name)) return [`+${line}`, path]
  return [path]
}

// Opens the file in the person's editor ($VISUAL, then $EDITOR, else vim) in
// this terminal; Claude Code draws again once it exits. An interactive shell
// runs it, so an alias (vim=nvim) holds and a value with flags (`code -w`)
// is split as the shell splits it.
async function openInEditor($: $, path: string, line: number) {
  const visual = await $.env.get('VISUAL').catch(() => undefined)
  const fallback = await $.env.get('EDITOR').catch(() => undefined)
  const editor = visual?.trim() || fallback?.trim() || 'vim'
  const words = editor.split(/\s+/)
  const name = (words[0] ?? 'vim').replace(/^.*\//, '')
  const args = editorArgs(name, path, line)
  const shell = (await $.env.get('SHELL').catch(() => undefined)) ?? ''
  const argv = /\/(zsh|bash)$/.test(shell) ? [shell, '-ic', `${editor} "$@"`, name, ...args] : [...words, ...args]
  try {
    const ran = await $.process.run(argv, { terminal: true })
    if (ran.exitCode === 127) $.ui.toast(`${name} was not found: set $VISUAL or $EDITOR.`)
  } catch (err) {
    $.ui.toast(`Could not open ${name}: ${String(err)}`)
  }
  refreshQuietly($)
}

// While the pane is shown, look again every few seconds, so the person's own
// edits show without waiting for a turn. One stat-only diff a time.
async function tick($: $) {
  if (running) return
  const panes = await $.ui.panes().catch(() => [])
  if (panes.some(p => p.id === PANE && p.isShown)) refreshQuietly($)
}

// ---------- session figures ----------

type Measured = {
  context: SessionContextUsage
  rateLimits: readonly SessionRateLimit[]
  cost?: SessionCost
  promptCache?: SessionPromptCache
}

let cacheTimer: { cancel: () => void } | null = null
// The window the conversation is compacted at, which can be smaller than the
// model's, and the model it was read for.
let compactWindow: { key: string; tokens: number } | null = null

async function windowOf($: $, model: string | null, window: number): Promise<number> {
  const key = `${model}:${window}`
  if (compactWindow?.key !== key) {
    // `summary` counts locally: no request is sent.
    const full = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
    const tokens = full?.context.breakdown?.rawMaxTokens
    if (!tokens) return window
    compactWindow = { key, tokens }
  }
  return compactWindow.tokens
}

async function noteUsage($: $, m: Measured) {
  const model = await $.session.model().catch(() => null)
  const window = await windowOf($, model, m.context.window)
  const tokens = m.context.tokens ?? null

  // Nothing tells that the cache expired: look again when it is due.
  cacheTimer?.cancel()
  cacheTimer = null
  const expiresAt = m.promptCache?.isWarm ? m.promptCache.expiresAt : undefined
  if (expiresAt !== undefined) {
    const left = expiresAt - (await $.clock.now())
    cacheTimer = $.clock.after(Math.max(0, left) + 1_000, () => readUsage($))
  }

  await update($, usage, () => ({
    model,
    contextPercent: tokens === null ? null : (tokens / window) * 100,
    contextTokens: tokens,
    contextWindow: window,
    limits: m.rateLimits.map(l => ({ kind: l.kind, percent: l.percentUsed })),
    usd: m.cost?.usd ?? null,
    isCacheWarm: m.promptCache?.isWarm ?? null,
    cacheTtl: m.promptCache?.ttl ?? null,
  }))
}

function readUsage($: $) {
  void $.session
    .usage()
    .then(u => noteUsage($, u))
    .catch(() => undefined)
}

// claude-opus-5-5 → Opus 5.5; claude-sonnet-5-6[1m] → Sonnet 5.6 1M;
// claude-opus-5-6@20261001 (Vertex) → Opus 5.6; anything else as given.
function modelName(id: string): string {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:[-@]\d{8})?(\[1m\])?$/.exec(id)
  if (!m) return id
  const [, family = '', major, minor, isLong] = m
  return `${family.charAt(0).toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}${isLong ? ' 1M' : ''}`
}

const LIMIT_NAMES: Record<string, string> = { five_hour: '5h', seven_day: '7d' }

function kTokens(n: number): string {
  const k = Math.round(n / 1000)
  return k >= 1000 ? `${(n / 1_000_000).toFixed(1)}M` : `${k}k`
}

// Grey until it matters, then a muted yellow and red that read on dark and
// light. No `dimColor` beside them: the terminal draws that as one flat grey.
const levelColor = (pct: number) => (pct >= 80 ? '#b5656b' : pct >= 50 ? '#a68f56' : 'inactive')

const BAR_CELLS = 16
const DOTS = '⣿'

// ---------- asking Claude about a file ----------

// Put a prompt in the input box without sending it; a draft already there is kept.
async function ask($: $, text: string) {
  const box = await $.prompt.read().catch(() => ({ text: '' }))
  const isEmpty = box.text.trim() === ''
  await $.prompt.fill({ text: isEmpty ? text : ` ${text}`, mode: isEmpty ? 'replace' : 'append' })
  $.ui.toast('Prompt filled: edit it or press Enter to send.')
}

// ---------- options ----------

let options = { autoOpen: true, nudgeFiles: 8, refreshSeconds: 5 }

// ---------- hooks ----------

export const register: Register = (on, opts) => {
  options = {
    autoOpen: opts.autoOpen !== false,
    nudgeFiles: typeof opts.nudgeFiles === 'number' ? opts.nudgeFiles : 8,
    refreshSeconds: typeof opts.refreshSeconds === 'number' ? opts.refreshSeconds : 5,
  }

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'changed-files',
      description: 'Show or hide the sidebar of changed files',
    })
    const started = await next(e)
    readUsage($)
    // A pane left open across a reload takes this version's look.
    const panes = await $.ui.panes().catch(() => [])
    if (panes.some(p => p.id === PANE)) void openPane($).catch(() => undefined)
    refreshSoon($)
    ticker?.cancel()
    ticker = null
    if (options.refreshSeconds > 0) {
      ticker = $.clock.every(Math.max(1, options.refreshSeconds) * 1000, () => {
        void tick($).catch(() => undefined)
      })
    }
    return started
  })

  on('command.run', { command: 'changed-files' }, async $ => {
    const panes = await $.ui.panes()
    const pane = panes.find(p => p.id === PANE)
    if (pane?.isShown) {
      await $.ui.close({ id: PANE })
      return { text: 'Changed files sidebar closed.' }
    }
    await update($, autoOpened, () => true)
    await openPane($)
    refreshQuietly($)
    return { text: 'Changed files sidebar opened.' }
  })

  on('session.measure', async ($, e, next) => {
    await noteUsage($, e).catch(() => undefined)
    return next(e)
  })

  // Note the files Claude edits, then refresh after anything that may change files.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError === true) {
      if (e.tool === 'Bash') refreshSoon($)
      return ran
    }

    let path: string | undefined
    if (e.tool === 'Edit' || e.tool === 'Write') path = e.file_path
    else if (e.tool === 'NotebookEdit') path = e.notebook_path

    try {
      if (path) {
        const file = await realPath($, path)
        const n = await read($, turn)
        await update($, touched, all => ({ ...all, [file]: { turn: n, edits: (all[file]?.edits ?? 0) + 1 } }))
      }
      if (path || e.tool === 'Bash') refreshSoon($)
    } catch (err) {
      $.ui.log(`${P}: could not note ${e.tool}: ${String(err)}`, { to: 'debug' })
    }

    return ran
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    await update($, turn, n => n + 1)
    // Not awaited: the model's first request would wait for git. Through
    // `refreshNow`, so a refresh already running cannot overwrite this one.
    turnStart = refreshNow($).then(signatures, () => null)
    readUsage($)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined) return done

    // A turn's end is not held up by git failing.
    const snap = await refreshNow($).catch(err => {
      $.ui.log(`${P}: refresh failed: ${String(err)}`, { to: 'debug' })
      return null
    })
    const before = await turnStart
    turnStart = null
    if (!snap) return done
    const n = await read($, turn)
    const edits = await read($, touched)

    if (before) {
      const now = signatures(snap)
      const changed = new Set<string>()
      for (const [path, s] of now) if (before.get(path) !== s) changed.add(path)
      for (const [path, t] of Object.entries(edits)) if (t.turn === n) changed.add(path)
      // A turn that changed nothing keeps the markers of the one before.
      if (changed.size > 0) await update($, lastTurn, () => [...changed])
    }

    const count = snap.files.length
    if (options.nudgeFiles > 0) {
      if (count < options.nudgeFiles) isNudged = false
      else if (!isNudged) {
        isNudged = true
        $.ui.toast(`${plural(count, 'uncommitted file')} — a good moment to commit?`, { timeoutMs: 6000 })
      }
    }

    return done
  })

  // Drawn from the start, so it tells the layout before a pane is open.
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    canDock = e.surface !== 'terminal' || e.viewport?.isFullscreen === true
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Code } = $.ui.resolve(e)
    const snap = await read($, snapshot)
    const edits = await read($, touched)
    const recent = new Set(await read($, lastTurn))
    const shown = await read($, detail)
    const seen = await read($, reviewed)
    const root = snap.root
    const isReviewed = (f: FileRow) => seen[abs(root ?? '', f.path)] === f.version

    // ----- one file's diff -----
    if (shown) {
      const row = root ? snap.files.find(f => abs(root, f.path) === shown.path) : undefined
      const name = oneLine(relative(root, shown.path))
      const order = pathsInOrder(snap, edits)
      const at = order.indexOf(shown.path)
      const go = (step: number) => {
        const to = order[(at + step + order.length) % order.length]
        return to === undefined ? showList($) : showDiff($, to)
      }
      const isDone = row !== undefined && isReviewed(row)
      const toggleReviewed = (f: FileRow) =>
        update($, reviewed, all => {
          const { [shown.path]: was, ...others } = all
          return was === f.version ? others : { ...others, [shown.path]: f.version }
        })
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column">
            <Box flexDirection="row" gap={2}>
              <Button key="back" hotkey="b" plain autoFocus onPress={() => showList($)}>
                back
              </Button>
              {order.length > 1 && (
                <Button key="previous" hotkey="p" plain onPress={() => go(at < 0 ? 0 : -1)}>
                  prev
                </Button>
              )}
              {order.length > 1 && (
                <Button key="next" hotkey="n" plain onPress={() => go(1)}>
                  next
                </Button>
              )}
              {at >= 0 && (
                <Text dimColor>
                  {at + 1}/{order.length}
                </Text>
              )}
            </Box>
            <Box flexDirection="row" gap={2}>
              {row && (
                <Button key="reviewed" hotkey="v" plain onPress={() => toggleReviewed(row)}>
                  {isDone ? 'unmark' : 'reviewed'}
                </Button>
              )}
              {e.surface === 'terminal' && row?.status !== 'D' && (
                <Button
                  key="editor"
                  hotkey="o"
                  plain
                  onPress={() => {
                    void openInEditor($, shown.path, shown.line)
                  }}
                >
                  edit
                </Button>
              )}
              <Button key="reload-diff" hotkey="r" plain dimColor onPress={() => showDiff($, shown.path)}>
                reload
              </Button>
            </Box>
            <Box flexDirection="row" gap={2}>
              <Button
                key="ask-review"
                hotkey="a"
                plain
                onPress={() => ask($, `Review the uncommitted changes in ${name}: anything wrong, risky or missing?`)}
              >
                ask to review
              </Button>
              <Button
                key="ask-explain"
                hotkey="e"
                plain
                onPress={() => ask($, `Explain what changed in ${name} and why.`)}
              >
                explain
              </Button>
            </Box>
          </Box>
          <Box flexDirection="row" gap={1}>
            <Text bold wrap="truncate-start">
              {name}
            </Text>
            {isDone && <Text color="success">✓</Text>}
            {row && row.added > 0 && <Text color="success">+{row.added}</Text>}
            {row && row.removed > 0 && <Text color="error">−{row.removed}</Text>}
          </Box>
          {shown.note && <Text dimColor>{oneLine(shown.note)}</Text>}
          {shown.patch && <Code format="diff" source={shown.patch} path={oneLine(shown.path)} />}
        </Box>
      )
    }

    // ----- the list -----
    const outside = outsideRepo(snap, edits)
    const plus = snap.files.reduce((s, f) => s + f.added, 0)
    const minus = snap.files.reduce((s, f) => s + f.removed, 0)
    const total = snap.files.length + outside.length

    const done = snap.files.filter(isReviewed).length

    const statusColor = (s: FileStatus) =>
      s === '?' || s === 'A' ? 'success' : s === 'D' ? 'error' : s === 'R' ? 'suggestion' : 'warning'

    // Counts after the name, as Claude Code's own rows read; zeros left out.
    const counts = (f: FileRow) => {
      if (f.isBinary) return [<Text dimColor> bin</Text>]
      if (f.added + f.removed === 0) return f.status === '?' ? [<Text dimColor> new</Text>] : []
      return [
        ...(f.added > 0 ? [<Text color="success"> +{f.added}</Text>] : []),
        ...(f.removed > 0 ? [<Text color="error"> −{f.removed}</Text>] : []),
      ]
    }

    const marks = (path: string) => [
      ...(edits[path] ? [<Text color="claude"> ✎{edits[path].edits > 1 ? edits[path].edits : ''}</Text>] : []),
      ...(recent.has(path) ? [<Text color="warning"> ●</Text>] : []),
    ]

    const u = await read($, usage)
    const pct = u.contextPercent === null ? null : Math.max(0, Math.min(100, Math.round(u.contextPercent)))
    const filled = Math.round(((pct ?? 0) / 100) * BAR_CELLS)
    const extras = [
      ...u.limits.map(l => `${LIMIT_NAMES[l.kind] ?? l.kind} ${Math.round(l.percent)}%`),
      ...(u.usd !== null ? [`$${u.usd.toFixed(2)}`] : []),
      ...(u.isCacheWarm !== null ? [`cache ${u.isCacheWarm ? 'warm' : 'cold'}${u.cacheTtl ? ` ${u.cacheTtl}` : ''}`] : []),
    ]

    const session = (
      <Box key="session" flexDirection="column" marginTop={1}>
        {(snap.branch || snap.revision || u.model) && (
          <Text>
            {(snap.branch || snap.revision) && <Text color="suggestion">⎇ {snap.branch ?? 'detached'}</Text>}
            {snap.revision && <Text dimColor> {snap.revision.slice(0, 7)}</Text>}
            {u.model && (
              <Text dimColor>
                {snap.branch || snap.revision ? ' · ' : ''}
                {modelName(u.model)}
              </Text>
            )}
          </Text>
        )}
        {pct !== null && (
          <Box flexDirection="row" gap={1}>
            <Text dimColor>ctx</Text>
            <Text>
              <Text color={levelColor(pct)}>{DOTS.repeat(filled)}</Text>
              <Text color="subtle">{DOTS.repeat(BAR_CELLS - filled)}</Text>
            </Text>
            <Text color={levelColor(pct)}>{pct}%</Text>
            {u.contextTokens !== null && u.contextWindow !== null && (
              <Text dimColor>
                {kTokens(u.contextTokens)}/{kTokens(u.contextWindow)}
              </Text>
            )}
          </Box>
        )}
        {extras.length > 0 && <Text dimColor>{extras.join(' · ')}</Text>}
      </Box>
    )

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text bold>Changed files</Text>
          {total > 0 && <Text dimColor>{plural(total, 'file')}</Text>}
          {plus > 0 && <Text color="success">+{plus}</Text>}
          {minus > 0 && <Text color="error">−{minus}</Text>}
          {done > 0 && (
            <Text dimColor>
              ✓{done}/{snap.files.length}
            </Text>
          )}
        </Box>
        {e.surface === 'terminal' && e.viewport?.isFullscreen === false && (
          <Text dimColor>Run /tui fullscreen to dock this beside the chat.</Text>
        )}
        {snap.unknown && <Text color="warning">git: {oneLine(snap.unknown)}</Text>}
        {!root && !snap.unknown && outside.length === 0 && (
          <Text dimColor>Not in a git repository. Files Claude edits will show here.</Text>
        )}
        {root && total === 0 && !snap.unknown && <Text dimColor>The working tree is clean.</Text>}

        {byFolder(snap.files).map(([dir, rows]) => (
          <Box key={`dir:${dir}`} flexDirection="column" marginTop={1}>
            <Text dimColor wrap="truncate-start">
              {dir === '' ? './' : `${oneLine(dir)}/`}
            </Text>
            {rows.map(f => {
              const path = abs(root ?? '', f.path)
              const base = oneLine(f.path.slice(f.path.lastIndexOf('/') + 1))
              return (
                <Button key={f.path} plain onPress={() => showDiff($, path)}>
                  <Text color={statusColor(f.status)}>{f.status}</Text> <Text dimColor={isReviewed(f)}>{base}</Text>
                  {isReviewed(f) && <Text color="success"> ✓</Text>}
                  {f.renamedFrom && <Text dimColor> ← {oneLine(f.renamedFrom)}</Text>}
                  {counts(f)}
                  {marks(path)}
                </Button>
              )
            })}
          </Box>
        ))}

        {outside.length > 0 && (
          <Box key="outside" flexDirection="column" marginTop={1}>
            <Text dimColor>
              {!root
                ? 'Edited by Claude'
                : snap.ignored.length === 0
                  ? 'Outside the repository'
                  : outside.length === snap.ignored.length
                    ? 'Ignored by git'
                    : 'Outside the repository or ignored'}
            </Text>
            {outside.map(path => (
              <Button key={path} plain dimColor onPress={() => showDiff($, path)}>
                {oneLine(path)}
                {marks(path)}
              </Button>
            ))}
          </Box>
        )}

        {snap.files.length > 0 && (
          <Box flexDirection="row" marginTop={1} gap={2}>
            <Button
              key="ask-review-all"
              hotkey="a"
              plain
              onPress={() => ask($, 'Review all uncommitted changes in this repository: anything wrong, risky or missing?')}
            >
              review all
            </Button>
            <Button
              key="ask-commit"
              hotkey="c"
              plain
              onPress={() =>
                ask($, "Draft a commit message for the uncommitted changes, in this repository's style. Do not commit yet.")
              }
            >
              draft commit
            </Button>
          </Box>
        )}
        <Box flexDirection="row" marginTop={snap.files.length > 0 ? 0 : 1} gap={2}>
          <Button key="refresh" hotkey="r" plain dimColor onPress={() => refreshNow($)}>
            refresh
          </Button>
          {total > 0 && (
            <Text dimColor>
              <Text color="claude">✎</Text> Claude <Text color="warning">●</Text> last turn
            </Text>
          )}
        </Box>
        {session}
      </Box>
    )
  })
}
