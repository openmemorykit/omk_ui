local FivemFake = require('test.lua.support.fivem_fake')

describe('the FiveM fake', function()
  local world

  before_each(function() world = FivemFake.install() end)
  after_each(function() world:uninstall() end)

  it('runs no thread before run_threads, then runs them in order', function()
    local order = {}
    CreateThread(function() table.insert(order, 1) end)
    CreateThread(function() table.insert(order, 2) end)
    assert.same({}, order)
    world:run_threads()
    assert.same({ 1, 2 }, order)
  end)

  it('calls an export with self ignored and shows the caller to GetInvokingResource', function()
    local seen
    world:register_export('omk_ui', 'notify', function(notification) seen = { notification, GetInvokingResource() } return 'answer' end)
    assert.equal('answer', exports['omk_ui']:notify('hello'))
    assert.same({ 'hello', 'notes' }, seen)
    assert.is_nil(GetInvokingResource())
  end)

  it('raises for an export of a missing resource', function()
    assert.has_error(function() exports['ghost']:notify() end, 'No such export notify in resource ghost')
  end)

  it('resumes Citizen.Await when the promise is resolved, and refuses it outside a thread', function()
    local pending, received = promise.new(), nil
    CreateThread(function() received = Citizen.Await(pending) end)
    world:run_threads()
    pending:resolve(true)
    assert.is_true(received)
    assert.has_error(function() Citizen.Await(pending) end)
  end)

  it('sends TriggerEvent to every handler with the current resource as invoker', function()
    local seen = {}
    AddEventHandler('ping', function(value) table.insert(seen, { value, GetInvokingResource() }) end)
    TriggerEvent('ping', 1)
    world:trigger_event('omk_ui', 'ping', 2)
    assert.same({ { 1, 'notes' }, { 2, 'omk_ui' } }, seen)
  end)
end)

describe('loading lib/client.lua', function()
  local world

  before_each(function() world = FivemFake.install() end)
  after_each(function() world:uninstall() end)

  it('creates no global other than OmkUi', function()
    local before = {}
    for name in pairs(_G) do before[name] = true end
    world:load_sdk()
    local created = {}
    for name in pairs(_G) do
      if not before[name] then table.insert(created, name) end
    end
    assert.same({ 'OmkUi' }, created)
  end)
end)

local KIT_EXPORTS = {
  'version', 'openPanel', 'pushPanel', 'updatePanel', 'closePanel', 'resolveForm', 'confirm', 'notify',
  'addRadialEntry', 'removeRadialEntry', 'showPrompt', 'hidePrompt',
}
local WARNING_LINE = '^%[omk_ui sdk%] (%a+): '
local FORGED_CALL = 'forgedCall'
local CONFIRM_OUTSIDE_THREAD = 'OmkUi.confirm must run inside a thread (CreateThread)'
local MINUTE_MS = 60000

local function menu_panel(id)
  return { version = 1, kind = 'menu', id = id or 'notes.list', title = 'Notes', items = { { kind = 'link', id = 'detail', label = 'Detail' } } }
end

local function form_panel()
  return { version = 1, kind = 'form', id = 'notes.add', title = 'Add', submitLabel = 'Save', items = { { kind = 'text', id = 'title', label = 'Title', value = '', maxLength = 40 } } }
end

local function confirm_request()
  return { version = 1, id = 'notes.delete', title = 'Delete', text = 'Delete this note?', confirmLabel = 'Delete', danger = true }
end

local function radial_entry()
  return { version = 1, id = 'notes.main', label = 'Notes', description = 'Your notes', icon = 'list' }
end

local function prompt_request(label)
  return { version = 1, id = 'notes.prompt', label = label or 'Count notes', mode = 'hold' }
end

local function install_kit(world, answers)
  local calls = {}
  for _, name in ipairs(KIT_EXPORTS) do
    world:register_export('omk_ui', name, function(...)
      table.insert(calls, { name = name, args = table.pack(...) })
      local answer = (answers or {})[name]
      if type(answer) == 'function' then return answer(...) end
      return answer or { status = 'done' }
    end)
  end
  return calls
end

local function kinds_of_lines(world)
  local kinds = {}
  for _, line in ipairs(world.lines) do
    local kind = line:match(WARNING_LINE)
    if kind ~= nil then table.insert(kinds, kind) end
  end
  return kinds
