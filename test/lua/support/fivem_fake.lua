-- Fake of the FiveM client natives used by lib/client.lua. Threads wait in a FIFO list:
-- nothing runs before run_threads(), so a test sees exactly what happened inside a call.
local FivemFake = {}

local SDK_PATH = 'omk_ui/lib/client.lua'
local CONSUMER_RESOURCE = 'notes'
local STARTED = 'started'
local GLOBAL_NAMES = { 'exports', 'GetInvokingResource', 'GetResourceState', 'GetGameTimer', 'CreateThread', 'promise', 'Citizen', 'AddEventHandler', 'TriggerEvent', 'print', 'OmkUi' }

local World = {}
World.__index = World

function World:register_export(resource, name, implementation)
  self.registered_exports[resource] = self.registered_exports[resource] or {}
  self.registered_exports[resource][name] = implementation
end

function World:with_invoker(invoker, action, ...)
  local previous = self.invoking_resource
  self.invoking_resource = invoker
  local results = table.pack(pcall(action, ...))
  self.invoking_resource = previous
  if not results[1] then error(results[2], 0) end
  return table.unpack(results, 2, results.n)
end

function World:call_export(resource, name, invoker, ...)
  local implementation = (self.registered_exports[resource] or {})[name]
  if implementation == nil then error(('No such export %s in resource %s'):format(name, resource), 0) end
  local was_inside = self.inside_export_call
  self.inside_export_call = was_inside or resource == CONSUMER_RESOURCE
  local results = table.pack(pcall(self.with_invoker, self, invoker, implementation, ...))
  self.inside_export_call = was_inside
  if not results[1] then error(results[2], 0) end
  return table.unpack(results, 2, results.n)
end

function World:reply(reply, invoker)
  return self:call_export(CONSUMER_RESOURCE, 'omk_ui_reply', invoker or 'omk_ui', reply)
end

function World:trigger_event(invoker, name, ...)
  local arguments = table.pack(...)
  self:with_invoker(invoker, function()
    for _, handler in ipairs(self.event_handlers[name] or {}) do handler(table.unpack(arguments, 1, arguments.n)) end
  end)
end

function World:run_threads()
  while #self.threads > 0 do
    local thread = coroutine.create(table.remove(self.threads, 1))
    local ok, problem = coroutine.resume(thread)
    if not ok then error(problem, 0) end
  end
end

function World:pending_threads()
  return #self.threads
end

function World:set_resource_state(resource, state)
  self.resource_states[resource] = state
end

function World:advance_clock(milliseconds)
  self.clock = self.clock + milliseconds
end

function World:load_sdk()
  assert(loadfile(SDK_PATH))()
end

function World:uninstall()
  for _, name in ipairs(GLOBAL_NAMES) do _G[name] = self.saved_globals[name] end
end

local function new_promise(world)
  local pending = { settled = false, callbacks = {} }
  function pending:resolve(value)
    if self.settled then return end
    if world.inside_export_call then world.settled_inside_export_call = world.settled_inside_export_call + 1 end
    self.settled, self.value = true, value
    for _, callback in ipairs(self.callbacks) do callback(value) end
  end
  function pending:next(callback)
    if self.settled then callback(self.value) else table.insert(self.callbacks, callback) end
  end
  return pending
end

local function await(pending)
  if not coroutine.isyieldable() then error('Citizen.Await needs a thread', 2) end
  if pending.settled then return pending.value end
  local thread = coroutine.running()
  pending:next(function(value)
    local ok, problem = coroutine.resume(thread, value)
    if not ok then error(problem, 0) end
  end)
  return coroutine.yield()
end

local function export_proxy(world, resource)
  return setmetatable({}, {
    __index = function(_, name)
      return function(_, ...) return world:call_export(resource, name, CONSUMER_RESOURCE, ...) end
    end,
  })
end

local function install_globals(world)
  _G.exports = setmetatable({}, {
    __call = function(_, name, implementation) world:register_export(CONSUMER_RESOURCE, name, implementation) end,
    __index = function(_, resource) return export_proxy(world, resource) end,
  })
  _G.GetInvokingResource = function() return world.invoking_resource end
  _G.GetResourceState = function(resource) return world.resource_states[resource] or STARTED end
  _G.GetGameTimer = function() return world.clock end
  _G.CreateThread = function(task) table.insert(world.threads, task) end
  _G.promise = { new = function() return new_promise(world) end }
  _G.Citizen = { Await = await, CreateThread = _G.CreateThread }
  _G.AddEventHandler = function(name, handler)
    world.event_handlers[name] = world.event_handlers[name] or {}
    table.insert(world.event_handlers[name], handler)
  end
  _G.TriggerEvent = function(name, ...) world:trigger_event(CONSUMER_RESOURCE, name, ...) end
  _G.print = function(...)
    local parts = table.pack(...)
    for index = 1, parts.n do parts[index] = tostring(parts[index]) end
    table.insert(world.lines, table.concat(parts, '\t', 1, parts.n))
  end
  _G.OmkUi = nil
end

function FivemFake.install()
  local world = setmetatable({
    consumer = CONSUMER_RESOURCE,
    registered_exports = {},
    resource_states = {},
    event_handlers = {},
    threads = {},
    lines = {},
    clock = 0,
    inside_export_call = false,
    settled_inside_export_call = 0,
    saved_globals = {},
  }, World)
  for _, name in ipairs(GLOBAL_NAMES) do world.saved_globals[name] = _G[name] end
  install_globals(world)
  return world
end

return FivemFake
