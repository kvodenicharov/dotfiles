return {
	"lukas-reineke/indent-blankline.nvim",
	dependencies = "HiPhish/rainbow-delimiters.nvim",
	main = "ibl",
	event = { "BufReadPost", "BufNewFile" },
	config = function(_)
		local highlight = {
			"RainbowRed",
			"RainbowYellow",
			"RainbowBlue",
			"RainbowOrange",
			"RainbowGreen",
			"RainbowViolet",
			"RainbowCyan",
		}

		local hooks = require("ibl.hooks")
		-- Colours come from the active catppuccin flavour (so they follow light/dark);
		-- the hex values are the fallback for other colorschemes.
		hooks.register(hooks.type.HIGHLIGHT_SETUP, function()
			local p = {}
			if (vim.g.colors_name or ""):find("^catppuccin") then
				p = require("catppuccin.palettes").get_palette()
			end
			vim.api.nvim_set_hl(0, "RainbowRed", { fg = p.red or "#E06C75" })
			vim.api.nvim_set_hl(0, "RainbowYellow", { fg = p.yellow or "#E5C07B" })
			vim.api.nvim_set_hl(0, "RainbowBlue", { fg = p.blue or "#61AFEF" })
			vim.api.nvim_set_hl(0, "RainbowOrange", { fg = p.peach or "#D19A66" })
			vim.api.nvim_set_hl(0, "RainbowGreen", { fg = p.green or "#98C379" })
			vim.api.nvim_set_hl(0, "RainbowViolet", { fg = p.mauve or "#C678DD" })
			vim.api.nvim_set_hl(0, "RainbowCyan", { fg = p.teal or "#56B6C2" })
		end)

		vim.g.rainbow_delimiters = { highlight = highlight }
		require("ibl").setup({
			indent = {
				highlight = highlight,
			},
			scope = {
				highlight = highlight,
			},
		})
		hooks.register(hooks.type.SCOPE_HIGHLIGHT, hooks.builtin.scope_highlight_from_extmark)
	end,
}
