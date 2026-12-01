return {
	"nvim-lualine/lualine.nvim",
	version = "*",
	event = "VeryLazy",
	dependencies = {
		"folke/noice.nvim",
	},
	opts = function()
		return {
			options = {
				icons_enabled = true,
				theme = "auto",
				component_separators = { left = "", right = "" },
				section_separators = { left = "", right = "" },
				disabled_filetypes = {
					statusline = {},
					winbar = {},
				},
				ignore_focus = {},
				always_divide_middle = true,
				always_show_tabline = true,
				globalstatus = false,
				refresh = {
					statusline = 100,
					tabline = 100,
					winbar = 100,
				},
			},
			sections = {
				lualine_a = { "mode" },
				lualine_b = {
					"branch",
					{
						"diff",
						source = function()
							local g = vim.b.gitsigns_status_dict
							if g then
								return { added = g.added, modified = g.changed, removed = g.removed }
							end
						end,
					},
					"diagnostics",
				},
				lualine_c = { { "filename", path = 4 } },
				lualine_x = {
					{
						function()
							return vim.b.gitsigns_blame_line or ""
						end,
						cond = function()
							return vim.b.gitsigns_blame_line ~= nil
						end,
					},
					"encoding",
					"filetype",
				},
				lualine_y = { "progress", "location" },
				lualine_z = {
					{
						require("noice").api.status.command.get,
						cond = require("noice").api.status.command.has,
					},
				},
			},
			tabline = {},
			winbar = {},
			inactive_winbar = {},
			extensions = {},
		}
	end,
}
