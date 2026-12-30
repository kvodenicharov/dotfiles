import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const ROOT = '/repo'

const PANE = {
  plugin: 'changed-files',
  component: 'Pane',
  requestId: 'changed-files',
  surface: 'terminal',
  props: {
    title: 'Changed files',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

type Change = {
  path: string
  added?: number
  removed?: number
  isUntracked?: boolean
  patch?: string
  text?: string
  mtime?: number
  // As `git diff --name-status` has it.
  named?: 'A' | 'D'
}

type World = {
  files: Change[]
  toasts: string[]
  filled: string[]
  opened: number
  ran: { argv: readonly string[]; terminal?: true }[]
  reads: number
  gate: Promise<void> | null
  usage: Record<string, unknown>
  env: Record<string, string>
  isShown: boolean
  // Repository paths git ignores.
  ignored: string[]
  model: string
  isRepo: boolean
  isGitBroken: boolean
}

// The engine beneath the plugin: a git repository at /repo, reached through
// the link /link too, whose changes the test sets.
function engine(on: On, files: Change[] = []) {
  const w: World = {
    files,
    toasts: [],
    filled: [],
    opened: 0,
    ran: [],
    reads: 0,
    gate: null,
    usage: { startedAt: 0, context: { window: 1_000_000 }, rateLimits: [] },
    env: { SHELL: '/bin/zsh' },
    isShown: false,
    ignored: [],
    model: 'claude-opus-5-5',
    isRepo: true,
    isGitBroken: false,
  }
  const clock = mock.clock(on)
  const at = (path: string) => w.files.find(f => `${ROOT}/${f.path}` === path)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/elsewhere' }))
  on('session.root', () => ({ value: ROOT }))
  on('session.model', () => ({ value: w.model }))
  on('session.usage', (_, e) => ({
    value: (e.breakdown
      ? { ...w.usage, context: { ...(w.usage.context as object), breakdown: { rawMaxTokens: 400_000 } } }
      : w.usage) as never,
  }))
  on('command.register', () => ({ value: { command: 'changed-files' } }))
  on('env.get', (_, e) => ({ value: w.env[e.name] }))
  on('ui.open', () => (w.opened++, { value: { isPlaced: true } }))
  on('ui.panes', () => ({
    value: (w.isShown ? [{ id: 'changed-files', title: 'Changed files', isShown: true, isFocused: false, isPlaced: true }] : []) as never,
  }))
  on('ui.scroll', () => ({}))
  on('ui.toast', (_, e) => (w.toasts.push(e.text ?? ''), { value: undefined }))
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } as never }))
  on('prompt.fill', (_, e) => (w.filled.push(e.text), { isFilled: true } as never))
  on('fs.stat', (_, e) => {
    const f = at(e.path)
    if (f?.named === 'D') throw new Error('ENOENT')
    const isDir = !f
    return {
      value: {
        kind: isDir ? 'dir' : 'file',
        size: f?.text?.length ?? 4,
        mtimeMs: f?.mtime ?? 0,
        isLink: false,
        realPath: e.path.replace(/^\/link/, ROOT),
      } as never,
    }
  })
  on('fs.read', (_, e) => {
    w.reads++
    return { value: (at(e.path)?.text ?? 'a\nb\n').slice(0, e.length) }
  })
  on('process.run', (_, e) => {
    w.ran.push({ argv: e.argv, terminal: e.init?.terminal })
    if (e.argv.includes('check-ignore')) {
      // As git does: -z is refused without --stdin.
      if (!e.argv.includes('--stdin')) return { value: { exitCode: 128, stdout: '', stderr: 'fatal' } as never }
      const hit = (e.init?.stdin ?? '').split('\0').filter(p => w.ignored.includes(p))
      return { value: { exitCode: hit.length > 0 ? 0 : 1, stdout: hit.map(p => `${p}\0`).join(''), stderr: '' } as never }
    }
    const stdout = w.files.flatMap(f => (f.named ? [f.named, f.path] : [])).map(x => `${x}\0`).join('')
    return { value: { exitCode: 0, stdout, stderr: '' } as never }
  })
  on('vcs.detect', (_, e) => {
    if (e.path !== ROOT || !w.isRepo) return null
    return { vcs: 'git', root: ROOT, mainRoot: null, revision: 'abc', branch: 'main', defaultBranch: 'main', remote: null }
  })
  on('vcs.diff', async (_, e) => {
    if (w.isGitBroken) throw new Error('git is gone')
    const files = w.files
      .filter(c => !e.paths || e.paths.includes(c.path))
      .map(c => ({
        path: c.path,
        renamedFrom: null,
        added: c.added ?? 0,
        removed: c.removed ?? 0,
        isBinary: false,
        isUntracked: c.isUntracked ?? false,
        ...(!e.isStatOnly && c.patch !== undefined && { patch: c.patch }),
      }))
    if (e.isStatOnly && w.gate) await w.gate
    return { base: 'HEAD', files }
  })
  on('tool.call', () => ({ result: {} }))
  on('turn.start', () => ({ turnId: 't1' }))
  on('turn.complete', () => ({ text: '' }))
  return { w, clock }
}