end

local function names_of(calls)
  local names = {}
  for _, call in ipairs(calls) do table.insert(names, call.name) end
  return names
end

describe('OmkUi with a kit', function()
  local world, calls, events

  local function recording_handlers()
    return {
      onSelect = function(itemId) table.insert(events, 'select ' .. itemId) end,
      onChange = function(itemId, value) table.insert(events, 'change ' .. itemId .. ' ' .. tostring(value)) end,
      onClose = function(reason) table.insert(events, 'close ' .. reason) end,
    }
  end

  local function start(answers)
    world = FivemFake.install()
    calls = install_kit(world, answers)
    events = {}
    world:load_sdk()
  end

  after_each(function() world:uninstall() end)

  describe('omk_ui_reply', function()
    before_each(function() start() end)

    it('returns before any handler runs, and the handler runs in a thread of its own', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      assert.is_nil(world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' }))
      assert.same({}, events)
      assert.equal(1, world:pending_threads())
      world:run_threads()
      assert.same({ 'select detail' }, events)
    end)

    it('lets the next reply run while a confirm waits in onSelect', function()
      OmkUi.openMenu(menu_panel(), {
        onSelect = function(itemId)
          table.insert(events, 'select ' .. itemId)
          if itemId == 'detail' then table.insert(events, 'confirmed ' .. tostring(OmkUi.confirm(confirm_request()))) end
        end,
      })
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'other' })
      world:run_threads()
      assert.same({ 'select detail', 'select other' }, events)
      world:reply({ kind = 'confirmAnswered', confirmId = 'notes.delete', confirmed = true })
      world:run_threads()
      assert.same({ 'select detail', 'select other', 'confirmed true' }, events)
    end)

    it('never settles the promise of a confirm inside the call of the export', function()
      local confirmed
      CreateThread(function() confirmed = OmkUi.confirm(confirm_request()) end)
      world:run_threads()
      world:reply({ kind = 'confirmAnswered', confirmId = 'notes.delete', confirmed = true })
      assert.equal(0, world.settled_inside_export_call)
      assert.is_nil(confirmed)
      world:run_threads()
      assert.is_true(confirmed)
    end)

    it('keeps handling replies after a handler that raises, and prints the error', function()
      OmkUi.openMenu(menu_panel(), { onSelect = function(itemId) table.insert(events, itemId) error('boom') end })
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'other' })
      world:run_threads()
      assert.same({ 'detail', 'other' }, events)
      assert.truthy(world.lines[1]:find('boom', 1, true))
    end)

    it('calls no metamethod of a hostile reply', function()
      local touched = function() error('metamethod called') end
      local hostile = setmetatable({}, { __index = touched, __pairs = touched, __len = touched })
      world:reply(hostile)
      local values = setmetatable({ title = 'a' }, { __index = touched, __pairs = touched, __len = touched })
      OmkUi.openForm(form_panel(), { onSubmit = function(received) table.insert(events, received.title) return { outcome = 'accepted' } end })
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 1, values = values })
      world:run_threads()
      assert.same({ 'a' }, events)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
    end)

    it('refuses a reply once 1000 replies wait for their thread', function()
      for _ = 1, 1001 do world:reply({ kind = 'promptCompleted', promptId = 'notes.prompt' }) end
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
      assert.equal(1000, world:pending_threads())
    end)

    it('refuses a panelClosed whose reason is not in the closed list', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:reply({ kind = 'panelClosed', panelId = 'notes.list', reason = 'gone' })
      world:run_threads()
      assert.same({}, events)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
    end)

    it('refuses a valueChanged whose value is a table, a function or NaN', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      for _, value in ipairs({ {}, function() end, 0 / 0 }) do
        world:reply({ kind = 'valueChanged', panelId = 'notes.list', itemId = 'detail', value = value })
      end
      world:run_threads()
      assert.same({}, events)
      assert.same({ 'invalidReply', 'invalidReply', 'invalidReply' }, kinds_of_lines(world))
    end)

    it('refuses a radialSelected whose childId is not an identifier', function()
      local selected = {}
      OmkUi.addRadialEntry(radial_entry(), function(childId) table.insert(selected, childId) end)
      world:reply({ kind = 'radialSelected', entryId = 'notes.main', childId = 'BAD' })
      world:reply({ kind = 'radialSelected', entryId = 'notes.main', childId = 5 })
      world:run_threads()
      assert.same({}, selected)
      assert.same({ 'invalidReply', 'invalidReply' }, kinds_of_lines(world))
    end)

    it('takes an identifier of 64 characters and refuses one of 65', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = string.rep('a', 65) })
      world:run_threads()
      assert.same({}, events)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = string.rep('a', 64) })
      world:run_threads()
      assert.same({ 'select ' .. string.rep('a', 64) }, events)
    end)

    it('names a text that is not valid UTF-8 as a wrong type, not as too long, in the printed line', function()
      OmkUi.openForm(form_panel(), { onSubmit = function() return { outcome = 'accepted' } end })
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 1, values = { title = 'a\255b' } })
      world:run_threads()
      assert.equal('[omk_ui sdk] invalidReply: values: wrongType', world.lines[1])
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 2, values = { title = string.rep('a', 1001) } })
      world:run_threads()
      assert.equal('[omk_ui sdk] invalidReply: values: tooLong', world.lines[2])
    end)

    it('refuses a formSubmitted of 1001 values and never calls onSubmit', function()
      local submitted = false
      OmkUi.openForm(form_panel(), { onSubmit = function() submitted = true return { outcome = 'accepted' } end })
      local values = {}
      for index = 1, 1001 do values['k' .. index] = 'v' end
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 1, values = values })
      world:run_threads()
      assert.is_false(submitted)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
    end)

    it('hands onSubmit a copy of the values, without the metatable of the reply', function()
      local values = setmetatable({ title = 'a' }, { __metatable = 'locked' })
      local received
      OmkUi.openForm(form_panel(), { onSubmit = function(copy) received = copy return { outcome = 'accepted' } end })
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 1, values = values })
      world:run_threads()
      assert.is_not_nil(received)
      assert.is_nil(getmetatable(received))
      assert.is_true(received ~= values)
      assert.equal('a', received.title)
    end)

    it('keeps an instance whose onClose raises from staying open, and prints handlerFailed', function()
      OmkUi.openMenu(menu_panel(), { onClose = function() error('close broke') end })
      world:reply({ kind = 'panelClosed', panelId = 'notes.list', reason = 'back' })
      world:run_threads()
      assert.same({ 'handlerFailed' }, kinds_of_lines(world))
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
      world:run_threads()
      assert.same({ 'select detail' }, events)
    end)
    it('refuses a text value above 500 characters and takes one of 500 characters of two bytes', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:reply({ kind = 'valueChanged', panelId = 'notes.list', itemId = 'detail', value = string.rep('a', 501) })
      world:run_threads()
      assert.same({}, events)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
      local accepted = string.rep('\195\169', 500)
      world:reply({ kind = 'valueChanged', panelId = 'notes.list', itemId = 'detail', value = accepted })
      world:run_threads()
      assert.same({ 'change detail ' .. accepted }, events)
    end)

    it('measures an identifier before it matches the pattern', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      local matched, real_find = {}, string.find
      string.find = function(subject, ...)
        if type(subject) == 'string' and #subject > 64 then table.insert(matched, #subject) end
        return real_find(subject, ...)
      end
      local ok, problem = pcall(function()
        world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = string.rep('a', 5000) })
        world:run_threads()
      end)
      string.find = real_find
      assert.is_true(ok, problem)
      assert.same({}, matched)
      assert.same({ 'invalidReply' }, kinds_of_lines(world))
    end)

    it('keeps the thread alive when onClose raises an error whose tostring raises', function()
      local hostile = setmetatable({}, { __tostring = function() error('no text') end })
      OmkUi.openMenu(menu_panel(), { onClose = function() error(hostile) end })
      world:reply({ kind = 'panelClosed', panelId = 'notes.list', reason = 'back' })
      assert.has_no.errors(function() world:run_threads() end)
      assert.same({ 'handlerFailed' }, kinds_of_lines(world))
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
      world:run_threads()
      assert.same({ 'select detail' }, events)
    end)

    it('keeps its own copy of the base functions, so a resource that replaces them changes nothing', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      local saved, protected_call = {}, pcall
      for _, name in ipairs({ 'type', 'rawget', 'rawlen', 'next', 'pcall', 'tostring' }) do
        saved[name] = _G[name]
        _G[name] = function() error('replaced ' .. name) end
      end
      local ok, problem = protected_call(function()
        world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
        world:run_threads()
      end)
      for name, original in pairs(saved) do _G[name] = original end
      assert.is_true(ok, problem)
      assert.same({ 'select detail' }, events)
    end)

    it('runs the second onComplete, not the first, when a prompt is shown again under the same id', function()
      OmkUi.showPrompt(prompt_request('Count notes'), function() table.insert(events, 'first') end)
      OmkUi.showPrompt(prompt_request('Count all notes'), function() table.insert(events, 'second') end)
      world:reply({ kind = 'promptCompleted', promptId = 'notes.prompt' })
      world:run_threads()
      assert.same({ 'second' }, events)
      assert.same({}, kinds_of_lines(world))
    end)
  end)

  describe('a forged call', function()
    before_each(function() start() end)

    it('prints one line for 100 forged replies, runs nothing and calls nothing', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      for _ = 1, 100 do world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' }, 'cheat') end
      assert.equal(0, world:pending_threads())
      world:run_threads()
      assert.same({}, events)
      assert.same({ FORGED_CALL }, kinds_of_lines(world))
      assert.equal('[omk_ui sdk] forgedCall: omk_ui_reply from cheat', world.lines[1])
      world:advance_clock(MINUTE_MS)
      world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' }, 'cheat')
      assert.same({ FORGED_CALL, FORGED_CALL }, kinds_of_lines(world))
    end)

    it('takes a missing, empty or differently cased caller as forged', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      for _, caller in ipairs({ '', 'OMK_UI', 'omk_ui ' }) do world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' }, caller) end
      world:call_export('notes', 'omk_ui_reply', nil, { kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
      world:run_threads()
      assert.same({}, events)
      assert.equal('[omk_ui sdk] forgedCall: omk_ui_reply from -', world.lines[1])
    end)

    it('ignores a forged omk_ui:ready', function()
      OmkUi.addRadialEntry(radial_entry(), function() end)
      world:trigger_event('cheat', 'omk_ui:ready')
      assert.same({ 'addRadialEntry' }, names_of(calls))
      assert.same({ FORGED_CALL }, kinds_of_lines(world))
      world:trigger_event('omk_ui', 'omk_ui:ready')
      assert.same({ 'addRadialEntry', 'addRadialEntry' }, names_of(calls))
    end)

    for _, forger in ipairs({ 'garage', 'omk_ui' }) do
      it(('ignores an onResourceStop of omk_ui triggered from %s, and names that caller'):format(forger), function()
        OmkUi.openMenu(menu_panel(), recording_handlers())
        world:trigger_event(forger, 'onResourceStop', 'omk_ui')
        world:run_threads()
        assert.same({}, events)
        assert.same({ '[omk_ui sdk] forgedCall: onResourceStop from ' .. forger }, world.lines)
        world:reply({ kind = 'itemSelected', panelId = 'notes.list', itemId = 'detail' })
        world:run_threads()
        assert.same({ 'select detail' }, events)
      end)
    end

    it('closes everything when the engine stops omk_ui, with no invoking resource, and ignores the stop of another resource', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:trigger_event(nil, 'onResourceStop', 'garage')
      world:trigger_event('garage', 'onResourceStop', 'garage')
      world:trigger_event(nil, 'onResourceStop', 'omk_ui')
      world:run_threads()
      assert.same({ 'close kitStopped' }, events)
      assert.same({}, world.lines)
    end)

    it('takes an empty invoking resource for the engine too', function()
      OmkUi.openMenu(menu_panel(), recording_handlers())
      world:trigger_event('', 'onResourceStop', 'omk_ui')
      world:run_threads()
      assert.same({ 'close kitStopped' }, events)
      assert.same({}, world.lines)
    end)

    it('prints the caller without colour codes, control or bidirectional characters, and bounded', function()
      local caller = '^1red\27[31m\226\128\174gone\0\194\133\226\129\166\226\129\169' .. string.rep('x', 300)
      world:reply({ kind = 'promptCompleted', promptId = 'notes.prompt' }, caller)
      local line = world.lines[1]
      assert.is_nil(line:find('^1', 1, true))
      assert.is_nil(line:find('[%c]'))
      assert.is_nil(line:find('\226\128\174', 1, true))
      for _, hidden in ipairs({ '\194\133', '\226\129\166', '\226\129\169' }) do assert.is_nil(line:find(hidden, 1, true)) end
      assert.truthy(line:find('^ 1red', 1, true))
      assert.is_true(utf8.len(line) <= 260)
    end)

    it('cuts a long caller before it splits it into characters', function()
      local subjects, real_gmatch = {}, string.gmatch
      string.gmatch = function(subject, ...)
        table.insert(subjects, #subject)
        return real_gmatch(subject, ...)
      end
      local ok, problem = pcall(world.reply, world, { kind = 'promptCompleted', promptId = 'notes.prompt' }, string.rep('x', 100000))
      string.gmatch = real_gmatch
      assert.is_true(ok, problem)
      assert.is_true(math.max(table.unpack(subjects)) <= 800)
      assert.is_true(#world.lines[1] <= 300)
    end)

    it('prints valid UTF-8 when the caller holds broken sequences', function()
      world:reply({ kind = 'promptCompleted', promptId = 'notes.prompt' }, 'a\195\169\169b\237\160\128c\255')
      assert.is_not_nil(utf8.len(world.lines[1]))
      assert.truthy(world.lines[1]:find('from a', 1, true))
    end)
  end)

  describe('confirm', function()
    before_each(function() start() end)

    it('raises the exact message outside a thread, and calls nothing', function()
      local ok, problem = pcall(OmkUi.confirm, confirm_request())
      assert.is_false(ok)
      assert.equal(CONFIRM_OUTSIDE_THREAD, problem)
      assert.same({}, calls)
    end)
  end)

  describe('a radial entry', function()
    before_each(function() start() end)

    it('is registered again as it was accepted when the resource later changes its table', function()
      local selected = {}
      local entry = radial_entry()
      entry.children = { { id = 'first', label = 'First', description = 'The first', icon = 'check' } }
      OmkUi.addRadialEntry(entry, function(childId) table.insert(selected, childId) end)
      entry.id, entry.label, entry.children[1].label = 'notes.other', 'Changed', 'Changed too'
      world:trigger_event('omk_ui', 'omk_ui:ready')
      local again = calls[#calls].args[1]
      assert.equal('addRadialEntry', calls[#calls].name)
      assert.equal('notes.main', again.id)
      assert.equal('Notes', again.label)
      assert.equal('First', again.children[1].label)
      world:reply({ kind = 'radialSelected', entryId = 'notes.main', childId = 'first' })
      world:run_threads()
      assert.same({ 'first' }, selected)
      assert.same({}, kinds_of_lines(world))
    end)

    it('keeps a copy of data only, bounded in depth', function()
      local entry = radial_entry()
      entry.skipped = function() end
      local deep = entry
      for _ = 1, 10 do deep.nested = {}; deep = deep.nested end
      OmkUi.addRadialEntry(entry, function() end)
      world:trigger_event('omk_ui', 'omk_ui:ready')
      local again = calls[#calls].args[1]
      assert.is_nil(again.skipped)
      assert.equal('Notes', again.label)
      assert.is_true(again.nested ~= entry.nested)
      local depth, level = 0, again
      while level.nested ~= nil do depth, level = depth + 1, level.nested end
      assert.is_true(depth <= 4)
    end)
  end)

  describe('a form', function()
    local function submit_with(on_submit)
      start()
      OmkUi.openForm(form_panel(), { onSubmit = on_submit })
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 3, values = { title = 'a' } })
      world:run_threads()
      return calls[#calls]
    end

    it('resolves with the FormResult that onSubmit returns, after it waited', function()
      local resolved = submit_with(function() return { outcome = 'accepted', keepOpen = true } end)
      assert.same({ 'resolveForm', 'notes.add', 3, { outcome = 'accepted', keepOpen = true } }, { resolved.name, resolved.args[1], resolved.args[2], resolved.args[3] })
      assert.same({}, kinds_of_lines(world))
    end)

    for label, on_submit in pairs({
      ['raises'] = function() error('server down') end,
      ['returns a string'] = function() return 'accepted' end,
      ['returns nothing'] = function() end,
      ['returns an unknown outcome'] = function() return { outcome = 'maybe' } end,
      ['returns a table whose outcome raises when read'] = function() return setmetatable({}, { __index = function() error('no outcome') end }) end,
    }) do
      it('resolves with Rejected and warns submitFailed when onSubmit ' .. label, function()
        local resolved = submit_with(on_submit)
        assert.equal('resolveForm', resolved.name)
        assert.same({ outcome = 'rejected' }, resolved.args[3])
        assert.same({ 'submitFailed' }, kinds_of_lines(world))
      end)
    end
  end)

  describe('a FormResult that does not fit the contract', function()
    local function resolutions_after(on_submit)
      start()
      OmkUi.openForm(form_panel(), { onSubmit = on_submit })
      world:reply({ kind = 'formSubmitted', panelId = 'notes.add', submissionId = 3, values = { title = 'a' } })
      world:run_threads()
      local resolved = {}
      for _, call in ipairs(calls) do
        if call.name == 'resolveForm' then table.insert(resolved, call.args[3]) end
      end
      return resolved
    end

    for label, result in pairs({
      ['a fieldErrors value that is a number'] = { outcome = 'rejected', fieldErrors = { title = 42 } },
      ['a fieldErrors key that is not an identifier'] = { outcome = 'rejected', fieldErrors = { ['Bad Key'] = 'x' } },
      ['a fieldErrors text above 240 characters'] = { outcome = 'rejected', fieldErrors = { title = string.rep('a', 241) } },
      ['a message above 240 characters'] = { outcome = 'rejected', message = string.rep('a', 241) },
      ['a keepOpen that is not a boolean'] = { outcome = 'accepted', keepOpen = 'yes' },
      ['a field the contract does not know'] = { outcome = 'accepted', extra = 1 },
      ['a rejection with the field of an acceptance'] = { outcome = 'rejected', keepOpen = true },
    }) do
      it('resolves at once with Rejected, warning submitFailed only, for ' .. label, function()
        assert.same({ { outcome = 'rejected' } }, resolutions_after(function() return result end))
        assert.same({ 'submitFailed' }, kinds_of_lines(world))
        assert.equal(1, #world.lines)
      end)
    end

    it('resolves with 1000 fieldErrors, and with Rejected above', function()
      local errors = {}
      for index = 1, 1000 do errors['k' .. index] = 'x' end
      assert.same({ { outcome = 'rejected', fieldErrors = errors } }, resolutions_after(function() return { outcome = 'rejected', fieldErrors = errors } end))
      errors.k1001 = 'x'
      assert.same({ { outcome = 'rejected' } }, resolutions_after(function() return { outcome = 'rejected', fieldErrors = errors } end))
    end)

    it('passes on a well-formed rejection with its field errors and message', function()
      local result = { outcome = 'rejected', fieldErrors = { title = 'Required' }, message = string.rep('\195\169', 240) }
      assert.same({ result }, resolutions_after(function() return result end))
      assert.same({}, kinds_of_lines(world))
    end)
  end)

  describe('a call refused by the kit', function()
    it('prints the export, the path and the code, outside the warnings', function()
      start({ openPanel = { status = 'refused', errors = { { path = 'items.1.id', code = 'duplicateId' } } } })
      local result = OmkUi.openMenu(menu_panel(), recording_handlers())
      assert.same({ status = 'refused', errors = { { path = 'items.1.id', code = 'duplicateId' } } }, result)
      assert.equal('[omk_ui sdk] refused openPanel: items.1.id: duplicateId', world.lines[1])
      assert.same({}, kinds_of_lines(world))
    end)

    it('hands a Lua function of the payload to the kit as it is, and never calls it', function()
      local called = false
      local panel = menu_panel()
      panel.items[1].onPress = function() called = true end
      start({ openPanel = { status = 'refused', errors = { { path = 'items.0.onPress', code = 'functionNotAllowed' } } } })
      local result = OmkUi.openMenu(panel, recording_handlers())
      assert.equal(panel, calls[1].args[1])
      assert.equal(panel.items[1].onPress, calls[1].args[1].items[1].onPress)
      assert.equal('functionNotAllowed', result.errors[1].code)
      assert.is_false(called)
    end)

    it('gives Refused with invalidCallResult when the kit export raises or is missing', function()
      start({ notify = function() error('kit broke') end })
      local expected = { status = 'refused', errors = { { path = '', code = 'wrongType', detail = 'callResult' } } }
      assert.same(expected, OmkUi.notify({ version = 1, tone = 'info', title = 'Saved' }))
      world.registered_exports.omk_ui = nil
      assert.same(expected, OmkUi.notify({ version = 1, tone = 'info', title = 'Saved' }))
      assert.same({ 'invalidCallResult', 'invalidCallResult' }, kinds_of_lines(world))
    end)

    it('copies a refusal without the fields the contract does not know', function()
      start({ notify = { status = 'refused', errors = { { path = 'title', code = 'tooLong', detail = 'max 64', extra = 1 } }, extra = true } })
      assert.same({ status = 'refused', errors = { { path = 'title', code = 'tooLong', detail = 'max 64' } } }, OmkUi.notify({}))
    end)

    it('reads a refusal whose path is 256 characters and whose detail is 1024, and refuses longer ones', function()
      local function refusal(path, detail) return { status = 'refused', errors = { { path = path, code = 'tooLong', detail = detail } } } end
      start({ notify = refusal(string.rep('p', 256), string.rep('d', 1024)) })
      assert.equal('tooLong', OmkUi.notify({}).errors[1].code)
      assert.same({}, kinds_of_lines(world))
      world.registered_exports.omk_ui.notify = function() return refusal(string.rep('p', 257), 'ok') end
      assert.equal('wrongType', OmkUi.notify({}).errors[1].code)
      world.registered_exports.omk_ui.notify = function() return refusal('path', string.rep('d', 1025)) end
      assert.equal('wrongType', OmkUi.notify({}).errors[1].code)
      assert.same({ 'invalidCallResult', 'invalidCallResult' }, kinds_of_lines(world))
    end)

    for label, answer in pairs({
      ['an unknown status'] = { status = 'maybe' },
      ['an unknown code'] = { status = 'refused', errors = { { path = 'id', code = 'nope' } } },
      ['errors that are not a list'] = { status = 'refused', errors = { first = { path = 'id', code = 'missing' } } },
      ['a path that is not text'] = { status = 'refused', errors = { { path = 1, code = 'missing' } } },
    }) do
      it('reads a kit answer with ' .. label .. ' as unreadable', function()
        start({ notify = answer })
        assert.same('wrongType', OmkUi.notify({}).errors[1].code)
        assert.same({ 'invalidCallResult' }, kinds_of_lines(world))
      end)
    end
  end)

  describe('version', function()
    it('reads a contract given as one number (kit 0.3.0) or as a list', function()
      start({ version = { kit = '0.3.0', contract = 1 } })
      assert.same({ kit = '0.3.0', contract = { 1 } }, OmkUi.version())
      world.registered_exports.omk_ui.version = function() return { kit = '0.4.0', contract = { 1, 2 } } end
      assert.same({ kit = '0.4.0', contract = { 1, 2 } }, OmkUi.version())
    end)

    it('refuses a contract number that is NaN, alone or in a list', function()
      start({ version = { kit = '0.4.0', contract = 0 / 0 } })
      assert.is_nil(OmkUi.version())
      world.registered_exports.omk_ui.version = function() return { kit = '0.4.0', contract = { 1, 0 / 0 } } end
      assert.is_nil(OmkUi.version())
    end)

    it('warns again at 60 000 ms exactly and not at 59 999, as the TypeScript SDK does', function()
      start({ version = function() error('gone') end })
      OmkUi.version()
      world:advance_clock(MINUTE_MS - 1)
      OmkUi.version()
      assert.same({ 'invalidCallResult' }, kinds_of_lines(world))
      world:advance_clock(1)
      OmkUi.version()
      assert.same({ 'invalidCallResult', 'invalidCallResult' }, kinds_of_lines(world))
      world:advance_clock(MINUTE_MS - 1)
      OmkUi.version()
      assert.same({ 'invalidCallResult', 'invalidCallResult' }, kinds_of_lines(world))
    end)

    it('gives nil, with one warning per minute, when the export raises or answers something unreadable', function()
      start({ version = function() error('gone') end })
      assert.is_nil(OmkUi.version())
      world.registered_exports.omk_ui.version = function() return { kit = 3, contract = { 1 } } end
      assert.is_nil(OmkUi.version())
      assert.same({ 'invalidCallResult' }, kinds_of_lines(world))
      world:advance_clock(MINUTE_MS)
      assert.is_nil(OmkUi.version())
      assert.same({ 'invalidCallResult', 'invalidCallResult' }, kinds_of_lines(world))
    end)
  end)
end)
