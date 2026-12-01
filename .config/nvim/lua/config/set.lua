vim.opt.guicursor = "n-v-c:block,i-ci-ve:ver35-Cursor,r-cr:hor20,o:hor50"

vim.opt.nu = true
vim.opt.relativenumber = true

vim.opt.tabstop = 4
vim.opt.softtabstop = 4
vim.opt.shiftwidth = 4
vim.opt.expandtab = true
vim.opt.smartindent = true

vim.opt.wrap = true
vim.opt.linebreak = true
vim.opt.textwidth = 120

vim.opt.swapfile = false
vim.opt.backup = false
vim.opt.undodir = vim.fn.stdpath("data") .. "/undo"
vim.opt.undofile = true

vim.opt.hlsearch = false
vim.opt.incsearch = true

vim.opt.scrolloff = 8
vim.opt.signcolumn = "yes"
vim.opt.isfname:append("@-@")

vim.opt.updatetime = 50

vim.opt.termguicolors = true

-- Enable mouse support for better selection
vim.opt.mouse = "a"

vim.opt.signcolumn = "yes"

-- Completion settings
vim.opt.completeopt = { "menu", "menuone", "noselect" }

-- Note: no vim.paste override needed — Neovim's bracketed paste goes through
-- nvim_put(), which never applies autoindent/smartindent/indentexpr.
