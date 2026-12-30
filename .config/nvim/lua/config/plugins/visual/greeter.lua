return {
	"goolord/alpha-nvim",
	event = "VimEnter",
	config = function()
		local theme = require("alpha.themes.theta")
		theme.file_icons.provider = "mini"

		theme.header.val = {
			[[                       | | / /                            ]],
			[[                     \         /                          ]],
			[[                    \__   ____  /                         ]],
			[[                   /   \ /    \  |                        ]],
			[[   /|             /     |      \ \                        ]],
			[[  / |____________/     /        | |_____________///////// ]],
			[[ <  |____________|     |        |(______________       () ]],
			[[  \ |           /   () | ()     | |             \\\\\\\\\ ]],
			[[   \|           |    __|__      | |                       ]],
			[[               _|___/___  \___  | |                       ]],
			[[         __----         ----__\---\_                      ]],
			[[        /                        __ |                     ]],
			[[        \____-------------______/  \                      ]],
			[[           \_____| /____________                          ]],
			[[                 |/  |   |                                ]],
			[[                     |   |                                ]],
		}

		local alpha = require("alpha")
		alpha.setup(theme.config)
	end,
}
