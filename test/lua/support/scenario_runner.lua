-- Replays the shared scenarios of @openmemorykit/ui (fixtures/sdk-scenarios) on OmkUi,
-- with the semantics of the TS runner: threads run only at a flush step.
local json = require('dkjson')
local luassert = require('luassert')
local FivemFake = require('test.lua.support.fivem_fake')

local ScenarioRunner = {}

local SCENARIO_FOLDER = 'node_modules/@openmemorykit/ui/fixtures/sdk-scenarios'
local SCENARIO_EXTENSION = '%.json$'
local KIT_RESOURCE = 'omk_ui'
local FORGED_CALLER = 'cheat'
local WARNING_LINE = '^%[omk_ui sdk%] (%a+): '
local KIT_EXPORTS = {
  'version', 'openPanel', 'pushPanel', 'updatePanel', 'closePanel', 'resolveForm', 'confirm', 'notify',
  'addRadialEntry', 'removeRadialEntry', 'showPrompt', 'hidePrompt',
}
local DONE = { status = 'done' }
local STEP_KEYS = {
  call = { call = true, args = true, handlers = true },
  expectResult = { expectResult = true },
  reply = { reply = true },
  flush = { flush = true },
  expectHandlers = { expectHandlers = true },
  expectKitCalls = { expectKitCalls = true },
  expectWarnings = { expectWarnings = true },
  kitStopped = { kitStopped = true },
  kitReady = { kitReady = true },
  forgedReply = { forgedReply = true },
}

local function read_file(path)
  local file = assert(io.open(path))
  local text = file:read('a')
  file:close()
  return text
end

function ScenarioRunner.scenario_names()
  local listing = assert(io.popen('ls ' .. SCENARIO_FOLDER))
  local names = {}
  for file_name in listing:lines() do
    if file_name:find(SCENARIO_EXTENSION) then table.insert(names, (file_name:gsub(SCENARIO_EXTENSION, ''))) end
  end
  listing:close()
  return names
end

function ScenarioRunner.decode(text)
  return assert(json.decode(text, 1, nil, nil, nil))
end

function ScenarioRunner.read(name)
  return ScenarioRunner.decode(read_file(SCENARIO_FOLDER .. '/' .. name .. '.json'))
end

local function record(run, target, handler, args)
  table.insert(run.handler_calls, { target = target, handler = handler, args = args })
end

local function panel_target(run, panel)
  local opening = (run.openings[panel.id] or 0) + 1
  run.openings[panel.id] = opening
  return ('panel:%s#%d'):format(panel.id, opening)
end

local function menu_handlers(run, target)
  return {
    onSelect = function(itemId) record(run, target, 'onSelect', { itemId }) end,
    onChange = function(itemId, value) record(run, target, 'onChange', { itemId, value }) end,
    onClose = function(reason) record(run, target, 'onClose', { reason }) end,
  }
end

local function form_handlers(run, target, scripted_results)
  local remaining = { table.unpack(scripted_results or {}) }
  return {
    onSubmit = function(values)
      record(run, target, 'onSubmit', { values })
      local next_result = table.remove(remaining, 1)
      if next_result == nil then error('onSubmit has no scripted result left') end
      if type(next_result) == 'table' and next_result.raises ~= nil then error(next_result.raises) end
      return next_result
    end,
    onClose = function(reason) record(run, target, 'onClose', { reason }) end,
  }
end

local function done(value)
  return { settled = true, value = value }
end

local function pending_confirm(run, request)
  local outcome = { settled = false }
  local thread = coroutine.create(function()
    local confirmed = OmkUi.confirm(request)
    outcome.settled, outcome.value = true, confirmed
    record(run, 'confirm:' .. request.id, 'resolve', { confirmed })
  end)
  assert(coroutine.resume(thread))
  return outcome
end

