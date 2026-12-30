return {
	"nvim-mini/mini.nvim",
	version = false,
	lazy = false,
	priority = 900, -- icons must exist before bufferline/lualine/alpha load
	config = function()
		-- Icons for everything; also answers require("nvim-web-devicons") for plugins that ask for it
		local icons = require("mini.icons")
		icons.setup()
		icons.mock_nvim_web_devicons()

		-- Text objects: a/i + ( [ { " ' ` t(ag) f(unction call) a(rgument) q(uote) b(racket),
		-- plus an/in (next) and al/il (last), e.g. `cina` = change inside next argument
		require("mini.ai").setup({ n_lines = 500 })

		-- Surround, with the nvim-surround keys it replaces: ys{motion}{char}, ds{char},
		-- cs{old}{new}, yss for the line and S in visual mode
		require("mini.surround").setup({
			mappings = {
				add = "ys",
				delete = "ds",
				replace = "cs",
				find = "",
				find_left = "",
				highlight = "",
				update_n_lines = "",
				suffix_last = "",
				suffix_next = "",
			},
			search_method = "cover_or_next",
		})
		vim.keymap.del("x", "ys")
		vim.keymap.set(
			"x",
			"S",
			[[:<C-u>lua MiniSurround.add('visual')<CR>]],
			{ silent = true, desc = "Surround Selection" }
		)
		vim.keymap.set("n", "yss", "ys_", { remap = true, desc = "Surround Line" })

		-- Auto-close brackets and quotes (replaces nvim-autopairs)
		require("mini.pairs").setup()

		-- Operators (replaces substitute.nvim): s{motion} / ss / visual s put the register over
		-- the text without yanking it; gm duplicates, gs sorts, g= evaluates.
		-- Exchange is off: its default gx would shadow the built-in "open URL under cursor".
		require("mini.operators").setup({
			replace = { prefix = "s" },
			exchange = { prefix = "" },
		})
		vim.keymap.set("n", "S", "s$", { remap = true, desc = "Substitute to EOL" })

		-- gS toggles between a one-line and a one-item-per-line argument list / table / array
		require("mini.splitjoin").setup()

		-- Delete a buffer without closing its window (see visual/bufferline.lua)
		require("mini.bufremove").setup()

		local files = require("mini.files")

		files.setup({
			windows = {
				preview = false,
				width_preview = 100,
			},
			mappings = {
				close = "q",
				go_in = "l",
				go_in_plus = "L",
				go_out = "h",
				go_out_plus = "H",
				mark_goto = "'",
				mark_set = "m",
				reset = "<BS>",
				reveal_cwd = "2",
				show_help = "g?",
				synchronize = "=",
				trim_left = "<",
				trim_right = ">",
			},
		})

		vim.keymap.set("n", "<leader>fe", "<cmd>lua MiniFiles.open()<CR>", { desc = "File Explorer" })

		local function open_file_in_split(vertical)
			return function()
				local entry = files.get_fs_entry()
				local is_file = entry and entry.fs_type == "file"
				if is_file then
					vim.api.nvim_win_call(files.get_explorer_state().target_window, function()
						vim.cmd.split({ mods = { split = "belowright", vertical = vertical } })
						files.set_target_window(vim.api.nvim_get_current_win())
					end)
				end

				files.go_in()
				files.close()
			end
		end

		vim.keymap.set("n", "<leader>fr", function()
			if files.close() then
				return
			end
			-- Unnamed and special buffers (dashboard, terminal, not-yet-written files) have
			-- no path on disk, which mini.files rejects: fall back to the working directory.
			local path = vim.api.nvim_buf_get_name(0)
			if path ~= "" and vim.uv.fs_stat(path) then
				files.open(path)
				files.reveal_cwd()
			else
				files.open()
			end
		end, { desc = "File Explorer (current file)" })

		vim.api.nvim_create_autocmd("User", {
			pattern = "MiniFilesBufferCreate",
			callback = function(args)
				local buf_id = args.data.buf_id

				vim.api.nvim_buf_set_keymap(buf_id, "n", "<C-v>", "", {
					callback = open_file_in_split(true),
					desc = "File Explorer - Open in Vertical Split",
				})

				vim.api.nvim_buf_set_keymap(buf_id, "n", "<C-x>", "", {
					callback = open_file_in_split(false),
					desc = "File Explorer - Open in Horizontal Split",
				})
			end,
		})
	end,
}
