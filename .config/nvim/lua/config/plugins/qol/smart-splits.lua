-- One set of keys to move between and resize nvim splits AND tmux panes.
-- The tmux half lives in ~/.config/tmux/tmux.conf (the "smart-splits" block).
-- Not lazy-loaded: on startup it sets the tmux pane option @pane-is-vim, which is
-- how tmux knows to hand the key to nvim instead of switching panes itself.
return {
	"mrjones2014/smart-splits.nvim",
	lazy = false,
	opts = {
		move = { at_edge = "stop" }, -- don't wrap around to the opposite side
	},
	keys = {
		{
			"<C-h>",
			function()
				require("smart-splits").move_cursor_left()
			end,
			desc = "Window/Pane Left",
		},
		{
			"<C-j>",
			function()
				require("smart-splits").move_cursor_down()
			end,
			desc = "Window/Pane Down",
		},
		{
			"<C-k>",
			function()
				require("smart-splits").move_cursor_up()
			end,
			desc = "Window/Pane Up",
		},
		{
			"<C-l>",
			function()
				require("smart-splits").move_cursor_right()
			end,
			desc = "Window/Pane Right",
		},
		{
			"<M-h>",
			function()
				require("smart-splits").resize_left()
			end,
			desc = "Resize Left",
		},
		{
			"<M-j>",
			function()
				require("smart-splits").resize_down()
			end,
			desc = "Resize Down",
		},
		{
			"<M-k>",
			function()
				require("smart-splits").resize_up()
			end,
			desc = "Resize Up",
		},
		{
			"<M-l>",
			function()
				require("smart-splits").resize_right()
			end,
			desc = "Resize Right",
		},
	},
}
