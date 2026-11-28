local FivemFake = require('test.lua.support.fivem_fake')
local json = require('dkjson')

local VOCABULARIES_PATH = 'node_modules/@openmemorykit/ui/fixtures/vocabularies.json'

local function read_vocabularies()
  local file = assert(io.open(VOCABULARIES_PATH))
  local text = file:read('a')
  file:close()
  return json.decode(text, 1, nil, nil, nil)
end

describe('OmkUi vocabularies', function()
  local world, expected

  before_each(function()
    world = FivemFake.install()
    world:load_sdk()
    expected = read_vocabularies()
  end)

  after_each(function() world:uninstall() end)

  it('reads vocabularies.json of the contract', function()
    assert.is_not_nil(next(expected))
  end)

  it('gives every vocabulary of the contract the same names and values', function()
    for name, values in pairs(expected) do assert.same(values, OmkUi[name], name) end
  end)

  it('adds no vocabulary that the contract lacks', function()
    for name, value in pairs(OmkUi) do
      if type(value) == 'table' then assert.is_not_nil(expected[name], name) end
    end
  end)
end)