const start = ($: any) => $.session.start({ cwd: ROOT, surface: 'terminal', isInteractive: true })
const edit = ($: any, path: string) => $.tool.call({ tool: 'Edit', file_path: path, old_string: 'a', new_string: 'b' })
const done = { turnId: 't1', answer: '', durationMs: 1, isAborted: false, text: '', reason: 'answer' } as const

// Lets work the plugin left running go on, as the time a model takes does.
async function settle($: any) {
  for (let i = 0; i < 40; i++) await $.vcs.detect({ path: ROOT })
}

// One turn, `during` run between its start and its end.
async function turn($: any, during?: () => unknown) {
  await $.turn.start({ text: 'go', turnId: 't1' })
  await settle($)
  await during?.()
  await $.turn.complete(done)
}

const APP: Change = { path: 'src/app.ts', added: 3, removed: 1, patch: '@@ -1 +1,3 @@\n-a\n+b\n+c\n+d\n' }

test('a turn lists the changed files, marks Claude edits and the last turn, shows a diff', async ($, on) => {
  const readme: Change = { path: 'README.md', added: 1 }
  const { w } = engine(on, [readme])
  await start($)
  await turn($, async () => {
    w.files = [readme, APP, { path: 'notes.txt', isUntracked: true, text: 'a\nb\n' }]
    await edit($, `${ROOT}/src/app.ts`)
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /^3 files$/ }))?.text).toBe('3 files')
    // 1 + 3 tracked, plus the 2 lines of the new notes.txt
    expect((await ui.find({ type: 'Text', text: /^\+\d+$/ }))?.text).toBe('+6')
    expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).toBe('M app.ts +3 −1 ✎ ●')
    expect((await ui.find({ type: 'Button', key: 'README.md' }))?.text).toBe('M README.md +1')
    expect((await ui.find({ type: 'Button', key: 'notes.txt' }))?.text).toBe('? notes.txt +2 ●')

    await ui.press({ key: 'src/app.ts' })
    expect((await ui.find({ type: 'Code' }))?.text).toContain('+b')
    await ui.press({ key: 'back' })
    await ui.press({ key: 'notes.txt' })
    expect((await ui.find({ type: 'Code' }))?.text).toContain('+a')
    await ui.press({ key: 'back' })
    await ui.unmount()
  }
})

test('a clean tree says so', async ($, on) => {
  engine(on)
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /working tree is clean/ })).toBeTruthy()
})

test('added and deleted files have their own letters', async ($, on) => {
  engine(on, [
    { path: 'new.ts', added: 2, named: 'A' },
    { path: 'old.ts', removed: 2, named: 'D' },
  ])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Button', key: 'new.ts' }))?.text).toMatch(/^A new\.ts/)
  expect((await ui.find({ type: 'Button', key: 'old.ts' }))?.text).toMatch(/^D old\.ts/)
  await ui.press({ key: 'old.ts' })
  expect(await ui.find({ type: 'Button', key: 'editor' })).toBeFalsy()
})

test('control characters in a diff or a name do not blank the pane', async ($, on) => {
  engine(on, [
    { path: 'log.txt', isUntracked: true, text: 'a\x1b[31mred\r\n' },
    { path: 'odd\x07.txt', added: 1, patch: '@@ -0,0 +1 @@\n+\x9bx\n' },
  ])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'log.txt' })
  expect((await ui.find({ type: 'Code' }))?.text).toContain('+a␛[31mred\n')
  await ui.press({ key: 'next' })
  expect((await ui.find({ type: 'Code' }))?.text).toContain('+\ufffdx')
})

