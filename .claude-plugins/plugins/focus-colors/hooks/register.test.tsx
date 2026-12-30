import { expect, test } from 'claude-code/testing'

const REPLY = [
  '## Plan',
  '',
  'This is **important** and *subtle*, see `docs/design.md`.',
  '',
  '- first **one**',
  '- second',
  '',
  '1. numbered',
  '',
  '> a quote',
  '',
  '```ts',
  'const x = 1',
  '```',
  '',
  '| a | b |',
  '|---|---|',
  '| 1 | 2 |',
].join('\n')

type Ui = { findAll: (q: { type: string }) => Promise<{ props: Record<string, unknown>; text: string }[]> }

async function coloured(ui: Ui): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {}
  for (const el of await ui.findAll({ type: 'Text' })) {
    const c = el.props.color
    if (typeof c === 'string') (out[c] ??= []).push(el.text)
  }
  return out
}

test('a reply colours each markdown element the way opencode does', async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: REPLY, isFirstOfReply: true },
  })
  const c = await coloured(ui)
  expect(c['#f5a742']).toEqual(['important', 'one'])
  expect(c['#e5c07b']).toContain('subtle')
  expect(c['#7fd88f']).toEqual(['docs/design.md'])
  expect(c['#9d7cd8']).toEqual(['Plan'])
  expect(c['#fab283']).toEqual(['•', '•'])
  expect(c['#56b6c2']).toEqual(['1.'])
  expect(await ui.find({ type: 'Code' })).toBeDefined()
  expect((await ui.find({ type: 'Markdown' }))?.props.text).toContain('| 1 | 2 |')
  await ui.unmount()
})

test('a typed prompt gets its refs, paths and code highlighted', { options: { refPattern: 'D\\d{2,4}' } }, async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: {
      text: 'check D191 in docs/design.md, PR #85, ABC-1234 and `make e2e`',
      origin: { kind: 'composer' },
      isExpanded: true,
    },
  })
  const c = await coloured(ui)
  expect(c['#f5a742']).toEqual(['D191', '#85', 'ABC-1234'])
  expect(c['#56b6c2']).toEqual(['docs/design.md'])
  expect(c['#7fd88f']).toEqual(['`make e2e`'])
  await ui.unmount()
})

const TOOL = { plugin: 'focus-colors', surface: 'terminal', component: 'ToolUse' } as const

function bash(command: string) {
  return { tool_use_id: command, tool: 'Bash', isRunning: false, isErrored: false, isInterrupted: false, input: { command } }
}

async function hasProd($: any, command: string): Promise<boolean> {
  const ui = await $.ui.mount({ ...TOOL, props: bash(command) })
  const found = await ui.find({ type: 'Text', text: /PROD/ })
  await ui.unmount()
  return found !== undefined
}

test('by default a command naming prod gets a PROD marker, others none', async $ => {
  expect(await hasProd($, 'kubectl --context prod get pods')).toBe(true)
  expect(await hasProd($, 'gcloud run deploy api --project shop-production')).toBe(true)
  expect(await hasProd($, 'make test')).toBe(false)
  expect(await hasProd($, 'grep -r product src')).toBe(false)
})

test('the default PROD pattern takes any case and prod_db or prod1, not product or nonprod', async $ => {
  for (const hit of ['mysql -h prod_db', 'ENV=PROD ./deploy', 'ssh prod1.example.com', 'gcloud --project=my-Production', 'npm run build:prod']) {
    expect(await hasProd($, hit)).toBe(true)
  }
  for (const miss of ['cd products', 'make reproduce', 'kubectl --context nonprod get pods']) {
    expect(await hasProd($, miss)).toBe(false)
  }
})

test('prodPattern replaces the default, and empty turns the marker off', { options: { prodPattern: 'my-project-123' } }, async $ => {
  expect(await hasProd($, 'bq query "select 1 from my-project-123.x.y"')).toBe(true)
  expect(await hasProd($, 'kubectl --context prod get pods')).toBe(false)
})

test('an empty prodPattern draws no marker', { options: { prodPattern: '' } }, async $ => {
  expect(await hasProd($, 'kubectl --context prod get pods')).toBe(false)
})

test('a broken pattern is ignored, not fatal', { options: { prodPattern: '(', refPattern: '[' } }, async $ => {
  expect(await hasProd($, 'kubectl --context prod get pods')).toBe(false)
  const ui = await $.ui.mount({
    plugin: 'focus-colors', surface: 'terminal', component: 'UserMessage',
    props: { text: 'see ABC-1', origin: { kind: 'composer' }, isExpanded: true },
  })
  expect((await coloured(ui))['#f5a742']).toEqual(['ABC-1'])
  await ui.unmount()
})

