return {
	{
		"saghen/blink.cmp",
		version = "1.*", -- release tags ship a prebuilt fuzzy matcher (no Rust toolchain needed)
		event = { "InsertEnter", "CmdlineEnter" },
		dependencies = {
			"rafamadriz/friendly-snippets",
			{ "saghen/blink.compat", version = "2.*", lazy = true, opts = {} },
		},
		opts = {
			keymap = {
				preset = "none",
				["<C-p>"] = { "select_prev", "fallback" },
				["<C-n>"] = { "select_next", "fallback" },
				["<CR>"] = { "accept", "fallback" }, -- only accepts an explicitly selected item
				["<C-Space>"] = { "show", "show_documentation", "hide_documentation" },
				["<C-e>"] = { "hide", "fallback" },
				["<Tab>"] = { "select_next", "snippet_forward", "fallback" },
				["<S-Tab>"] = { "select_prev", "snippet_backward", "fallback" },
				["<C-b>"] = { "scroll_documentation_up", "fallback" },
				["<C-f>"] = { "scroll_documentation_down", "fallback" },
			},
			completion = {
				list = { selection = { preselect = false, auto_insert = false } },
				documentation = { auto_show = true, auto_show_delay_ms = 300 },
			},
			signature = { enabled = true },
			sources = {
				default = { "lsp", "path", "snippets", "buffer" },
				per_filetype = {
					norg = { "neorg", "path", "snippets", "buffer" },
				},
				providers = {
					buffer = {
						opts = {
							-- complete words from every open buffer, not just the current one
							get_bufnrs = function()
								return vim.api.nvim_list_bufs()
							end,
						},
					},
					-- neorg only speaks nvim-cmp; blink.compat bridges its source
					neorg = { name = "neorg", module = "blink.compat.source" },
				},
			},
			fuzzy = { implementation = "prefer_rust_with_warning" },
		},
		opts_extend = { "sources.default" },
	},
}
