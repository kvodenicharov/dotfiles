return {
	{
		"3rd/image.nvim",
		ft = { "markdown", "norg" },
		build = false, -- so that it doesn't build the rock https://github.com/3rd/image.nvim/issues/91#issuecomment-2453430239
		opts = { processor = "magick_cli" },
	},
	{
		"3rd/diagram.nvim",
		ft = { "markdown", "norg" },
		dependencies = {
			"3rd/image.nvim",
		},
		config = function()
			require("diagram").setup({
				integrations = {
					require("diagram.integrations.markdown"),
					require("diagram.integrations.neorg"),
				},
				renderer_options = {
					mermaid = {
						background = "transparent",
						theme = "dark",
						scale = 2,
					},
				},
			})
		end,
	},
}