test('the light palette swaps every colour', { options: { palette: 'light' } }, async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors', surface: 'terminal', component: 'AssistantMessage',
    props: { text: 'a **b** `c`', isFirstOfReply: true },
  })
  const c = await coloured(ui)
  expect(c['#d68c27']).toEqual(['b'])
  expect(c['#3d9a57']).toEqual(['c'])
  expect(c['#f5a742']).toBeUndefined()
  await ui.unmount()
})

test('a message from another session gets a blue bar and a sender header', async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: {
      text: '[communicator] 1 new board message(s) for you / myrepo: #454.',
      origin: { kind: 'peer' },
      isExpanded: true,
    },
  })
  const c = await coloured(ui)
  expect(c['#5fafff']).toEqual(['✉ Communicator board message'])
  expect(c['#f5a742']).toEqual(['#454'])
  await ui.unmount()
})

test('a typed prompt does not get the peer header', async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: 'hello', origin: { kind: 'composer' }, isExpanded: true },
  })
  expect(await ui.find({ type: 'Text', text: /Message from/ })).toBeUndefined()
  await ui.unmount()
})

test('a reply keeps the engine row: a gap above, the opening bullet, an indent', async $ => {
  const first = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: 'hello', isFirstOfReply: true },
  })
  const row = (await first.findAll({ type: 'Box' }))[0]
  expect(row?.props.marginTop).toBe(1)
  expect(await first.find({ type: 'Text', text: '●' })).toBeDefined()
  await first.unmount()
  const later = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: 'more', isFirstOfReply: false },
  })
  expect(await later.find({ type: 'Text', text: '●' })).toBeUndefined()
  await later.unmount()
})

async function peerHeader($: any, text: string, kind: string): Promise<string | undefined> {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text, origin: { kind }, isExpanded: true },
  })
  const found = await ui.find({ type: 'Text', text: /^✉/ })
  await ui.unmount()
  return found?.text
}

test('every way a peer message arrives gets the header, a typed prompt never does', async $ => {
  const notice = 'Another Claude session sent a message:\n[communicator] 1 new board message(s) for you / myrepo: #459.'
  expect(await peerHeader($, notice, 'unclassified')).toBe('✉ Communicator board message')
  expect(await peerHeader($, 'please rerun the tests', 'peer-send-message')).toBe('✉ Message from another Claude session')
  expect(await peerHeader($, 'some unrelated notice', 'unclassified')).toBeUndefined()
  expect(await peerHeader($, '[communicator] typed by hand', 'composer')).toBeUndefined()
})

test('in the normal view a communicator notice shows its notice line, not the engine framing', async $ => {
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: {
      text: 'Another Claude session sent a message:\n[communicator] 1 new board message(s) for you / myrepo: #459. Read them with read_messages.',
      origin: { kind: 'peer' },
      isExpanded: false,
    },
  })
  const texts = (await ui.findAll({ type: 'Text' })).map(el => el.text).join('\n')
  expect(texts).toContain('✉ Communicator board message')
  expect(texts).toContain('[communicator] 1 new board message(s)')
  expect(texts).not.toContain('Another Claude session sent a message')
  await ui.unmount()
})

const NOTICE = 'Another Claude session sent a message:\n[communicator] 1 new board message(s) for you / myrepo: #459. Read them with the communicator read_messages tool (since_id=458, repo=\'myrepo\', to=\'bob\').'
const BOARD =
  '#458 2026-12-22T11:00:00+00:00 someone-else [myrepo] (reached a): older one\n' +
  '#459 2026-12-22T11:12:31+00:00 alice to bob [ABC-1 myrepo] (reached nobody yet): Thanks for the review!\nSecond line, see docs/x.md'

test('once read_messages returns, the notice shows the messages in its bar', async ($, on) => {
  on('tool.call', () => ({ result: { result: BOARD } }) as any)
  await $.tool.call({ tool: 'mcp__plugin_communicator_communicator__read_messages', since_id: 458, repo: 'myrepo' } as any)
  const ui = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: NOTICE, origin: { kind: 'peer' }, isExpanded: false },
  })
  const texts = (await ui.findAll({ type: 'Text' })).map(el => el.text).join('\n')
  expect(texts).toContain('✉ Communicator board message')
  expect(texts).toContain('#459 alice [ABC-1 myrepo]: Thanks for the review!')
  expect(texts).toContain('docs/x.md')
  expect(texts).not.toContain('older one')
  expect(texts).not.toContain('Read them with')
  await ui.unmount()
})

