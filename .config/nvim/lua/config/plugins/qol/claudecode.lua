-- Claude Code IDE integration: nvim runs the same WebSocket server the VS Code extension
-- does, so a `claude` session sees the current file and selection, and its edits open
-- as diffs here to accept or reject. An already running `claude` connects with /ide.
return {
	"coder/claudecode.nvim",
	event = "VeryLazy", -- the server has to be up before `claude` can find it
	opts = {
		terminal = { provider = "native" }, -- built-in :terminal split; no snacks.nvim needed
	},
	keys = {
		{ "<leader>ac", "<cmd>ClaudeCode<CR>", desc = "Claude Toggle" },
		{ "<leader>af", "<cmd>ClaudeCodeFocus<CR>", desc = "Claude Focus" },
		{ "<leader>ar", "<cmd>ClaudeCode --resume<CR>", desc = "Claude Resume" },
		{ "<leader>aC", "<cmd>ClaudeCode --continue<CR>", desc = "Claude Continue" },
		{ "<leader>ab", "<cmd>ClaudeCodeAdd %<CR>", desc = "Claude Add Buffer" },
		{ "<leader>as", "<cmd>ClaudeCodeSend<CR>", mode = "v", desc = "Claude Send Selection" },
		{ "<leader>aa", "<cmd>ClaudeCodeDiffAccept<CR>", desc = "Claude Accept Diff" },
		{ "<leader>ad", "<cmd>ClaudeCodeDiffDeny<CR>", desc = "Claude Deny Diff" },
	},
}