test('long diffs show their start and say how much', async ($, on) => {
  engine(on, [
    { path: 'big.txt', isUntracked: true, text: `${'x'.repeat(99)}\n`.repeat(1000) },
    { path: 'huge.txt', isUntracked: true, text: 'x\n'.repeat(600_000) },
    // As the engine cuts one: the header counts more lines than follow.
    { path: 'tracked.ts', added: 900, patch: '@@ -5,2 +5,902 @@ fn\n k\n+a\n+b\n' },
    { path: 'wide.js', added: 200, patch: `@@ -0,0 +1,200 @@\n${`+${'y'.repeat(5000)}\n`.repeat(200)}` },
  ])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)

  await ui.press({ key: 'big.txt' })
  expect((await ui.find({ type: 'Code' }))?.text).toMatch(/^@@ -0,0 \+1,400 @@/)
  expect(await ui.find({ type: 'Text', text: /First 400 of 1000 changed lines/ })).toBeTruthy()
  await ui.press({ key: 'next' })
  expect((await ui.find({ type: 'Code' }))?.text).toMatch(/^@@ -0,0 \+1,400 @@/)
  expect(await ui.find({ type: 'Text', text: /Start of a large file/ })).toBeTruthy()
  await ui.press({ key: 'next' })
  expect((await ui.find({ type: 'Code' }))?.text).toBe('@@ -5,1 +5,3 @@ fn\n k\n+a\n+b\n')
  expect(await ui.find({ type: 'Text', text: /First 2 of 900/ })).toBeTruthy()
  await ui.press({ key: 'next' })
  expect((await ui.find({ type: 'Code' }))?.text).toMatch(/^@@ -0,0 \+1,79 @@/)
})

test('Claude\'s edits are counted, and forgotten once committed', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  await turn($, async () => {
    await edit($, `${ROOT}/src/app.ts`)
    await edit($, `${ROOT}/src/app.ts`)
    // Through a link: the same file, not one outside.
    await edit($, '/link/src/app.ts')
  })
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).toContain('✎3')
  expect(await ui.find({ type: 'Text', text: /Outside the repository/ })).toBeFalsy()

  await turn($, () => (w.files = []))
  await turn($, () => (w.files = [{ ...APP, mtime: 9 }]))
  expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).toBe('M app.ts +3 −1 ●')
})

test('a change of the same size counts as changed in the last turn', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  await turn($, () => (w.files = [{ ...APP, mtime: 5 }]))
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).toContain('●')
})

test('a refresh asked for while one runs is not lost', async ($, on) => {
  const { w } = engine(on, [])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  let open = () => {}
  w.gate = new Promise<void>(r => (open = r))
  const first = ui.press({ key: 'refresh' })
  await Promise.resolve()
  const end = $.turn.complete(done)
  w.files = [APP]
  w.gate = null
  open()
  await Promise.all([first, end])
  expect(await ui.find({ type: 'Button', key: 'src/app.ts' })).toBeTruthy()
})

test('the start of a turn does not wait for git', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  let open = () => {}
  w.gate = new Promise<void>(r => (open = r))
  let hasStarted = false
  const starting = $.turn.start({ text: 'go', turnId: 't1' }).then(() => (hasStarted = true))
  await settle($)
  const wasFree = hasStarted
  w.gate = null
  open()
  await starting
  expect(wasFree).toBe(true)
})

test('an open diff follows its file', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'src/app.ts' })
  await turn($, () => (w.files = [{ ...APP, mtime: 7, patch: '@@ -1 +1 @@\n-a\n+later\n' }]))
  expect((await ui.find({ type: 'Code' }))?.text).toContain('+later')
  await turn($, () => (w.files = []))
  expect(await ui.find({ type: 'Text', text: /No longer changed/ })).toBeTruthy()
})

test('an untracked file is read again only once it changes', async ($, on) => {
  const { w } = engine(on, [{ path: 'n.txt', isUntracked: true, text: 'a\n' }])
  await start($)
  await turn($)
  const before = w.reads
  await turn($)
  await turn($)
  expect(w.reads).toBe(before)
  await turn($, () => (w.files = [{ path: 'n.txt', isUntracked: true, text: 'a\nb\nc\n', mtime: 3 }]))
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Button', key: 'n.txt' }))?.text).toContain('+3')
})

