return {
	"theprimeagen/harpoon",
	branch = "harpoon2",
	dependencies = { "nvim-lua/plenary.nvim" },
	keys = function()
		local keys = {
			{ "<leader>ha", function() require("harpoon"):list():add() end, desc = "Harpoon Add File" },
			{ "<leader>hu", function() require("harpoon"):list():remove() end, desc = "Harpoon Unmark File" },
			{
				"<C-e>",
				function()
					local harpoon = require("harpoon")
					harpoon.ui:toggle_quick_menu(harpoon:list())
				end,
				desc = "Harpoon Menu",
			},
		}
		for i = 1, 9 do
			table.insert(keys, {
				"<C-" .. i .. ">",
				function() require("harpoon"):list():select(i) end,
				desc = "Harpoon Navigate to " .. i,
			})
		end
		return keys
	end,
	config = function()
		require("harpoon"):setup()
	end,
}
