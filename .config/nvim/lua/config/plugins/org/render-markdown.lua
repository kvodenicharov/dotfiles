-- Renders markdown in the buffer itself (headings, tables, code blocks, checkboxes,
-- callouts); the raw text comes back on the cursor line and in insert mode.
return {
	"MeanderingProgrammer/render-markdown.nvim",
	ft = { "markdown" },
	dependencies = { "nvim-treesitter/nvim-treesitter", "nvim-mini/mini.nvim" },
	keys = {
		{ "<leader>mr", "<cmd>RenderMarkdown toggle<CR>", ft = "markdown", desc = "Markdown Render Toggle" },
	},
	opts = {
		completions = { lsp = { enabled = true } }, -- checkbox / callout completion through blink
	},
}
