vim.g.mapleader = " "
vim.g.maplocalleader = " "

vim.keymap.set("n", "<leader><leader>", function()
	vim.cmd("so")
end)

-- Fix fn+arrow keys in tmux (they send Find/Select instead of Home/End)
vim.keymap.set({ "n", "v" }, "<Find>", "^", { noremap = true, silent = true })       -- fn+left -> beginning of line
vim.keymap.set("i", "<Find>", "<C-o>^", { noremap = true, silent = true })           -- fn+left in insert mode
vim.keymap.set({ "n", "v" }, "<Select>", "$", { noremap = true, silent = true })     -- fn+right -> end of line
vim.keymap.set("i", "<Select>", "<C-o>$", { noremap = true, silent = true })         -- fn+right in insert mode

-- Fix option+arrow for word navigation
-- opt+left sends 'b' and opt+right sends 'f' by default with macos-option-as-alt
vim.keymap.set({ "n", "v" }, "<M-b>", "b", { noremap = true, silent = true })        -- opt+left -> backward word
vim.keymap.set("i", "<M-b>", "<C-o>b", { noremap = true, silent = true })            -- opt+left in insert mode
vim.keymap.set({ "n", "v" }, "<M-f>", "w", { noremap = true, silent = true })        -- opt+right -> forward word
vim.keymap.set("i", "<M-f>", "<C-o>w", { noremap = true, silent = true })            -- opt+right in insert mode

-- option+backspace -> delete word backward. Neovim's TUI already decodes ESC+DEL as <M-BS>;
-- mapping <Esc><BS> would make <Esc> wait 'timeoutlen' in insert mode, and <Char-0x7F> is plain backspace.
vim.keymap.set("i", "<M-BS>", "<C-w>", { noremap = true, silent = true })
