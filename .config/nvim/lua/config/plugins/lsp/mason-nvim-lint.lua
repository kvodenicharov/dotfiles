-- Set up from nvim-lint's config (qol/linter.lua), after linters_by_ft is filled in:
-- mason-nvim-lint reads that table to decide what to install.
return {
	"rshkarin/mason-nvim-lint",
	lazy = true,
	dependencies = { "mason-org/mason.nvim" },
}