test('reviewed marks hold until the file changes', async ($, on) => {
  const { w } = engine(on, [APP, { path: 'z.ts', added: 1 }])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'src/app.ts' })
  await ui.press({ key: 'reviewed' })
  await ui.press({ key: 'back' })
  expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).toContain('✓')
  expect((await ui.find({ type: 'Text', text: /^✓1\/2$/ }))?.text).toBe('✓1/2')
  await turn($, () => (w.files = [{ ...APP, mtime: 8 }]))
  expect((await ui.find({ type: 'Button', key: 'src/app.ts' }))?.text).not.toContain('✓')
})

test('next and previous walk the list as drawn and wrap', async ($, on) => {
  engine(on, [{ path: 'src/a.ts', added: 1 }, { path: 'z.ts', added: 1 }, { path: 'src/b.ts', added: 1 }])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'z.ts' }) // the root folder is drawn first
  expect(await ui.find({ type: 'Text', text: '1/3' })).toBeTruthy()
  await ui.press({ key: 'next' })
  expect(await ui.find({ type: 'Text', text: 'src/a.ts' })).toBeTruthy()
  await ui.press({ key: 'previous' })
  await ui.press({ key: 'previous' })
  expect(await ui.find({ type: 'Text', text: 'src/b.ts' })).toBeTruthy()
})

const EDITED: Change = { path: "it's.ts", added: 1, patch: '@@ -10,3 +10,4 @@\n k\n k\n+new\n k\n' }

async function editorArgv($: any, on: On, env: Record<string, string>) {
  const { w } = engine(on, [EDITED])
  w.env = env
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: "it's.ts" })
  await ui.press({ key: 'editor' })
  return w.ran.find(r => r.terminal)?.argv
}

test('with no editor set, vim opens at the first changed line, through the shell for its alias', async ($, on) => {
  expect(await editorArgv($, on, { SHELL: '/bin/zsh' })).toEqual(['/bin/zsh', '-ic', 'vim "$@"', 'vim', '+12', "/repo/it's.ts"])
})

test('$VISUAL comes before $EDITOR, and its flags and its way of naming a line are kept', async ($, on) => {
  expect(await editorArgv($, on, { SHELL: '/bin/zsh', VISUAL: 'code -w', EDITOR: 'nano' })).toEqual([
    '/bin/zsh', '-ic', 'code -w "$@"', 'code', '--goto', "/repo/it's.ts:12",
  ])
})

test('$EDITOR is used without a shell that takes aliases; an unknown editor gets the file alone', async ($, on) => {
  expect(await editorArgv($, on, { SHELL: '/bin/fish', EDITOR: '/opt/bin/ed -s' })).toEqual(['/opt/bin/ed', '-s', "/repo/it's.ts"])
})

test('while the pane is shown, the person\'s own edits show on the timer', async ($, on) => {
  const { w, clock } = engine(on, [])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  // Past the refresh the start of the session asked for.
  await clock.advance(1_000)
  await settle($)
  w.files = [APP]
  await clock.advance(6_000)
  await settle($)
  expect(await ui.find({ type: 'Button', key: 'src/app.ts' })).toBeFalsy()
  w.isShown = true
  await clock.advance(6_000)
  await settle($)
  expect(await ui.find({ type: 'Button', key: 'src/app.ts' })).toBeTruthy()
})

test('refreshSeconds 0 turns the timer off', { options: { refreshSeconds: 0 } }, async ($, on) => {
  const { w, clock } = engine(on, [])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await clock.advance(1_000)
  await settle($)
  w.isShown = true
  w.files = [APP]
  await clock.advance(60_000)
  await settle($)
  expect(await ui.find({ type: 'Button', key: 'src/app.ts' })).toBeFalsy()
})

test('a file Claude edited that git ignores stays listed, apart', async ($, on) => {
  const { w } = engine(on, [APP])
  w.ignored = ['.env']
  await start($)
  await turn($, async () => {
    await edit($, `${ROOT}/.env`)
    await edit($, `${ROOT}/src/app.ts`)
  })
  await turn($)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'Ignored by git' })).toBeTruthy()
  expect((await ui.find({ type: 'Button', key: `${ROOT}/.env` }))?.text).toContain('.env ✎')
  await ui.press({ key: `${ROOT}/.env` })
  expect(await ui.find({ type: 'Text', text: /Ignored by git: no diff/ })).toBeTruthy()
})

