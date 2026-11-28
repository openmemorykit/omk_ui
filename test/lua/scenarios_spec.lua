local ScenarioRunner = require('test.lua.support.scenario_runner')

local SHARED_SCENARIOS_MIN = 25

describe('shared scenarios on OmkUi', function()
  local names = ScenarioRunner.scenario_names()

  it('finds the shared scenarios of @openmemorykit/ui', function()
    assert.is_true(#names >= SHARED_SCENARIOS_MIN)
  end)

  it('reads files named after their scenario', function()
    for _, name in ipairs(names) do assert.equal(name, ScenarioRunner.read(name).name) end
  end)

  for _, name in ipairs(names) do
    it(name, function() ScenarioRunner.run(ScenarioRunner.read(name)) end)
  end
end)

describe('the Lua scenario runner', function()
  local open_menu = '{"call": "openMenu", "args": [{"version": 1, "kind": "menu", "id": "main", "title": "Main", "items": [{"kind": "link", "id": "next", "label": "Next"}]}]}'
  local select = '{"reply": {"kind": "itemSelected", "panelId": "main", "itemId": "next"}}'
  local right_handlers = '{"expectHandlers": [{"target": "panel:main#1", "handler": "onSelect", "args": ["next"]}]}'

  local function scenario_of(...)
    return ScenarioRunner.decode('{"name": "inline", "steps": [' .. table.concat({ ... }, ', ') .. ']}')
  end

  it('passes when every expectation holds', function()
    ScenarioRunner.run(scenario_of(open_menu, select, '{"flush": true}', right_handlers, '{"expectWarnings": []}'))
  end)

  for label, expectation in pairs({
    ['a wrong handler argument'] = '{"expectHandlers": [{"target": "panel:main#1", "handler": "onSelect", "args": ["other"]}]}',
    ['a missing handler call'] = '{"expectHandlers": []}',
    ['a wrong kit call'] = '{"expectKitCalls": [{"name": "closePanel", "args": ["main"]}]}',
    ['a wrong warning'] = '{"expectWarnings": ["invalidReply"]}',
    ['a wrong result'] = '{"expectResult": {"status": "refused", "errors": []}}',
  }) do
    it('fails on ' .. label, function()
      assert.has_error(function() ScenarioRunner.run(scenario_of(open_menu, select, '{"flush": true}', expectation)) end)
    end)
  end

  it('runs nothing before a flush', function()
    assert.has_error(function() ScenarioRunner.run(scenario_of(open_menu, select, right_handlers)) end)
  end)

  it('refuses an expectation on a confirm that is still pending', function()
    local confirm = '{"call": "confirm", "args": [{"version": 1, "id": "sure", "title": "Sure?", "text": "Really?", "confirmLabel": "Yes"}]}'
    assert.has_error(function() ScenarioRunner.run(scenario_of(confirm, '{"expectResult": false}')) end)
  end)

  it('refuses an unknown step and an unknown key in a step', function()
    assert.has_error(function() ScenarioRunner.run(scenario_of('{"expecthandlers": []}')) end)
    assert.has_error(function() ScenarioRunner.run(scenario_of('{"flush": true, "extra": 1}')) end)
  end)

  it('fails when a forged reply reaches a handler', function()
    local forged = '{"forgedReply": {"kind": "itemSelected", "panelId": "main", "itemId": "next"}}'
    ScenarioRunner.run(scenario_of(open_menu, forged, '{"flush": true}', '{"expectHandlers": []}'))
  end)
end)
