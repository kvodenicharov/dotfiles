return {
	"mfussenegger/nvim-lint",
	event = { "BufReadPost", "BufNewFile", "BufWritePost" },
	dependencies = { "rshkarin/mason-nvim-lint" },
	config = function()
		local lint = require("lint")
		lint.linters_by_ft = {
			javascript = { "eslint_d" },
			typescript = { "eslint_d" },
			javascriptreact = { "eslint_d" },
			typescriptreact = { "eslint_d" },
			svelte = { "eslint_d" },
			php = { "phpstan", "phpcs" },
			sh = { "shellcheck" },
		}

		require("mason-nvim-lint").setup({
			automatic_installation = true,
			quiet_mode = false,
			ignore_install = { "janet", "ruby", "inko", "clj-kondo" },
		})

		-- Lint automatically instead of on a keymap
		vim.api.nvim_create_autocmd({ "BufReadPost", "BufWritePost", "InsertLeave" }, {
			group = vim.api.nvim_create_augroup("lint", { clear = true }),
			callback = function()
				lint.try_lint()
			end,
		})

		vim.keymap.set("n", "<leader>cl", lint.try_lint, { desc = "Lint Buffer" })
	end,
}
