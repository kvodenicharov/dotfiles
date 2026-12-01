return {
	"gbprod/substitute.nvim",
	keys = {
		{ "s", function() require("substitute").operator() end, desc = "Substitute (operator)" },
		{ "ss", function() require("substitute").line() end, desc = "Substitute Line" },
		{ "S", function() require("substitute").eol() end, desc = "Substitute to EOL" },
		{ "s", function() require("substitute").visual() end, mode = "x", desc = "Substitute Selection" },
	},
	opts = {
		on_substitute = function()
			vim.cmd('echo "Substitution done"')
		end,
	},
}
