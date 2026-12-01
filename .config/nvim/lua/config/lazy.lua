-- Bootstrap lazy.nvim
local lazypath = vim.fn.stdpath("data") .. "/lazy/lazy.nvim"
if not (vim.uv or vim.loop).fs_stat(lazypath) then
	local lazyrepo = "https://github.com/folke/lazy.nvim.git"
	local out = vim.fn.system({ "git", "clone", "--filter=blob:none", "--branch=stable", lazyrepo, lazypath })
	if vim.v.shell_error ~= 0 then
		vim.api.nvim_echo({
			{ "Failed to clone lazy.nvim:\n", "ErrorMsg" },
			{ out, "WarningMsg" },
			{ "\nPress any key to exit..." },
		}, true, {})
		vim.fn.getchar()
		os.exit(1)
	end
end
vim.opt.rtp:prepend(lazypath)

require("lazy").setup({
	spec = {
		{ import = "config.plugins" },
		{ import = "config.plugins.lsp" },
		{ import = "config.plugins.qol" },
		{ import = "config.plugins.visual" },
		{ import = "config.plugins.org" },
	},
	install = { colorscheme = { "catppuccin" } },
	checker = {
		enabled = true,
		notify = true,
		frequency = 86400, -- Every day
	},
	change_detection = { notify = false },
	performance = {
		rtp = {
			-- Built-in plugins this config never uses (mini.files replaces netrw)
			disabled_plugins = { "gzip", "netrwPlugin", "tarPlugin", "tohtml", "tutor", "zipPlugin" },
		},
	},
})
