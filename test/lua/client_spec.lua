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
