-- Conversa com o app: lê um pedido JSON por linha e responde com uma linha JSON. Toda a conta é do Path of Building 2 (pasta pob, MIT).
-- a pasta de trabalho é a pob; só caminhos relativos, porque no Windows o Lua não abre caminhos com acento
local dir = '.'
package.path = dir .. '/lib/?.lua;' .. dir .. '/lib/?/init.lua;' .. dir .. '/?.lua'
local real, out = print, io.stdout
print = function(...) local t = {} for i = 1, select('#', ...) do t[i] = tostring((select(i, ...))) end io.stderr:write(table.concat(t, '\t'), '\n') end
ConPrintf = function(...) end
function _opt(o, k) if o == nil then return nil end return o[k] end
local U = {}; for k, v in pairs(string) do U[k] = v end
U.next = function(s, i, n) i = (i or 1) + (n or 1); while i <= #s and s:byte(i) >= 128 and s:byte(i) < 192 do i = i + 1 end return i end
U.char = string.char; U.reverse = function(s) local t = {} for c in s:gmatch('[%z\1-\127\194-\244][\128-\191]*') do table.insert(t, 1, c) end return table.concat(t) end
package.loaded['lua-utf8'] = U
-- arranque sem janela, sem rede e sem gravar arquivos
dofile('_SimpleGraphic.def.lua')
function GetVirtualScreenSize() return 1920, 1080 end
ConPrintf = function() end
__callbackTable__ = {}
function runCallback(name, ...) if __callbackTable__[name] then return __callbackTable__[name](...) elseif __mainObject__ and __mainObject__[name] then return __mainObject__[name](__mainObject__, ...) end end
local req = require
function require(n) if n == 'lcurl.safe' or n == 'lua-profiler' then return nil end return req(n) end
dofile('Launch.lua')
__mainObject__.CheckForUpdate = function() end
runCallback('OnInit'); runCallback('OnFrame')
if __mainObject__.promptMsg then io.stderr:write(tostring(__mainObject__.promptMsg), '\n'); os.exit(2) end
main = __mainObject__.main
main.SaveSettings = function() end
local json = require('dkjson')
API = dofile('../api.lua')
local function send(t) out:write(json.encode(t), '\n'); out:flush() end
send({ ready = true })
for line in io.lines() do
	local q = json.decode(line)
	if q then
		local ok, r = xpcall(function() return API[q.op](q.a or {}) end, function(e) return tostring(e) .. '\n' .. debug.traceback() end)
		if ok then send({ id = q.id, r = r == nil and json.null or r }) else send({ id = q.id, e = r }) end
	end
end
