-- 📖 Startup quote from my Goodreads Kindle Notes & Highlights.
--
-- Synced from https://www.goodreads.com/notes/<GOODREADS_USER> (no login needed):
--   /notes/<id>/load_more  -> JSON list of annotated books (paged by next_token)
--   each book's readingNotesUrl -> HTML page with all its shared highlights
-- Cached in stdpath("data")/quotes.json and refreshed in the background once a day,
-- so startup never waits on the network and offline still works.
--
-- :Quote shows a random one, :QuoteSync refreshes now.

local GOODREADS_USER = "51386199"
local REFRESH_AFTER = 24 * 60 * 60
local WIDTH = 64
local store = vim.fn.stdpath("data") .. "/quotes.json"

local entities = {
	amp = "&", lt = "<", gt = ">", quot = '"', apos = "'", nbsp = " ",
	ldquo = "“", rdquo = "”", lsquo = "‘", rsquo = "’",
	hellip = "…", mdash = "—", ndash = "–",
}

local function decode(s)
	s = s:gsub("&#x(%x+);", function(h) return vim.fn.nr2char(tonumber(h, 16)) end)
	s = s:gsub("&#(%d+);", function(d) return vim.fn.nr2char(tonumber(d)) end)
	return (s:gsub("&(%a+);", function(name) return entities[name] end))
end

local function clean(s)
	s = decode(s:gsub("<br%s*/?>", "\n"):gsub("<[^>]+>", ""))
	local lines = {}
	for line in (s .. "\n"):gmatch("(.-)\n") do
		line = vim.trim(line:gsub("%s+", " "))
		if line ~= "" then table.insert(lines, line) end
	end
	return table.concat(lines, "\n")
end

local function read_store()
	local f = io.open(store, "r")
	if not f then return { quotes = {} } end
	local ok, data = pcall(vim.json.decode, f:read("*a"))
	f:close()
	return ok and type(data) == "table" and type(data.quotes) == "table" and data or { quotes = {} }
end

local function write_store(quotes, complete)
	local f = assert(io.open(store, "w"))
	f:write(vim.json.encode({ synced_at = os.time(), complete = complete, quotes = quotes }))
	f:close()
end

--- GET a URL with curl; cb(body) on the main loop, body = nil on failure.
--- Goodreads occasionally hangs a request with no response, so time out fast and retry.
local function fetch(url, cb)
	vim.system({
			"curl", "-fsSL", "--max-time", "8", "--retry", "3", "--retry-all-errors", "--retry-delay", "1",
			"-A", "Mozilla/5.0", "-H", "Accept: application/json, text/html", url,
		},
		{ text = true },
		vim.schedule_wrap(function(res) cb(res.code == 0 and res.stdout or nil) end)
	)
end

