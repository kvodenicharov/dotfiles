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
vim.opt.ignorecase = true -- case-insensitive search...
vim.opt.smartcase = true -- ...unless the pattern has a capital
vim.opt.inccommand = "split" -- live preview of :s in a split, including off-screen matches

vim.opt.scrolloff = 8
vim.opt.signcolumn = "yes"
vim.opt.isfname:append("@-@")

vim.opt.updatetime = 50

vim.opt.termguicolors = true

-- Enable mouse support for better selection
vim.opt.mouse = "a"
vim.opt.mousemoveevent = true -- bufferline's hover (close button) needs mouse-move events

-- Yank/paste through the system clipboard
vim.opt.clipboard = "unnamedplus"

-- New splits open to the right and below
vim.opt.splitright = true
vim.opt.splitbelow = true

-- Default border for every floating window (hover, signature help, ...)
vim.opt.winborder = "rounded"

-- Folds from treesitter, all open by default; foldtext "" keeps syntax highlighting on the fold line
vim.opt.foldmethod = "expr"
vim.opt.foldexpr = "v:lua.vim.treesitter.foldexpr()"
vim.opt.foldtext = ""
vim.opt.foldlevel = 99
vim.opt.foldlevelstart = 99

-- Diagnostics: Neovim 0.11+ no longer shows them inline by default
vim.diagnostic.config({
	virtual_text = { spacing = 2, source = "if_many" },
	severity_sort = true,
	float = { border = "rounded", source = "if_many" },
})

-- Note: no vim.paste override needed — Neovim's bracketed paste goes through
-- nvim_put(), which never applies autoindent/smartindent/indentexpr.
