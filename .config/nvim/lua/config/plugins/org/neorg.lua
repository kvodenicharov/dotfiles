return {
	"nvim-neorg/neorg",
	version = false,
	ft = "norg",
	cmd = "Neorg",
	keys = {
		{ "<leader>fnh", "<Plug>(neorg.telescope.search_headings)", desc = "Neorg Headings" },
		{ "<leader>fnf", "<Plug>(neorg.telescope.find_norg_files)", desc = "Neorg Files" },
	},
	dependencies = {
		"nvim-neorg/neorg-telescope",
		{ "nvim-telescope/telescope.nvim", lazy = true, version = false, dependencies = { "nvim-lua/plenary.nvim" } },
	},
	init = function()
		-- lazy.nvim adds a rock's lib dir to package.cpath only when that rock loads, so neorg
		-- could look for its parsers before tree-sitter-norg(-meta) were on the path (flaky warning).
		-- Registering the parsers here also lets diagram.nvim parse .norg buffers even if it loads first.
		local rocks = vim.fn.stdpath("data") .. "/lazy-rocks"
		for rock, lang in pairs({ ["tree-sitter-norg"] = "norg", ["tree-sitter-norg-meta"] = "norg_meta" }) do
			local lib = rocks .. "/" .. rock .. "/lib/lua/5.1"
			package.cpath = package.cpath .. ";" .. lib .. "/?.so"
			local parser = lib .. "/parser/" .. lang .. ".so"
			if vim.uv.fs_stat(parser) then
				vim.treesitter.language.add(lang, { path = parser })
			end
		end
	end,
	config = function()
		require("neorg").setup({
			load = {
				["core.defaults"] = {},
				["core.esupports.metagen"] = {},
				["core.highlights"] = {},
				["core.todo-introspector"] = {},
				["core.qol.todo_items"] = {
					config = {
						create_todo_parents = true,
						create_todo_items = true,
					},
				},
				["core.completion"] = {
					config = {
						engine = "nvim-cmp",
						name = "[Norg]",
					},
				},
				["core.integrations.nvim-cmp"] = {
					config = {
						sources = "neorg",
					},
				},
				["core.concealer"] = {},
				["core.dirman"] = {
					config = {
						workspaces = {
							cells = "~/work/org/cells",
						},
						index = "index.norg",
						default_workspace = "cells",
					},
				},
				["core.export"] = {},
				["core.summary"] = {
					config = {
						strategy = "by_path",
					},
				},
				["core.journal"] = {},
				["core.integrations.telescope"] = {},
			},
		})

		vim.keymap.set(
			"n",
			"<leader>nlk",
			"<Plug>(neorg.core.looking-glass.magnify-code-block)",
			{ desc = "Code block: Magnify" }
		)

		vim.api.nvim_create_autocmd("FileType", {
			pattern = "norg",
			group = vim.api.nvim_create_augroup("neorg_window", { clear = true }),
			callback = function()
				vim.opt_local.foldlevel = 99
				vim.opt_local.conceallevel = 2
			end,
		})
	end,
}
