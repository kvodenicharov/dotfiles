return {
	"WhoIsSethDaniel/mason-tool-installer.nvim",
	event = "VeryLazy",
	cmd = { "MasonToolsInstall", "MasonToolsInstallSync", "MasonToolsUpdate", "MasonToolsUpdateSync" },
	dependencies = {
		"mason-org/mason.nvim",
		"mason-org/mason-lspconfig.nvim",
	},
	opts = {
		auto_update = true,
		run_on_start = true,
		start_delay = 3000,
		ensure_installed = {
			"lua-language-server",
			"sonarlint-language-server",
			"stylua",
			"shellcheck",
			"editorconfig-checker",
			"shfmt",
		},
	},
}
