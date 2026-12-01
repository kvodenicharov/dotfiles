-- 🎭 Startup dad joke (async, so a slow or missing network never blocks startup)
vim.api.nvim_create_autocmd("VimEnter", {
	once = true,
	callback = function()
		vim.system(
			{ "curl", "-fsS", "--max-time", "3", "-H", "Accept: application/json", "https://icanhazdadjoke.com/" },
			{ text = true },
			vim.schedule_wrap(function(res)
				local ok, data = pcall(vim.json.decode, res.stdout or "")
				if res.code ~= 0 or not ok or type(data) ~= "table" or not data.joke then
					return
				end
				vim.notify("🎭 " .. data.joke, vim.log.levels.INFO, { title = "Dad Joke of the Day", timeout = 8000 })
			end)
		)
	end,
})
