-- Not lazy-loaded: the plugin starts its install from a VimEnter autocmd, which has
-- already fired by the time VeryLazy would load it (nothing was ever installed).
return {
	"WhoIsSethDaniel/mason-tool-installer.nvim",
	lazy = false,
	dependencies = {
		"mason-org/mason.nvim",
	},
	opts = {
		auto_update = true,
		run_on_start = true,
		start_delay = 3000,
		ensure_installed = {
			"lua-language-server",
			"shellcheck",
			"editorconfig-checker",
			-- formatters used in qol/formatter.lua
			"stylua",
			"shfmt",
			"prettier",
			"cbfmt",
			"isort",
			"black",
			"phpcbf",
			"sql-formatter",
		},
	},
}
