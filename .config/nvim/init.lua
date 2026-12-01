require("config.set")
require("config.remap")
require("config.lazy")

-- Built-in undo tree (Neovim 0.12). Must come after lazy.nvim, which resets 'runtimepath'.
vim.cmd.packadd("nvim.undotree")
vim.keymap.set("n", "<leader>u", "<cmd>Undotree<CR>", { desc = "Undo Tree Toggle" })

-- Create an augroup to avoid duplicating autocmds
local yank_group = vim.api.nvim_create_augroup("highlight_yank", { clear = true })

vim.api.nvim_create_autocmd("TextYankPost", {
	group = yank_group,
	callback = function()
		vim.hl.on_yank({ higroup = "IncSearch", timeout = 200 })
	end,
})
