// A board message as read_messages returned it, keyed by its id.
export type BoardMessage = { from: string; where: string; text: string }

declare module 'claude-code' {
  interface PluginState {
    'focus-colors': { board: Record<string, BoardMessage> }
  }
}
