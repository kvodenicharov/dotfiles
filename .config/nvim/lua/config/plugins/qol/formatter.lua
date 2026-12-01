return {
	"stevearc/conform.nvim",
	event = "BufWritePre",
	cmd = "ConformInfo",
	opts = {
		formatters_by_ft = {
			javascript = { "prettier" },
			typescript = { "prettier" },
			javascriptreact = { "prettier" },
			typescriptreact = { "prettier" },
			svelte = { "prettier" },
			css = { "prettier" },
			html = { "prettier" },
			json = { "prettier" },
			yaml = { "prettier" },
			markdown = { "cbfmt" },
			graphql = { "prettier" },
			lua = { "stylua" },
			python = { "isort", "black" },
			sh = { "shfmt" },
			sql = { "sql-formatter" },
			php = { "phpcbf" },
			["_"] = { "trim_whitespace" },
		},
		format_on_save = {
			lsp_format = "fallback",
			async = false,
			timeout_ms = 1000,
		},
	},
	keys = {
		{
			"<leader>mp",
			function()
				require("conform").format({ lsp_format = "fallback", async = false, timeout_ms = 1000 })
			end,
			mode = { "n", "v" },
			desc = "Format",
		},
	},
}
