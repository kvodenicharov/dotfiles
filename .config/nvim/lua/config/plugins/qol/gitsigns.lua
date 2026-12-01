return {
	"lewis6991/gitsigns.nvim",
	event = { "BufReadPre", "BufNewFile" },
	opts = {
		-- Blame for the cursor line, shown in lualine (no virtual text)
		current_line_blame = true,
		current_line_blame_opts = { virt_text = false, delay = 300 },
		current_line_blame_formatter = " <summary> • <author_time:%d/%m/%y %H:%M> • <author>",
		on_attach = function(bufnr)
			local gs = require("gitsigns")
			local function map(lhs, rhs, desc)
				vim.keymap.set("n", lhs, rhs, { buffer = bufnr, desc = desc })
			end
			map("]h", function() gs.nav_hunk("next") end, "Next Hunk")
			map("[h", function() gs.nav_hunk("prev") end, "Previous Hunk")
			map("<leader>gs", gs.stage_hunk, "Stage Hunk")
			map("<leader>gr", gs.reset_hunk, "Reset Hunk")
			map("<leader>gp", gs.preview_hunk_inline, "Preview Hunk")
			map("<leader>gb", function() gs.blame_line({ full = true }) end, "Blame Line")
			map("<leader>gB", gs.blame, "Blame Buffer")
		end,
	},
}
