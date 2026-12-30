// M modified, A added (staged), D deleted, R renamed, ? untracked (all against HEAD).
export type FileStatus = 'M' | 'A' | 'D' | 'R' | '?'

// One changed file of the repository, its path relative to the root.
export type FileRow = {
  path: string
  renamedFrom: string | null
  added: number
  removed: number
  isBinary: boolean
  status: FileStatus
  // Changes whenever the file on disk does: its modification time and size.
  version: string
}

// The last refresh: the repository root (null outside git), what is checked
// out, its changed files, or why git could not be read.
export type Snapshot = {
  root: string | null
  branch: string | null
  revision: string | null
  files: FileRow[]
  // Absolute paths of the files Claude edited that git ignores.
  ignored: string[]
  unknown: string | null
}

// The session's figures as session.measure last pushed them.
export type Usage = {
  model: string | null
  contextPercent: number | null
  contextTokens: number | null
  contextWindow: number | null
  limits: { kind: string; percent: number }[]
  usd: number | null
  isCacheWarm: boolean | null
  cacheTtl: string | null
}

// The diff shown in place of the list.
export type Detail = {
  path: string
  patch: string
  note: string | null
  // The row's version the diff was read at; null for a file with no row.
  version: string | null
  // The first changed line, where the editor opens.
  line: number
}

// Claude's edits to one file since it was last committed.
export type Touch = { turn: number; edits: number }

declare module 'claude-code' {
  interface PluginState {
    'changed-files': {
      snapshot: Shaped<Snapshot>
      // By absolute path; a repository file's entry goes once it has no changes left.
      touched: Shaped<Record<string, Touch>>
      // Absolute path → the version the person marked reviewed.
      reviewed: Shaped<Record<string, string>>
      turn: number
      // Absolute paths whose change differed between the last turn's start and end.
      lastTurn: Shaped<string[]>
      detail: Shaped<Detail | null>
      autoOpened: boolean
      usage: Shaped<Usage>
    }
  }
}