test('before Claude reads them, and in ctrl+o, the notice line shows', async ($, on) => {
  on('tool.call', () => ({ result: { result: BOARD } }) as any)
  const before = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: NOTICE, origin: { kind: 'peer' }, isExpanded: false },
  })
  expect((await before.findAll({ type: 'Text' })).map(el => el.text).join('\n')).toContain('Read them with')
  await before.unmount()
  await $.tool.call({ tool: 'mcp__plugin_communicator_communicator__read_messages' } as any)
  const expanded = await $.ui.mount({
    plugin: 'focus-colors',
    surface: 'terminal',
    component: 'UserMessage',
    props: { text: NOTICE, origin: { kind: 'peer' }, isExpanded: true },
  })
  expect((await expanded.findAll({ type: 'Text' })).map(el => el.text).join('\n')).toContain('Read them with')
  await expanded.unmount()
})

async function reply($: any, text: string) {
  const ui = await $.ui.mount({ plugin: 'focus-colors', surface: 'terminal', component: 'AssistantMessage', props: { text, isFirstOfReply: false } })
  const all = (await ui.findAll({ type: 'Text' })) as { props: Record<string, unknown>; text: string }[]
  const c = await coloured(ui)
  await ui.unmount()
  return { c, texts: all.map(el => el.text), italics: all.filter(el => el.props.italic).map(el => el.text) }
}

test('globs and escaped marks are not emphasis', async $ => {
  const globs = await reply($, 'Match *.ts and *.js files, but *this* is.')
  expect(globs.italics).toEqual(['this'])
  expect(globs.texts.join('\n')).toContain('Match *.ts and *.js files')
  const escaped = await reply($, 'an escaped \\*star\\* and snake\\_case')
  expect(escaped.italics).toEqual([])
  expect(escaped.texts.join('\n')).toContain('an escaped *star* and snake_case')
})

test('a heading keeps a name that ends in #, and drops a closing run', async $ => {
  expect((await reply($, '## Porting to C#')).c['#9d7cd8']).toEqual(['Porting to C#'])
  expect((await reply($, '## Closed ##')).c['#9d7cd8']).toEqual(['Closed'])
})

test('a link label draws its code, and a URL keeps its brackets but not the full stop', async $ => {
  const link = await reply($, 'see [`foo.ts`](src/foo.ts:3)')
  expect(link.c['#7fd88f']).toEqual(['foo.ts'])
  expect(link.c['#808080']).toEqual([' (src/foo.ts:3)'])
  const url = await reply($, 'read https://en.wikipedia.org/wiki/Foo_(bar). Then stop.')
  expect(url.c['#fab283']).toEqual(['https://en.wikipedia.org/wiki/Foo_(bar)'])
})

test('two trailing spaces break a line; a plain newline joins', async $ => {
  const { texts } = await reply($, 'one  \ntwo\nthree')
  expect(texts).toContain('one\ntwo three')
})

async function prompt($: any, text: string) {
  const ui = await $.ui.mount({ plugin: 'focus-colors', surface: 'terminal', component: 'UserMessage', props: { text, origin: { kind: 'composer' }, isExpanded: true } })
  const c = await coloured(ui)
  const texts = ((await ui.findAll({ type: 'Text' })) as { text: string }[]).map(el => el.text)
  await ui.unmount()
  return { c, texts }
}

test('a group in refPattern loses no text and keeps the quotes coloured', { options: { refPattern: 'D(\\d{2,4})' } }, async $ => {
  const text = 'rename "old name" to "new name" per D123'
  const { c, texts } = await prompt($, text)
  expect(texts).toContain(text)
  expect(c['#e5c07b']).toEqual(['"old name"', '"new name"'])
  expect(c['#f5a742']).toEqual(['D123'])
})

test('words with a slash or a dash are not paths or tickets', async $ => {
  const { c } = await prompt($, 'and/or UTF-8 on 12/30/2026, see src/a.ts. Also ./run, plugins/x/y and ABC-12')
  expect(c['#56b6c2']).toEqual(['src/a.ts', './run', 'plugins/x/y'])
  expect(c['#f5a742']).toEqual(['ABC-12'])
})

test('a communicator notice that names no message is not called one', async $ => {
  expect(await peerHeader($, '[communicator] Announced that alice is working on ABC-1 in shop.', 'unclassified')).toBe('✉ Communicator notice')
})

test('a bracket before many code spans does not hang, and a last backslash stays', async $ => {
  const spans = Array.from({ length: 60 }, (_, i) => `\`a${i}\``).join(', ')
  const { c } = await reply($, `[one of ${spans}`)
  expect(c['#7fd88f']?.length).toBe(60)
  expect((await reply($, 'installed in C:\\')).texts).toContain('installed in C:\\')
})
