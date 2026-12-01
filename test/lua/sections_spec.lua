local SDK_PATH = 'omk_ui/lib/client.lua'
local SECTION_ORDER = { 'Vocabularies', 'State', 'Queue and threads', 'Dispatch', 'Reply control', 'API' }

local function source()
  local file = assert(io.open(SDK_PATH, 'r'))
  local text = file:read('a')
  file:close()
  return text
end

local function position_of(text, plain)
  local start = text:find(plain, 1, true)
  assert.is_not_nil(start, plain .. ' is missing from ' .. SDK_PATH)
  return start
end

describe('the layout of lib/client.lua', function()
  local text = source()

  it('keeps the sections in the order of the file header', function()
    local previous = 0
    for _, title in ipairs(SECTION_ORDER) do
      local at = position_of(text, '\n-- ' .. title .. ' ---')
      assert.is_true(at > previous, title .. ' is out of order')
      previous = at
    end
  end)

  it('lists the same sections in its header', function()
    local header = text:match('^[^\n]*\n%-%- Sections, in order: ([^\n]+)')
    assert.equal('vocabularies, state, queue and threads, dispatch, reply control, API.', header)
  end)

  local function assert_between(first, anchor, last)
    local at = position_of(text, anchor)
    assert.is_true(position_of(text, first) < at, anchor .. ' sits before ' .. first)
    assert.is_true(at < position_of(text, last), anchor .. ' sits after ' .. last)
  end

  it('keeps state free of console lines: they open the queue and threads section', function()
    assert_between('\n-- Queue and threads ---', 'local function neutralized(', '\nlocal function runHandler(')
    assert_between('\n-- Queue and threads ---', '\n-- Console lines', 'local function neutralized(')
  end)

  it('puts every reader of received data under one heading at the head of dispatch', function()
    local readers = {
      'local function readList(', 'local function readCallResult(', 'local function readKitVersion(', 'local function readNumber(',
      'local function readIdentifier(', 'local function readFormResult(', 'local FIELD_READERS = {',
    }
    for _, reader in ipairs(readers) do
      assert_between('\n-- Dispatch ---', '\n-- Reading received data', reader)
      assert_between('\n-- Reading received data', reader, '\n-- Calling the kit')
    end
  end)

  it('puts the registration of the export and the events under a wiring heading at the end of reply control', function()
    assert_between('\n-- Wiring', 'exports(REPLY_EXPORT', '\n-- API ---')
    assert_between('\n-- Wiring', 'AddEventHandler(RESOURCE_STOP_EVENT', '\n-- API ---')
    assert_between('\n-- Reply control ---', '\n-- Wiring', '\n-- API ---')
  end)
end)
