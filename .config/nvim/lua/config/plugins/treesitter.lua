-- nvim-treesitter `main` branch (the rewrite). Requires Neovim >= 0.12 and the
-- `tree-sitter` CLI (pacman -S tree-sitter-cli / brew install tree-sitter-cli).
-- setup() no longer takes ensure_installed/highlight/indent: parsers are installed
-- explicitly and highlighting/indent are switched on per buffer below.
local parsers = {
	"bash",
	"c",
	"cpp",
	"python",
	"javascript",
	"typescript",
	"html",
	"css",
	"json",
	"yaml",
	"toml",
	"rust",
	"go",
	"dockerfile",
	"java",
	"lua",
	"make",
	"php",
	"terraform",
	"vim",
	"vimdoc",
	"regex",
	"markdown",
	"markdown_inline",
}

return {
	"nvim-treesitter/nvim-treesitter",
	branch = "main",
	lazy = false, -- the main branch does not support lazy-loading
	build = ":TSUpdate",
	config = function()
		local ts = require("nvim-treesitter")
		ts.install(parsers)

		vim.api.nvim_create_autocmd("FileType", {
			group = vim.api.nvim_create_augroup("treesitter_start", { clear = true }),
			callback = function(args)
				local lang = vim.treesitter.language.get_lang(vim.bo[args.buf].filetype)
				if not lang then
					return
				end
				-- Replaces the old `auto_install = true`
				if not vim.list_contains(ts.get_installed(), lang) then
					if vim.list_contains(ts.get_available(), lang) then
						ts.install(lang)
					end
					return
				end
				if pcall(vim.treesitter.start, args.buf, lang) then
					vim.bo[args.buf].indentexpr = "v:lua.require'nvim-treesitter'.indentexpr()"
				end
			end,
		})
	end,
}