--- Fetch all highlights. cb(quotes, failed_titles) or cb(nil, err).
--- A book that still fails after retries keeps its highlights from the previous sync.
local function sync(cb)
	local books, quotes, failed = {}, {}, {}
	local previous = {}
	for _, q in ipairs(read_store().quotes) do
		previous[q.book] = previous[q.book] or {}
		table.insert(previous[q.book], q)
	end

	local function fetch_book(i)
		local book = books[i]
		if not book then
			if #failed == #books then return cb(nil, "couldn't fetch any book's highlights") end
			write_store(quotes, #failed == 0)
			return cb(quotes, failed)
		end
		local title = vim.trim(decode(book.title):gsub("%s*%b()$", "")) -- drop "(Series, #1)"
		fetch(book.readingNotesUrl, function(html)
			if html then
				for text in html:gmatch("noteHighlightTextContainer__highlightText'>(.-)</div>") do
					text = clean(text)
					if text ~= "" then
						table.insert(quotes, { text = text, book = title, author = book.authorName })
					end
				end
			else
				table.insert(failed, title)
				vim.list_extend(quotes, previous[title] or {})
			end
			fetch_book(i + 1)
		end)
	end

	local function fetch_books(token)
		local url = ("https://www.goodreads.com/notes/%s/load_more"):format(GOODREADS_USER)
		if token then url = url .. "?start_token=" .. vim.uri_encode(token) end
		fetch(url, function(body)
			local ok, data = pcall(vim.json.decode, body or "")
			if not ok or type(data) ~= "table" or type(data.annotated_books_collection) ~= "table" then
				return cb(nil, "couldn't fetch the list of annotated books")
			end
			for _, b in ipairs(data.annotated_books_collection) do
				if b.readingNotesUrl and (b.sharedCount or 0) > 0 then table.insert(books, b) end
			end
			if type(data.next_token) == "string" and data.next_token ~= "" then
				fetch_books(data.next_token)
			else
				fetch_book(1)
			end
		end)
	end

	fetch_books()
end

local function wrap(text)
	local out = {}
	for para in (text .. "\n"):gmatch("(.-)\n") do
		local line = ""
		for word in para:gmatch("%S+") do
			if line ~= "" and vim.fn.strdisplaywidth(line .. " " .. word) > WIDTH then
				table.insert(out, line)
				line = word
			else
				line = line == "" and word or (line .. " " .. word)
			end
		end
		table.insert(out, line)
	end
	return out
end

local function show(q)
	-- highlights of dialogue may already open and/or close with a quote mark; don't double them
	local function has(check, marks)
		for _, m in ipairs(marks) do
			if check(q.text, m) then return true end
		end
	end
	local open = has(vim.startswith, { "“", "‘", '"' }) and "" or "“"
	local close = has(vim.endswith, { "”", "’", '"' }) and "" or "”"
	local lines = wrap(open .. q.text .. close)
	local source = q.book and q.author and (q.book .. ", " .. q.author) or q.book or q.author
	if source then
		table.insert(lines, "")
		table.insert(lines, "— " .. source)
	end
	-- ~240 words/min reading speed plus time to notice the popup, between 6s and 30s
	local words = select(2, q.text:gsub("%S+", ""))
	local timeout = math.min(30000, math.max(6000, 3000 + words * 250))
	vim.notify(table.concat(lines, "\n"), vim.log.levels.INFO, { title = "📖 Quote", timeout = timeout })
end

local function show_random(quotes)
	if #quotes == 0 then return false end
	math.randomseed(vim.uv.hrtime())
	show(quotes[math.random(#quotes)])
	return true
end

vim.api.nvim_create_user_command("Quote", function()
	if not show_random(read_store().quotes) then
		vim.notify("No quotes cached yet — run :QuoteSync", vim.log.levels.WARN, { title = "📖 Quote" })
	end
end, { desc = "Show a random Goodreads highlight" })

vim.api.nvim_create_user_command("QuoteSync", function()
	sync(function(quotes, failed)
		if not quotes then
			return vim.notify("Sync failed: " .. failed, vim.log.levels.WARN, { title = "📖 Quotes" })
		end
		local msg = ("Synced %d highlights"):format(#quotes)
		if #failed > 0 then msg = msg .. "\nKept previous highlights for: " .. table.concat(failed, ", ") end
		vim.notify(msg, #failed > 0 and vim.log.levels.WARN or vim.log.levels.INFO, { title = "📖 Quotes" })
	end)
end, { desc = "Sync Goodreads Kindle highlights now" })

-- noice (which turns vim.notify into toasts) loads on VeryLazy and hooks vim.notify one
-- tick later; notifying any earlier lands in the message area with a "Press ENTER" prompt.
vim.api.nvim_create_autocmd("User", {
	pattern = "VeryLazy",
	once = true,
	callback = function()
		vim.schedule(function()
			local data = read_store()
			local shown = show_random(data.quotes)
			if not data.complete or os.time() - (tonumber(data.synced_at) or 0) > REFRESH_AFTER then
				-- quiet background refresh; on the very first run, show a quote once it lands
				sync(function(quotes)
					if quotes and not shown then show_random(quotes) end
				end)
			end
		end)
	end,
})
