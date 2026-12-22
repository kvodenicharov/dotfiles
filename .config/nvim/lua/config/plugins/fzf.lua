return {
	"ibhagwan/fzf-lua",
	cmd = "FzfLua",
	keys = {
		{ "<leader>ff", "<cmd>FzfLua files<CR>", desc = "Find Files" },
		{ "<leader>fp", "<cmd>FzfLua git_files<CR>", desc = "Find Git Files" },
		{ "<leader>fm", "<cmd>FzfLua git_status<CR>", desc = "Find Modified Files" },
		{ "<leader>fg", "<cmd>FzfLua live_grep<CR>", desc = "Find w/ Grep" },
		{ "<leader>fx", "<cmd>FzfLua treesitter<CR>", desc = "Find TS" },
		{ "<leader>fv", "<cmd>FzfLua nvim_options<CR>", desc = "Find Vim Opts" },
		{ "<leader>fc", "<cmd>FzfLua command_history<CR>", desc = "Find Commands" },
		{ "<leader>fh", "<cmd>FzfLua helptags<CR>", desc = "Find Help" },
		{ "<leader>fb", "<cmd>FzfLua buffers<CR>", desc = "Find Buffers" },
		{ "<leader>fd", "<cmd>FzfLua diagnostics_document<CR>", desc = "Find Diagnostics" },
		{ "<leader>fs", "<cmd>FzfLua lsp_document_symbols<CR>", desc = "Find Symbols" },
		{ "<leader>fR", "<cmd>FzfLua resume<CR>", desc = "Find Resume" },
	},
	opts = {
		winopts = { height = 0.95, width = 0.9 },
		files = {
			hidden = true,
			fd_opts = "--color=never --type f --hidden --follow --exclude .git",
		},
		grep = {
			hidden = true,
			rg_opts = "--column --line-number --no-heading --color=always --smart-case --hidden --glob '!**/.git/*' --max-columns=4096 -e",
		},
	},
	config = function(_, opts)
		local fzf = require("fzf-lua")
		fzf.setup(opts)
		fzf.register_ui_select() -- vim.ui.select (code actions etc.) through fzf-lua
	end,
}