local CALLS = {
  openMenu = function(run, args) return done(OmkUi.openMenu(args[1], menu_handlers(run, panel_target(run, args[1])))) end,
  pushMenu = function(run, args) return done(OmkUi.pushMenu(args[1], args[2], menu_handlers(run, panel_target(run, args[1])))) end,
  openForm = function(run, args, step)
    return done(OmkUi.openForm(args[1], form_handlers(run, panel_target(run, args[1]), (step.handlers or {}).onSubmit)))
  end,
  updatePanel = function(_, args) return done(OmkUi.updatePanel(args[1])) end,
  closePanel = function(_, args) return done(OmkUi.closePanel(args[1])) end,
  confirm = function(run, args) return pending_confirm(run, args[1]) end,
  notify = function(_, args) return done(OmkUi.notify(args[1])) end,
  addRadialEntry = function(run, args)
    local target = 'radial:' .. args[1].id
    return done(OmkUi.addRadialEntry(args[1], function(childId) record(run, target, 'onSelect', { childId }) end))
  end,
  removeRadialEntry = function(_, args) return done(OmkUi.removeRadialEntry(args[1])) end,
  showPrompt = function(run, args)
    return done(OmkUi.showPrompt(args[1], function() record(run, 'prompt:' .. args[1].id, 'onComplete', {}) end))
  end,
  hidePrompt = function(_, args) return done(OmkUi.hidePrompt(args[1])) end,
}

local function fresh(list, cursor_name, run)
  local from = run.cursors[cursor_name] + 1
  run.cursors[cursor_name] = #list
  return { table.unpack(list, from, #list) }
end

local function warning_kinds(run)
  local kinds = {}
  for _, line in ipairs(fresh(run.world.lines, 'lines', run)) do
    local kind = line:match(WARNING_LINE)
    if kind ~= nil and run.warning_kinds[kind] then table.insert(kinds, kind) end
  end
  return kinds
end

local function forged_reply(run, reply)
  local handlers, kit_calls, threads = #run.handler_calls, #run.kit_calls, run.world:pending_threads()
  run.world:reply(reply, FORGED_CALLER)
  assert(run.world:pending_threads() == threads, 'a forged reply created a thread')
  assert(#run.handler_calls == handlers and #run.kit_calls == kit_calls, 'a forged reply ran a handler or called the kit')
end

local STEPS = {
  call = function(run, step)
    local call = assert(CALLS[step.call], 'unknown call: ' .. tostring(step.call))
    run.outcome = call(run, step.args, step)
  end,
  expectResult = function(run, step)
    assert(run.outcome.settled, 'the result is still pending: flush first')
    luassert.same(step.expectResult, run.outcome.value)
  end,
  reply = function(run, step) run.world:reply(step.reply) end,
  flush = function(run) run.world:run_threads() end,
  expectHandlers = function(run, step) luassert.same(step.expectHandlers, fresh(run.handler_calls, 'handlers', run)) end,
  expectKitCalls = function(run, step) luassert.same(step.expectKitCalls, fresh(run.kit_calls, 'kit_calls', run)) end,
  expectWarnings = function(run, step) luassert.same(step.expectWarnings, warning_kinds(run)) end,
  kitStopped = function(run)
    run.world:set_resource_state(KIT_RESOURCE, 'stopping')
    run.world:trigger_event(nil, 'onResourceStop', KIT_RESOURCE)
  end,
  kitReady = function(run)
    run.world:set_resource_state(KIT_RESOURCE, 'started')
    run.world:trigger_event(KIT_RESOURCE, 'omk_ui:ready')
  end,
  forgedReply = function(run, step) forged_reply(run, step.forgedReply) end,
}

local function step_name(step)
  for name, allowed in pairs(STEP_KEYS) do
    if step[name] ~= nil then
      for key in pairs(step) do assert(allowed[key], ('unknown key %s in a %s step'):format(key, name)) end
      return name
    end
  end
  error('unknown step: ' .. json.encode(step))
end

local function install_kit(run, answers)
  for _, name in ipairs(KIT_EXPORTS) do
    run.world:register_export(KIT_RESOURCE, name, function(...)
      local packed = table.pack(...)
      table.insert(run.kit_calls, { name = name, args = { table.unpack(packed, 1, packed.n) } })
      return answers[name] or DONE
    end)
  end
end

local function start(scenario)
  local run = {
    world = FivemFake.install(),
    kit_calls = {},
    handler_calls = {},
    openings = {},
    outcome = done(nil),
    cursors = { lines = 0, handlers = 0, kit_calls = 0 },
  }
  install_kit(run, scenario.kitAnswers or {})
  run.world:load_sdk()
  run.warning_kinds = {}
  for _, kind in pairs(OmkUi.SdkWarningKind) do run.warning_kinds[kind] = true end
  return run
end

function ScenarioRunner.run(scenario)
  local run = start(scenario)
  local succeeded, problem = pcall(function()
    for _, step in ipairs(scenario.steps) do STEPS[step_name(step)](run, step) end
  end)
  run.world:uninstall()
  if not succeeded then error(problem, 0) end
end

return ScenarioRunner
