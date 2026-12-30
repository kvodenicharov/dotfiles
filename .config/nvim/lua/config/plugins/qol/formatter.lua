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
			sql = { "sql_formatter" },
			php = { "phpcbf" },
			["_"] = { "trim_whitespace" },
		},
		format_on_save = function()
			-- skip writes made by auto-save.nvim (see qol/auto-save.lua)
			if vim.g.autosave_writing then
				return
			end
			return { lsp_format = "fallback", timeout_ms = 1000 }
		end,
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
