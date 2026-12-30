return {
	"okuuva/auto-save.nvim",
	event = { "InsertLeave", "TextChanged" },
	opts = {},
	init = function()
		-- Auto-save writes with autocmds on, so BufWritePre would format (and trim whitespace)
		-- mid-edit. conform checks this flag and formats only on a manual :w.
		local group = vim.api.nvim_create_augroup("autosave_no_format", { clear = true })
		vim.api.nvim_create_autocmd("User", {
			group = group,
			pattern = "AutoSaveWritePre",
			callback = function()
				vim.g.autosave_writing = true
			end,
		})
		vim.api.nvim_create_autocmd("User", {
			group = group,
			pattern = "AutoSaveWritePost",
			callback = function()
				vim.g.autosave_writing = false
			end,
		})
	end,
}
