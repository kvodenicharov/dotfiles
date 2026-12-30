return {
	"akinsho/bufferline.nvim",
	version = "*",
	event = "VeryLazy",
	opts = {
		options = {
			separator_style = "slope",
			numbers = "ordinal",
			-- mini.bufremove keeps the window (and split layout) when a buffer goes away
			close_command = function(n)
				require("mini.bufremove").delete(n)
			end,
			right_mouse_command = function(n)
				require("mini.bufremove").delete(n)
			end,
			hover = {
				enabled = true,
				delay = 100,
				reveal = { "close" },
			},
			offsets = {
				{
					filetype = "nvim-undotree",
					text = "UndoTree",
					separator = true,
				},
			},
		},
	},
	config = function(_, opts)
		require("bufferline").setup(opts)

		vim.keymap.set("n", "<leader>bp", vim.cmd.BufferLinePick, { desc = "Buffer Pick" })
		vim.keymap.set("n", "<leader>1", "<Cmd>BufferLineGoToBuffer 1<CR>", { desc = "Buffer 1" })
		vim.keymap.set("n", "<leader>2", "<Cmd>BufferLineGoToBuffer 2<CR>", { desc = "Buffer 2" })
		vim.keymap.set("n", "<leader>3", "<Cmd>BufferLineGoToBuffer 3<CR>", { desc = "Buffer 3" })
		vim.keymap.set("n", "<leader>4", "<Cmd>BufferLineGoToBuffer 4<CR>", { desc = "Buffer 4" })
		vim.keymap.set("n", "<leader>5", "<Cmd>BufferLineGoToBuffer 5<CR>", { desc = "Buffer 5" })
		vim.keymap.set("n", "<leader>6", "<Cmd>BufferLineGoToBuffer 6<CR>", { desc = "Buffer 6" })
		vim.keymap.set("n", "<leader>7", "<Cmd>BufferLineGoToBuffer 7<CR>", { desc = "Buffer 7" })
		vim.keymap.set("n", "<leader>8", "<Cmd>BufferLineGoToBuffer 8<CR>", { desc = "Buffer 8" })
		vim.keymap.set("n", "<leader>9", "<Cmd>BufferLineGoToBuffer 9<CR>", { desc = "Buffer 9" })
		vim.keymap.set("n", "<leader>$", "<Cmd>BufferLineGoToBuffer -1<CR>", { desc = "Buffer Last" })
		vim.keymap.set("n", "<Tab>", "<Cmd>BufferLineCycleNext<CR>", { desc = "Buffer Next" })
		vim.keymap.set("n", "<S-Tab>", "<Cmd>BufferLineCyclePrev<CR>", { desc = "Buffer Previous" })
		-- <Tab> and <C-i> are the same byte in legacy terminals; mapping <C-i> to itself keeps
		-- "jump forward" working wherever the terminal can tell the two apart
		vim.keymap.set("n", "<C-i>", "<C-i>", { desc = "Jump Forward" })
		vim.keymap.set("n", "<leader>bc", function()
			require("mini.bufremove").delete()
		end, { desc = "Buffer Close" })
		vim.keymap.set("n", "<leader>bx", "<Cmd>BufferLinePickClose<CR>", { desc = "Buffer Pick to Close" })
	end,
}
