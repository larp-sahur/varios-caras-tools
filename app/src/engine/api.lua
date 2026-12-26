-- Pedidos da aba Building. Só edita e lê a build carregada no motor; quem desenha é o app.
local A = {}
local calcLibOK = calcLib
local function B() return main.modes.BUILD end
local function frame() B().buildFlag = true; runCallback('OnFrame'); if __mainObject__.promptMsg then local m = __mainObject__.promptMsg; __mainObject__.promptMsg = nil; error(StripEscapes(tostring(m)), 0) end end
local undo, redo, cur = {}, {}, nil
local function xml() return B():SaveDB('x') end
local function mark() local x = xml(); if x ~= cur then if cur then undo[#undo + 1] = cur; if #undo > 60 then table.remove(undo, 1) end end cur = x; redo = {} end end
local function open(x) main:SetMode('BUILD', false, 'x', x); runCallback('OnFrame'); if not B().spec then error('bad build', 0) end end
local function lines(t) local o = {} for _, l in ipairs(t.lines) do if l.text and l.text:match('%S') then o[#o + 1] = l.text end end return o end
local function tip() return new('Tooltip'):Tooltip() end
local function calc() return B().calcsTab:GetMiscCalculator() end
local function compare(out, base, head, n) local t = tip(); B():AddStatComparesToTooltip(t, base, out, head or '', n); return lines(t) end
local function str(v) if type(v) == 'function' then local ok, r = pcall(v); v = ok and r or nil end return type(v) == 'string' and v or nil end
local arr = function(t) return setmetatable(t or {}, { __jsontype = 'array' }) end

-- ---- estado
local function statRows()
	local o = arr()
	for _, r in ipairs(B().controls.statBox.list) do
		if r[1] then o[#o + 1] = { l = r[1], v = r[2], b = r.breakdown and { key = r.breakdown, actor = r.actorName, mods = r.modNames } or nil, c = r.align == 'CENTER_X' or nil } elseif #o > 0 and not o[#o].sep then o[#o].sep = true end
	end
	return o
end
local function gemOf(g)
	local d, e = g.gemData, g.grantedEffect or (g.gemData and g.gemData.grantedEffect)
	return { n = g.nameSpec, id = g.gemId, lvl = g.level, q = g.quality or 0, on = g.enabled ~= false, count = g.count or 1, sup = e and e.support and true or false, err = g.errMsg and StripEscapes(g.errMsg) or nil, max = d and d.naturalMaxLevel, color = e and e.color, cor = g.corrupted or nil }
end
local function dropdown(c) if not c or not c.shown or #c.list < 2 then return nil end local l = arr() for i, v in ipairs(c.list) do l[i] = StripEscapes(type(v) == 'table' and (v.label or '') or tostring(v)) end return { l = l, sel = c.selIndex } end
local function skills()
	local b, o = B(), arr()
	for i, g in ipairs(b.skillsTab.socketGroupList) do
		local gems = arr(); for k, x in ipairs(g.gemList) do gems[k] = gemOf(x) end
		o[i] = { label = g.label or '', name = StripEscapes(g.displayLabel or ''), on = g.enabled ~= false, full = g.includeInFullDPS and true or false, slot = g.slot, src = g.source, fixed = g.source and true or nil, gems = gems, s1 = g.set1, s2 = g.set2, count = g.groupCount or 1 }
	end
	local c = b.controls
	return { l = o, main = b.mainSocketGroup, skill = dropdown(c.mainSkill), part = dropdown(c.mainSkillPart), set = dropdown(c.statSet), minion = dropdown(c.mainSkillMinion), mskill = dropdown(c.mainSkillMinionSkill), stages = c.mainSkillStageCount.shown and c.mainSkillStageCount.buf or nil, mines = c.mainSkillMineCount.shown and c.mainSkillMineCount.buf or nil }
end
local function items()
	local b, t = B(), arr(); local it = b.itemsTab
	for _, id in ipairs(it.itemOrderList) do local x = it.items[id]; if x then local s = it:GetEquippedSlotForItem(x); t[#t + 1] = { id = id, name = x.title or x.name, base = x.baseName, rarity = x.rarity, type = x.type, slot = s and s.slotName or nil } end end
	local sl = arr()
	for _, s in ipairs(it.orderedSlots) do
		local shown = s.nodeId and b.spec.allocNodes[s.nodeId] ~= nil or (not s.nodeId and s:IsShown())
		if shown then sl[#sl + 1] = { n = s.slotName, label = StripEscapes(str(s.label) or s.slotName), id = s.selItemId or 0, node = s.nodeId, act = s.active, flask = (s.slotName:match('^Flask') or s.slotName:match('^Charm')) and true or nil } end
	end
	return { l = t, slots = sl, set = it.activeItemSet.weaponSet or 1 }
end
local function tree()
	local s = B().spec; local used, asc, _, sock, w1, w2 = s:CountAllocNodes(); local cls = arr()
	for id, c in pairs(s.tree.classes) do local as = arr() for i, a in pairs(c.classes or {}) do if i ~= 0 then as[#as + 1] = { id = i, n = a.name } end end table.sort(as, function(x, y) return x.n < y.n end); cls[#cls + 1] = { id = id, n = c.name, asc = as } end
	table.sort(cls, function(x, y) return x.n < y.n end)
	local lv = B().characterLevel; local max = math.max(lv - 1, 0) + 24; local specs = arr() for i, x in ipairs(B().treeTab.specList) do specs[i] = StripEscapes(x.title or 'Default') end
	return { cls = s.curClassId, asc = s.curAscendClassId, classes = cls, used = used - math.min(w1, w2), ascUsed = asc, w1 = w1, w2 = w2, max = max, mode = s.allocMode or 0, specs = specs, spec = B().treeTab.activeSpec }
end
local function config(all)
	local b, o, sec = B(), arr(), nil; local ct = b.configTab; local set = ct.configSets[ct.activeConfigSetId]; local was = ct.toggleConfigs; ct.toggleConfigs = all and true or false
	for _, v in ipairs(require('Modules.ConfigOptions')) do
		if v.section then sec = v.section
		elseif v.var and v.type and v.type ~= 'text' and ct.varControls[v.var] then
			local c = ct.varControls[v.var]; local keep = set.input[v.var]; if keep ~= nil and v.type ~= 'list' then set.input[v.var] = nil end -- o motor sempre mostra o que tem valor: sem ele dá para saber se a build usa a opção
			local ok, shown = pcall(function() local s = c.shown; if type(s) == 'function' then return s(c) end return s ~= false end); set.input[v.var] = keep
			if (ok and shown) or (v.type == 'countAllowZero' and keep ~= nil) or set.input[v.var] ~= nil and set.input[v.var] ~= false and set.input[v.var] ~= ct:GetDefaultState(v.var, v.type) then
				local l; if v.type == 'list' then l = arr() for i, x in ipairs(v.list) do l[i] = { v = x.val, l = StripEscapes(x.label or tostring(x.val)) } end end
				local num = v.type ~= 'check' and v.type ~= 'list'; local ph = set.placeholder[v.var]; local val = set.input[v.var]; local top
				-- campo numérico não preenchido volta vazio, com o valor que o cálculo está usando ao lado
				if num and val == nil then if ph == nil then ph = ct:GetDefaultState(v.var, v.type) or 0 end elseif val == nil then val = ct:GetDefaultState(v.var, v.type) end
				if v.var == 'bloodwellChargesConsumed' then top = b.calcsTab.mainEnv.itemModDB.multipliers['ManaFlask2MaxCharges'] or 0; ph = top end
				o[#o + 1] = { s = sec, var = v.var, t = v.type, l = StripEscapes(v.label or v.var), list = l, v = val, ph = ph ~= nil and ph or nil, top = top, idle = not (ok and shown) or nil, tip = type(v.tooltip) == 'string' and StripEscapes(v.tooltip) or nil }
			end
		end
	end
	ct.toggleConfigs = was; local t = {} for _, x in ipairs(set.customModsList or {}) do if x.text and #x.text > 0 then t[#t + 1] = x.text end end
	return { l = o, custom = table.concat(t, '\n') }
end
local function warnings() local o = arr() for _, l in ipairs(B().controls.warnings.lines or {}) do o[#o + 1] = StripEscapes(l) end return o end
function A.state(a)
	local b = B(); return { xml = xml(), level = b.characterLevel, stats = statRows(), warn = warnings(), tree = tree(), items = items(), skills = skills(), config = config(a and a.all), notes = b.notesTab.lastContent or '', undo = #undo, redo = #redo }
end
local function done(a) frame(); mark(); return A.state(a) end

-- ---- abrir, desfazer
function A.new(a) undo, redo, cur = {}, {}, nil; open(nil); local s = B().spec; for id, c in pairs(s.tree.classes) do if c.name == a.cls then s:SelectClass(id); for i, x in pairs(c.classes) do if x.name == a.asc then s:SelectAscendClass(i) end end end end return A.level({ v = a.level or 90 }) end
function A.load(a) undo, redo, cur = {}, {}, nil; open(a.xml); return done(a) end
function A.undo() if #undo > 0 then redo[#redo + 1] = cur; cur = table.remove(undo); open(cur) end return A.state() end
function A.redo() if #redo > 0 then undo[#undo + 1] = cur; cur = table.remove(redo); open(cur) end return A.state() end
function A.level(a) local b = B(); b.characterLevel = math.max(1, math.min(100, tonumber(a.v) or 1)); b.characterLevelAutoMode = false; b.configTab:BuildModList(); return done(a) end
function A.notes(a) B().notesTab.controls.edit:SetText(a.v or ''); B().notesTab.lastContent = a.v or ''; mark(); return { ok = true } end

-- ---- árvore
function A.class(a) local s = B().spec; if a.cls and a.cls ~= s.curClassId then if s:CountAllocNodes() > 0 and not s:IsClassConnected(a.cls) then if a.keep then s:ConnectToClass(a.cls) else s:ResetNodes() end end s:SelectClass(a.cls) end if a.asc then s:SelectAscendClass(a.asc) end return done(a) end
function A.node(a)
	local s = B().spec; local n = s.nodes[a.id]; if not n then return A.state(a) end s.allocMode = a.mode or 0
	if n.alloc then s:DeallocNode(n) else if a.attr then for _, p in ipairs(n.path or {}) do if p.isAttribute then s.attributeIndex = s:GetAttributeIndexForNodeId(p.id, a.attr) or 1; break end end end s:AllocNode(n) end
	return done(a)
end
function A.attr(a) local s = B().spec; local n = s.nodes[a.id]; if n and n.isAttribute then local i = s:GetAttributeIndexForNodeId(a.id, a.attr) or 1; s:SwitchAttributeNode(a.id, i); s.attributeIndex = i; s:BuildAllDependsAndPaths() end return done(a) end
function A.variant(a) local s = B().spec; s:SwitchVariantNode(a.id, a.effect); s:BuildAllDependsAndPaths(); return done(a) end
function A.resetTree(a) B().spec:ResetNodes(); B().spec:BuildAllDependsAndPaths(); return done(a) end
function A.spec(a) B().treeTab:SetActiveSpec(a.i); return done(a) end
function A.hoverNode(a)
	local b = B(); local s = b.spec; local n = s.nodes[a.id]; if not n then return {} end s.allocMode = a.mode or 0
	local path, ids, set = nil, arr(), {}; if n.alloc then path = n.depends elseif n.path then path = s:GetEffectiveAllocationPath(n) or n.path end
	for _, p in ipairs(path or {}) do ids[#ids + 1] = p.id; set[p] = true end
	local o = { ids = ids, on = n.alloc and true or false, attr = n.isAttribute and true or nil, dist = #ids, reach = path ~= nil }; if a.quick or n.type == 'ClassStart' or n.type == 'AscendClassStart' then return o end
	local f, base = calc(); local key = n.alloc and 'removeNodes' or 'addNodes'
	if n.modKey ~= '' then o.one = compare(f({ [key] = { [n] = true } }), base) end
	if #ids > 1 then o.all = compare(f({ [key] = set }), base) end
	if n.isMultipleChoiceVariant then o.opts = arr() for i, x in ipairs(n.options) do o.opts[i] = { id = x.effectId, n = x.name or x.dn or tostring(i) } end end
	return o
end
function A.powerStats() local o = arr() for i, p in ipairs(data.powerStatList) do if not p.ignoreForNodes and p.stat then o[#o + 1] = { i = i, l = p.label } end end return o end
function A.power(a)
	local b = B(); local ct = b.calcsTab; ct.powerStat = data.powerStatList[a.i]; ct.nodePowerMaxDepth = a.depth or 8
	local co = coroutine.create(function() ct:PowerBuilder() end); while coroutine.status(co) ~= 'dead' do local ok, e = coroutine.resume(co); if not ok then error(e, 0) end end
	local o = arr(); for id, n in pairs(b.spec.nodes) do local p = n.power; if p and p.singleStat and p.singleStat > 0 and not n.alloc and n.path and not n.ascendancyName and n.pathDist and n.pathDist <= ct.nodePowerMaxDepth then o[#o + 1] = { id = id, n = n.dn, v = p.singleStat, d = n.pathDist, t = n.type } end end
	table.sort(o, function(x, y) return x.v > y.v end); return { l = o }
end

-- ---- itens
local draft
local function card(it) return { raw = it:BuildRaw() } end
local function slotFor(it, name) local t = B().itemsTab; if name then return t.slots[name] end local best for _, s in ipairs(t.orderedSlots) do if (not s.nodeId and s:IsShown() or s.nodeId and B().spec.allocNodes[s.nodeId]) and t:IsItemValidForSlot(it, s.slotName) then if s.selItemId == 0 then return s end best = best or s end end return best end
-- a lista de números do personagem para um resultado de cálculo qualquer
local function rowsOf(out) local b = B(); local box = b.controls.statBox; local keep = box.list; box.list = {}; local ok, e = pcall(b.AddDisplayStatList, b, b.displayStats, setmetatable({ output = out }, { __index = b.calcsTab.mainEnv.player }), 'Player'); local o = ok and statRows() or arr(); box.list = keep; for _, r in ipairs(o) do r.b = nil end return o end
local function itemCompare(it, st)
	local b, o = B(), arr(); local t = b.itemsTab; local f, base = calc(); local n = 0
	for _, s in ipairs(t.orderedSlots) do
		if n < 4 and (not s.nodeId and s:IsShown() or s.nodeId and b.spec.allocNodes[s.nodeId]) and t:IsItemValidForSlot(it, s.slotName) and not s.slotName:match('Swap') then
			n = n + 1; local mine = it.id and s.selItemId == it.id; local old = s.selItemId ~= 0 and t.items[s.selItemId]
			local rows; local ok, r = pcall(function() local out = f({ repSlotName = s.slotName, repItem = (not mine) and it or nil }); if st then rows = rowsOf(out) end return compare(out, base) end)
			o[#o + 1] = { slot = StripEscapes(str(s.label) or s.slotName), remove = mine or nil, old = old and not mine and old.name or nil, l = ok and r or arr(), st = rows }
		end
	end
	return o
end
function A.itemInfo(a) local t = B().itemsTab; local it = a.id and t.items[a.id] or new('Item'):Item(a.raw, a.unique and 'UNIQUE' or nil, a.unique); if not it or not it.base then return { bad = true } end if not a.id then it:BuildModList() end return { raw = it:BuildRaw(), cmp = a.nocmp and arr() or itemCompare(it) } end
-- comparação da busca: o que muda e a lista inteira de números com o item no lugar
function A.wear(a) local it = new('Item'):Item(a.raw); if not it.base then return { bad = true } end it:BuildModList(); return { cmp = itemCompare(it, true) } end
-- dano de arma como o jogo mostra, para a consulta de preço de um item importado
function A.weapon(a) local it = new('Item'):Item(a.raw); if not it.base then return { bad = true } end it:BuildModList(); local w = it.weaponData and it.weaponData[1]; local o = {}; if w then for _, k in ipairs({ 'Physical', 'Fire', 'Cold', 'Lightning', 'Chaos' }) do if (w[k .. 'Max'] or 0) > 0 then o[k] = { w[k .. 'Min'], w[k .. 'Max'] } end end o.aps = w.AttackRate; o.crit = w.CritChance end return o end
function A.worn() local _, base = calc(); return rowsOf(base) end
function A.equip(a) local t = B().itemsTab; local s = t.slots[a.slot]; if s then s:SetSelItemId(a.id or 0); t:PopulateSlots() end return done(a) end
function A.active(a) local s = B().itemsTab.slots[a.slot]; if s then s.active = a.v and true or false; B().itemsTab.activeItemSet[a.slot].active = s.active end return done(a) end
function A.delItem(a) local t = B().itemsTab; local x = t.items[a.id]; if x then t:DeleteItem(x) end return done(a) end
function A.addItem(a) local t = B().itemsTab; local it = new('Item'):Item(a.raw); if not it.base then return { bad = true } end it:NormaliseQuality(); it:BuildModList(); t:AddItem(it, true); local s = slotFor(it, a.slot); if s and not a.store and t:IsItemValidForSlot(it, s.slotName) then s:SetSelItemId(it.id) end t:PopulateSlots(); return done(a) end
function A.weaponSet(a) B().itemsTab.activeItemSet.weaponSet = a.v; return done(a) end
function A.uniques()
	local n = 0; while main.uniqueDB.loading and n < 400 do runCallback('OnFrame'); n = n + 1 end
	local o = arr(); for name, it in pairs(main.uniqueDB.list) do o[#o + 1] = { n = name, t = it.title, b = it.baseName, k = it.type, lv = it.requirements and it.requirements.level or 0, raw = it:BuildRaw() } end table.sort(o, function(x, y) return x.n < y.n end); return o
end
function A.bases() local o = arr() for _, t in ipairs(data.itemBaseTypeList) do local l = arr() for i, x in ipairs(data.itemBaseLists[t]) do l[i] = { n = StripEscapes(x.label or x.name), lv = x.base.req and x.base.req.level or 0 } end o[#o + 1] = { t = t, l = l } end return o end

-- editor de item: usa o item em exibição do motor e os controles dele
local C = function(n) return B().itemsTab.controls[n] end
local function edState(cmp)
	local t = B().itemsTab; local it = t.displayItem; if not it then return { none = true } end local o = { raw = it:BuildRaw(), id = it.id, q = it.quality, name = it.title, rarity = it.rarity, corrupted = it.corrupted and true or false, affix = arr(), runes = arr(), vars = arr(), ranges = arr(), sockets = it.itemSocketCount or 0, maxSockets = it.base.socketLimit or 0 }
	if it.crafted then
		for i = 1, it.affixLimit do local c = C('displayItemAffix' .. i); local l = arr(); for k, v in ipairs(c.list) do l[k] = type(v) == 'table' and { l = StripEscapes(v.label), n = #v.modList } or { l = '' } end
			local pre = i <= (it.prefixes.limit or it.affixLimit / 2); local rec = it[pre and 'prefixes' or 'suffixes'][pre and i or i - (it.prefixes.limit or it.affixLimit / 2)]; local m = rec and it.affixes[rec.modId]
			o.affix[i] = { pre = pre, l = l, sel = c.selIndex, range = c.slider.shown ~= false and c.slider.val or nil, now = m and (m.affix or '') or nil, lvl = m and m.level or nil } end
	end
	for i = 1, it.itemSocketCount or 0 do local c = C('displayItemRune' .. i); if c then local l = arr(); for k, v in ipairs(c.list) do l[k] = { n = v.name, l = StripEscapes(table.concat(v.lines, ', ')) } end o.runes[i] = { l = l, sel = c.selIndex } end end
	for _, n in ipairs({ 'displayItemVersion', 'displayItemBaseVariant', 'displayItemVariant', 'displayItemAltVariant', 'displayItemAltVariant2', 'displayItemAltVariant3', 'displayItemAltVariant4', 'displayItemAltVariant5' }) do local c = C(n); if c and c:IsShown() and c.list and #c.list > 1 then local l = arr() for k, v in ipairs(c.list) do l[k] = StripEscapes(type(v) == 'table' and (v.label or v.name or '') or tostring(v)) end o.vars[#o.vars + 1] = { c = n, l = l, sel = c.selIndex } end end
	if not it.crafted then for i, m in ipairs(it.rangeLineList or {}) do o.ranges[i] = { l = StripEscapes(m.line), v = type(m.range) == 'number' and m.range or 0.5 } end end
	o.anoint = (it.base.type == 'Amulet' or it.canBeAnointed) and (t:getAnoint(it)[1] or '') or nil; o.cat = it.base.type == 'Ring' or it.base.type == 'Amulet' or nil
	if cmp ~= false then it:BuildModList(); o.cmp = itemCompare(it) end return o
end
function A.edOpen(a)
	local t = B().itemsTab; local it
	if a.id then it = new('Item'):Item(t.items[a.id]:BuildRaw()); it.id = a.id else it = new('Item'):Item(a.raw, a.unique and 'UNIQUE' or nil, a.unique) end
	if not it.base then return { bad = true } end it:BuildModList(); t:SetDisplayItem(it); return edState()
end
function A.edNew(a)
	local t = B().itemsTab; local real = main.OpenPopup; local got; main.OpenPopup = function(_, _, _, _, c) got = c end; t:CraftItem(); main.OpenPopup = real
	for i, r in ipairs(got.rarity.list) do if r.rarity == a.rarity then got.rarity.selIndex = i end end
	for i, ty in ipairs(data.itemBaseTypeList) do if ty == a.type then got.type.selIndex = i; got.base.list = data.itemBaseLists[ty]; for k, x in ipairs(got.base.list) do if StripEscapes(x.label or x.name) == a.base then got.base.selIndex = k end end end end
	local close, edit = main.ClosePopup, t.EditDisplayItemText; main.ClosePopup = function() end; t.EditDisplayItemText = function() end; local ok, e = pcall(got.save.onClick); main.ClosePopup = close; t.EditDisplayItemText = edit; if not ok then error(e, 0) end return edState()
end
function A.edSet(a)
	local t = B().itemsTab; local it = t.displayItem; if not it then return { none = true } end
	if a.k == 'affix' then local c = C('displayItemAffix' .. a.i); c:SetSel(a.v)
	elseif a.k == 'range' then C('displayItemAffix' .. a.i).slider:SetVal(a.v)
	elseif a.k == 'rune' then local c = C('displayItemRune' .. a.i); c:SetSel(a.v)
	elseif a.k == 'var' then C(a.c):SetSel(a.v)
	elseif a.k == 'line' then local m = it.rangeLineList[a.i]; if m then m.range = a.v; it:BuildAndParseRaw(); t:UpdateDisplayItemTooltip(); t:UpdateDisplayItemRangeLines() end
	elseif a.k == 'q' then it.quality = math.max(0, math.min(50, a.v)); it:BuildAndParseRaw(); t:SetDisplayItem(it)
	elseif a.k == 'sockets' then it.itemSocketCount = math.max(0, math.min(6, a.v)); it.sockets = {}; for i = 1, it.itemSocketCount do it.sockets[i] = { group = 0 } end for i = #it.runes, it.itemSocketCount + 1, -1 do it.runes[i] = nil end it:UpdateRunes(); it:BuildAndParseRaw(); t:SetDisplayItem(it)
	elseif a.k == 'cor' then it.corrupted = a.v and true or false; it:BuildAndParseRaw(); t:SetDisplayItem(it)
	elseif a.k == 'name' then it.title = a.v ~= '' and a.v or 'New Item'; it:BuildAndParseRaw(); t:SetDisplayItem(it)
	elseif a.k == 'anoint' then local n; for _, x in pairs(B().spec.tree.nodes) do if x.dn == a.v and (x.type == 'Notable') then n = x end end t.anointEnchantSlot = 1; t:SetDisplayItem(t:anointItem(n))
	elseif a.k == 'raw' then local x = new('Item'):Item(a.v); if not x.base then return { bad = true } end x.id = it.id; x:BuildModList(); t:SetDisplayItem(x) end
	return edState(a.cmp)
end
function A.edSave(a) local t = B().itemsTab; local it = t.displayItem; if not it then return A.state(a) end if a.copy then it.id = nil end local fresh = not it.id; t:AddItem(it, true); if fresh and not a.store then local s = slotFor(it, a.slot); if s then s:SetSelItemId(it.id) end end t:SetDisplayItem(); t:PopulateSlots(); return done(a) end
function A.edClose() B().itemsTab:SetDisplayItem(); return { ok = true } end
function A.anoints() local o = arr() for _, n in pairs(B().spec.tree.nodes) do if n.type == 'Notable' and n.recipe and #n.recipe > 0 then o[#o + 1] = { n = n.dn, s = arr(copyTable(n.sd or {})) } end end table.sort(o, function(x, y) return x.n < y.n end); return o end

-- ---- gemas
local function group(i) return B().skillsTab.socketGroupList[i] end
-- ---- DPS de cada habilidade: a conta da principal repetida para cada gema ativa, sem mudar a build
local TYPES = { 'Physical', 'Fire', 'Cold', 'Lightning', 'Chaos' }
local DOTS = { { 'Bleed', 'Physical' }, { 'Ignite', 'Fire' }, { 'BurningGround', 'Fire' }, { 'Poison', 'Chaos' }, { 'CausticGround', 'Chaos' }, { 'Decay', 'Chaos' } }
local function num(v) return type(v) == 'number' and v == v and v < math.huge and v > 0 and v or 0 end
local function dmg(actor)
	local out, sk = actor.output, actor.mainSkill; local sd = sk.skillData or {}; local fl = sk.activeEffect.statSet.skillFlags or {}
	local hands = arr(); if fl.attack then if fl.weapon1Attack and out.MainHand then hands[#hands + 1] = out.MainHand end if fl.weapon2Attack and out.OffHand then hands[#hands + 1] = out.OffHand end end if #hands == 0 then hands[1] = out end
	local hit, sum = {}, 0; for _, t in ipairs(TYPES) do local v = 0; for _, h in ipairs(hands) do local cr = num(h.CritChance) / 100; v = v + num(h[t .. 'CritAverage']) * cr + num(h[t .. 'HitAverage']) * (1 - cr) end if #hands == 2 and not sd.combinesHitsWhenDualWielding then v = v / 2 end hit[t] = v; sum = sum + v end
	local per = sd.showAverage and true or false; local base = num(per and out.AverageDamage or out.TotalDPS); local dps, dot = {}, 0; for _, t in ipairs(TYPES) do dps[t] = sum > 0 and base * hit[t] / sum or 0 end
	if not per then
		for _, x in ipairs(DOTS) do local v = num(out['Total' .. x[1] .. 'DPS'] or out[x[1] .. 'DPS']); dps[x[2]] = dps[x[2]] + v; dot = dot + v end
		local own = num(out.TotalDot); if own > 0 then local q = 0; for _, t in ipairs(TYPES) do q = q + num(out[t .. 'Dot']) end for _, t in ipairs(TYPES) do if q > 0 then dps[t] = dps[t] + own * num(out[t .. 'Dot']) / q end end dot = dot + own end
	end
	return { v = num(out.CombinedDPS), hit = base, dot = dot, per = per or nil, types = dps, avg = hit, speed = num(out.HitSpeed or out.Speed), crit = num(out.CritChance), mult = num(out.CritMultiplier), acc = fl.attack and num(out.HitChance) or nil, proj = fl.projectile and num(out.ProjectileCount) or nil, radius = fl.area and num(out.AreaOfEffectRadiusMetres) or nil, attack = fl.attack and true or nil }
end
function A.skillDps()
	local b, o = B(), arr(); local cs = b.calcsTab.calcs; local was = b.mainSocketGroup; local mg = group(was); local main = { g = was, k = mg and mg.mainActiveSkill or 1 }
	for i, g in ipairs(b.skillsTab.socketGroupList) do
		if g.enabled ~= false and g.slotEnabled ~= false then
			local keep = g.mainActiveSkill; local k, n = 1, 1
			while k <= n and k <= 8 do
				b.mainSocketGroup = i; g.mainActiveSkill = k
				local ok, e = pcall(function()
					local env = cs.initEnv(b, 'CALCULATOR', { weaponSet = g.usingSkillSet, mainSocketGroup = i }); n = #(g.displaySkillList or {}); local sk = env.player.mainSkill; if not sk or sk.socketGroup ~= g then return end
					local count, on = cs.getActiveSkillCount(sk); if on == false then return end cs.perform(env, true)
					local r = dmg(env.player); local m = env.minion and dmg(env.minion); if m and m.v > r.v then r = m; r.minion = StripEscapes((env.minion.minionData or {}).name or '') end
					local e = sk.activeEffect; r.g = i; r.k = k; r.count = count or 1; r.lvl = e.level; r.n = e.grantedEffect.name; r.gem = e.srcInstance and e.srcInstance.nameSpec or nil; r.part = sk.skillPartName ~= '' and sk.skillPartName or nil; r.trig = sk.infoTrigger ~= '' and sk.infoTrigger or nil
					if r.v > 0 then o[#o + 1] = r end
				end)
				if not ok then o.err = tostring(e) end k = k + 1
			end
			g.mainActiveSkill = keep
		end
	end
	b.mainSocketGroup = was; frame(); local e = o.err; o.err = nil; return { l = o, main = main, err = e }
end
local function proc(g) B().skillsTab:ProcessSocketGroup(g) end
function A.gems() local o = arr() for id, g in pairs(data.gems) do if g.name and g.grantedEffect and not g.grantedEffect.hidden and not g.grantedEffect.hideFromSideBar and not g.name:match('UNUSED') then o[#o + 1] = { id = id, n = g.name, sup = g.grantedEffect.support and true or false, tags = g.tagString or '', c = g.grantedEffect.color, max = g.naturalMaxLevel, tier = g.Tier } end end table.sort(o, function(x, y) return x.n < y.n end); return o end
function A.addGroup(a) local t = B().skillsTab; local g = { label = '', enabled = true, gemList = {}, set1 = true, set2 = true, set3 = true }; if a.id then g.gemList[1] = { gemId = a.id, nameSpec = data.gems[a.id].name, level = data.gems[a.id].naturalMaxLevel, quality = 0, qualityId = 'Default', enabled = true, enableGlobal1 = true, enableGlobal2 = true, count = 1, new = true, statSet = {}, statSetCalcs = {} } end table.insert(t.socketGroupList, g); proc(g); if #t.socketGroupList == 1 or a.main then B().mainSocketGroup = #t.socketGroupList end return done(a) end
function A.delGroup(a) local t = B().skillsTab.socketGroupList; if t[a.g] and not t[a.g].source then table.remove(t, a.g); if B().mainSocketGroup >= a.g then B().mainSocketGroup = math.max(1, B().mainSocketGroup - 1) end end return done(a) end
function A.setGroup(a) local g = group(a.g); if g then if a.on ~= nil then g.enabled = a.on end if a.full ~= nil then g.includeInFullDPS = a.full end if a.label then g.label = a.label end if a.count then g.groupCount = a.count end proc(g) end return done(a) end
function A.addGem(a) local g, d = group(a.g), data.gems[a.id]; if g and d then table.insert(g.gemList, { gemId = a.id, nameSpec = d.name, level = d.naturalMaxLevel, quality = 0, qualityId = 'Default', enabled = true, enableGlobal1 = true, enableGlobal2 = true, count = 1, new = true, statSet = {}, statSetCalcs = {} }); proc(g) end return done(a) end
function A.setGem(a) local g = group(a.g); local x = g and g.gemList[a.i]; if x then if a.lvl then x.level = math.max(1, math.min(40, a.lvl)) end if a.q then x.quality = math.max(0, math.min(50, a.q)) end if a.on ~= nil then x.enabled = a.on end if a.count then x.count = math.max(1, a.count) end proc(g) end return done(a) end
function A.delGem(a) local g = group(a.g); if g then table.remove(g.gemList, a.i); proc(g) end return done(a) end
function A.main(a) local b = B(); if a.g then b.mainSocketGroup = a.g end local g = group(b.mainSocketGroup); local c = b.controls
	if a.skill then g.mainActiveSkill = a.skill end
	for k, n in pairs({ part = 'mainSkillPart', set = 'statSet', minion = 'mainSkillMinion', mskill = 'mainSkillMinionSkill' }) do if a[k] and c[n].shown then c[n]:SetSel(a[k]) end end
	if a.stages then c.mainSkillStageCount:SetText(tostring(a.stages), true) end if a.mines then c.mainSkillMineCount:SetText(tostring(a.mines), true) end return done(a) end
-- números da habilidade principal, com os nomes que o Path of Building grava no código
function A.nums(a) local out, o = B().calcsTab.mainOutput or {}, {}; for _, k in ipairs(a.k) do if type(out[k]) == 'number' and out[k] == out[k] and math.abs(out[k]) < math.huge then o[k] = out[k] end end return { v = next(o) and o or nil } end
--- Suportes que mais aumentam o dano da habilidade do grupo, testados um a um no motor.
function A.bestSupports(a)
	local b = B(); local g = group(a.g); if not g then return { l = arr() } end local act; for _, s in ipairs(g.displaySkillList or {}) do act = s; if s then break end end if not act then return { l = arr() } end
	local was = b.mainSocketGroup; if was ~= a.g then b.mainSocketGroup = a.g; frame() end act = g.displaySkillList[g.mainActiveSkill or 1]
	local f, base = calc(); local stat = data.powerStatList[a.i or 4]; if not stat.stat then stat = data.powerStatList[4] end local b0 = data.powerStatList.GetFromOutput(base, stat); local have, o = {}, arr(); for _, x in ipairs(g.gemList) do have[x.gemId or 0] = true end
	for id, d in pairs(data.gems) do local e = d.grantedEffect
		if e and e.support and not e.hidden and not have[id] and not d.name:match('UNUSED') and calcLib.canGrantedEffectSupportActiveSkill(e, act) then
			local x = { gemId = id, nameSpec = d.name, level = d.naturalMaxLevel, quality = 0, qualityId = 'Default', enabled = true, enableGlobal1 = true, enableGlobal2 = true, count = 1, statSet = {}, statSetCalcs = {} }; table.insert(g.gemList, x); proc(g)
			local ok, r = pcall(function() return data.powerStatList.GetFromOutput(f(nil, false, nil, not stat.requiresEHP), stat) end); table.remove(g.gemList); if ok and b0 > 0 then local pc = (r / b0 - 1) * 100; if pc > 0.05 then o[#o + 1] = { id = id, n = d.name, pc = pc } end end
		end
	end
	proc(g); if was ~= a.g then b.mainSocketGroup = was end frame(); table.sort(o, function(x, y) return x.pc > y.pc end); for i = #o, 41, -1 do o[i] = nil end return { l = o, stat = stat.label }
end

-- ---- configuração e detalhes
function A.config(a) local ct = B().configTab; local set = ct.configSets[ct.activeConfigSetId]; if a.v == nil then set.input[a.var] = nil else set.input[a.var] = a.v end ct:UpdateControls(); ct:BuildModList(); return done(a) end
function A.custom(a) local ct = B().configTab; local set = ct.configSets[ct.activeConfigSetId]; set.customModsList = { { title = 'Default', enabled = true, text = a.v or '' } }; set.input.customMods = nil; ct:UpdateCustomModsControls(); ct:BuildModList(); local bad = arr(); for line in (a.v or ''):gmatch('[^\n]+') do local m, extra = modLib.parseMod(line); if line:match('%S') and (not m or extra) then bad[#bad + 1] = line end end local s = done(a); s.badMods = bad; return s end
function A.configAll(a) return config(a.all) end
function A.breakdown(a)
	local b = B(); local d = b:GetSidebarBreakdown(a.key, a.mods, nil, a.actor or 'player'); local c = b.controls.breakdown; c:SetBreakdownData(); local ok, e = pcall(function() c:SetBreakdownData(d, false, a.actor or 'player') end); if not ok then return { l = arr() } end local o = arr()
	for _, s in ipairs(c.sectionList or {}) do
		if s.type == 'TEXT' then local l = arr() for i, x in ipairs(s.lines) do l[i] = x end o[#o + 1] = { t = 'text', l = l }
		elseif s.type == 'TABLE' then local cols, rows = arr(), arr(); for i, x in ipairs(s.colList) do cols[i] = StripEscapes(x.label or '') end for i, r in ipairs(s.rowList) do if i > 60 then break end local q = arr() for k, x in ipairs(s.colList) do local v = r[x.key]; q[k] = v ~= nil and tostring(v) or '' end rows[i] = q end o[#o + 1] = { t = 'table', label = s.label and StripEscapes(s.label) or nil, cols = cols, rows = rows } end
	end
	c:SetBreakdownData(); return { l = o }
end
return A
