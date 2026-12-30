-- Highlights TODO / FIXME / HACK / NOTE / PERF / WARN comments and makes them searchable
return {
	"folke/todo-comments.nvim",
	dependencies = { "nvim-lua/plenary.nvim" },
	event = { "BufReadPost", "BufNewFile" },
	cmd = { "TodoFzfLua", "TodoQuickFix", "TodoTrouble" },
	keys = {
		{
			"]t",
			function()
				require("todo-comments").jump_next()
			end,
			desc = "Next TODO",
		},
		{
			"[t",
			function()
				require("todo-comments").jump_prev()
			end,
			desc = "Previous TODO",
		},
		{ "<leader>ft", "<cmd>TodoFzfLua<CR>", desc = "Find TODOs" },
		{ "<leader>xt", "<cmd>Trouble todo toggle<CR>", desc = "TODOs (Trouble)" },
	},
	opts = {},
}