test('git failing does not fail the end of a turn', async ($, on) => {
  const { w } = engine(on, [APP])
  w.isGitBroken = true
  await start($)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await settle($)
  expect(await $.turn.complete(done)).toBeDefined()
})

test('the model shows outside a repository, a Vertex id by its name', async ($, on) => {
  const { w } = engine(on, [])
  w.isRepo = false
  w.model = 'claude-opus-5-6@20261001'
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: 'Opus 5.6' })).toBeTruthy()
})

test('ask buttons fill the prompt for one file and for all', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'ask-review-all' })
  await ui.press({ key: 'ask-commit' })
  await ui.press({ key: 'src/app.ts' })
  await ui.press({ key: 'ask-review' })
  expect(w.filled[0]).toContain('Review all uncommitted changes')
  expect(w.filled[1]).toContain('Do not commit yet')
  expect(w.filled[2]).toBe('Review the uncommitted changes in src/app.ts: anything wrong, risky or missing?')
})

test('context is measured against the compaction window; the cache goes cold on time', async ($, on) => {
  const { w, clock } = engine(on, [APP])
  const context = { tokens: 160_000, window: 1_000_000, percent: 16 }
  w.usage = {
    startedAt: 0,
    context,
    rateLimits: [{ kind: 'five_hour', percentUsed: 23 }],
    cost: { usd: 1.42 },
    promptCache: { isWarm: true, expiresAt: 60_000, ttl: '1h' },
  }
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /⎇ main/ }))?.text).toContain('Opus 5.5')
  expect(await ui.find({ type: 'Text', text: '40%' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '160k/400k' })).toBeTruthy()
  // 40% of 16 cells, then the rest of them.
  const used = await ui.find({ type: 'Text', text: /^⣿{6}$/ })
  const free = await ui.find({ type: 'Text', text: /^⣿{10}$/ })
  // Told apart by colour alone, which `dimColor` would flatten.
  expect(used?.props).toEqual({ color: 'inactive' })
  expect(free?.props).toEqual({ color: 'subtle' })
  expect(await ui.find({ type: 'Text', text: /5h 23% · \$1\.42 · cache warm 1h/ })).toBeTruthy()

  w.usage = { ...w.usage, promptCache: { isWarm: false, ttl: '1h' } }
  await clock.advance(62_000)
  expect(await ui.find({ type: 'Text', text: /cache cold/ })).toBeTruthy()
})

test('the nudge shows once, and again only after a commit', { options: { nudgeFiles: 2 } }, async ($, on) => {
  const { w } = engine(on)
  const files = ['a', 'b', 'c'].map(path => ({ path, added: 1 }))
  await start($)
  await turn($, () => (w.files = files.slice(0, 2)))
  await turn($, () => (w.files = files))
  expect(w.toasts.length).toBe(1)
  await turn($, () => (w.files = []))
  await turn($, () => (w.files = files))
  expect(w.toasts.length).toBe(2)
})

for (const isFullscreen of [true, false]) {
  test(`opens by itself ${isFullscreen ? 'in' : 'not outside'} the fullscreen layout`, async ($, on) => {
    const { w } = engine(on, [APP])
    await start($)
    const band = await $.ui.mount({
      plugin: 'changed-files',
      component: 'AbovePrompt',
      surface: 'terminal',
      viewport: { columns: 200, rows: 50, isFullscreen },
      props: {},
    } as never)
    await turn($)
    await turn($)
    expect(w.opened).toBe(isFullscreen ? 1 : 0)
    await band.unmount()
  })
}

test('git runs with nothing of the repository\'s settings, and reads no file', async ($, on) => {
  const { w } = engine(on, [APP])
  await start($)
  await turn($)
  const diff = w.ran.find(r => r.argv.includes('diff'))
  expect(diff?.argv).toContain('core.fsmonitor=false')
  // Against the index: a diff of the files on disk would run a clean filter.
  expect(diff?.argv).toContain('--cached')
})

test('a line that only looks like a hunk header stays in its hunk', async ($, on) => {
  engine(on, [{ path: 'odd.txt', isUntracked: true, text: 'a\r@@ -1 +1 @@ x\nb\u2028@@ hi\nc\n' }])
  await start($)
  await turn($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'odd.txt' })
  const text = (await ui.find({ type: 'Code' }))?.text ?? ''
  expect(text).toMatch(/^@@ -0,0 \+1,3 @@\n\+a/)
  expect(text).toContain('+c\n')
})
