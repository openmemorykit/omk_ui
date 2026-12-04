-- OMK UI SDK for Lua resources: client_script '@omk_ui/lib/client.lua', then call OmkUi.
-- Sections, in order: vocabularies, state, queue and threads, dispatch, reply control, API.
-- OmkUi is the only global this file creates.

OmkUi = {}

-- Vocabularies ---------------------------------------------------------------

OmkUi.ContractVersion = { V1 = 1 }
OmkUi.PanelKind = { Form = 'form', Menu = 'menu' }
OmkUi.ItemKind = { Action = 'action', Cycle = 'cycle', Info = 'info', Link = 'link', Section = 'section', Text = 'text', Toggle = 'toggle' }
OmkUi.ActionVariant = { Danger = 'danger', Primary = 'primary', Secondary = 'secondary' }
OmkUi.IconName = {
  Check = 'check', Close = 'close', Info = 'info', List = 'list', Plus = 'plus', Power = 'power',
  Settings = 'settings', Shield = 'shield', Trash = 'trash', User = 'user', Users = 'users', Warning = 'warning',
}
OmkUi.RuleKind = { Format = 'format', MinLength = 'minLength', Required = 'required' }
OmkUi.TextFormat = { Digits = 'digits', Hex = 'hex', PlayerIdentifier = 'playerIdentifier', Slug = 'slug' }
OmkUi.NotificationTone = { Error = 'error', Info = 'info', Success = 'success', Warning = 'warning' }
OmkUi.BadgeTone = { Error = 'error', Info = 'info', Neutral = 'neutral', Success = 'success', Warning = 'warning' }
OmkUi.CloseReason = {
  Back = 'back', CloseAll = 'closeAll', ClosedByOwner = 'closedByOwner', Discarded = 'discarded',
  KitStopped = 'kitStopped', RadialSelection = 'radialSelection',
}
OmkUi.ReplyKind = {
  ConfirmAnswered = 'confirmAnswered', FormSubmitted = 'formSubmitted', ItemSelected = 'itemSelected', PanelClosed = 'panelClosed',
  PromptCompleted = 'promptCompleted', RadialSelected = 'radialSelected', ValueChanged = 'valueChanged',
}
OmkUi.CallStatus = { Done = 'done', Refused = 'refused' }
OmkUi.FormOutcome = { Accepted = 'accepted', Rejected = 'rejected' }
OmkUi.ContractErrorCode = {
  AlreadyOpen = 'alreadyOpen', BadIdentifier = 'badIdentifier', DuplicateId = 'duplicateId', FunctionNotAllowed = 'functionNotAllowed',
  Missing = 'missing', NotOwner = 'notOwner', Occupied = 'occupied', OpenBlocked = 'openBlocked', OutOfRange = 'outOfRange',
  QuotaExceeded = 'quotaExceeded', RadialFull = 'radialFull', RateLimited = 'rateLimited', SparseList = 'sparseList',
  StackFull = 'stackFull', TooLarge = 'tooLarge', TooLong = 'tooLong', TooMany = 'tooMany', UnknownPanel = 'unknownPanel',
  UnknownValue = 'unknownValue', UnsupportedVersion = 'unsupportedVersion', WrongType = 'wrongType',
}
OmkUi.OpenBlocker = {
  Cooldown = 'cooldown', NoRadialEntry = 'noRadialEntry', OtherNuiFocus = 'otherNuiFocus', PauseMenu = 'pauseMenu',
  Reserved = 'reserved', ScreenFaded = 'screenFaded', VehicleMoving = 'vehicleMoving',
}
OmkUi.PromptMode = { Hold = 'hold', Press = 'press' }
OmkUi.SdkWarningKind = {
  CallRefused = 'callRefused', InvalidCallResult = 'invalidCallResult', InvalidReply = 'invalidReply',
  SubmitFailed = 'submitFailed', UnknownTarget = 'unknownTarget',
}

local ReplyKind = OmkUi.ReplyKind
local CallStatus = OmkUi.CallStatus
local CloseReason = OmkUi.CloseReason
local FormOutcome = OmkUi.FormOutcome
local ContractErrorCode = OmkUi.ContractErrorCode
local SdkWarningKind = OmkUi.SdkWarningKind

-- A resource that replaces a base function in its own environment must not change how replies are read.
local type, rawget, rawlen, next, pcall, tostring = type, rawget, rawlen, next, pcall, tostring

local KIT_RESOURCE = 'omk_ui'
local REPLY_EXPORT = 'omk_ui_reply'
local KIT_READY_EVENT = 'omk_ui:ready'
local RESOURCE_STOP_EVENT = 'onResourceStop'

local KitExport = {
  OpenPanel = 'openPanel', PushPanel = 'pushPanel', UpdatePanel = 'updatePanel', ClosePanel = 'closePanel',
  ResolveForm = 'resolveForm', Confirm = 'confirm', Notify = 'notify', AddRadialEntry = 'addRadialEntry',
  RemoveRadialEntry = 'removeRadialEntry', ShowPrompt = 'showPrompt', HidePrompt = 'hidePrompt',
}
local KitQuery = { Version = 'version' }
local LuaType = { Table = 'table', String = 'string', Number = 'number', Boolean = 'boolean' }
local ClaimKind = { Claimed = 'claimed', Evicted = 'evicted', Missing = 'missing' }
local LineKind = { ForgedCall = 'forgedCall', HandlerFailed = 'handlerFailed', Refused = 'refused' }
local FormResultKey = { Outcome = 'outcome', KeepOpen = 'keepOpen', FieldErrors = 'fieldErrors', Message = 'message' }
local FieldCheck = {
  Identifier = 'identifier', OptionalIdentifier = 'optionalIdentifier', SubmissionId = 'submissionId',
  Flag = 'flag', FieldValues = 'fieldValues', FieldValue = 'fieldValue', CloseReason = 'closeReason',
}

local REPLY_FIELDS = {
  [ReplyKind.ItemSelected] = { { 'panelId', FieldCheck.Identifier }, { 'itemId', FieldCheck.Identifier } },
  [ReplyKind.ValueChanged] = { { 'panelId', FieldCheck.Identifier }, { 'itemId', FieldCheck.Identifier }, { 'value', FieldCheck.FieldValue } },
  [ReplyKind.FormSubmitted] = { { 'panelId', FieldCheck.Identifier }, { 'submissionId', FieldCheck.SubmissionId }, { 'values', FieldCheck.FieldValues } },
  [ReplyKind.ConfirmAnswered] = { { 'confirmId', FieldCheck.Identifier }, { 'confirmed', FieldCheck.Flag } },
  [ReplyKind.PanelClosed] = { { 'panelId', FieldCheck.Identifier }, { 'reason', FieldCheck.CloseReason } },
  [ReplyKind.RadialSelected] = { { 'entryId', FieldCheck.Identifier }, { 'childId', FieldCheck.OptionalIdentifier } },
  [ReplyKind.PromptCompleted] = { { 'promptId', FieldCheck.Identifier } },
}
local PANEL_REPLY_KINDS = { [ReplyKind.ItemSelected] = true, [ReplyKind.ValueChanged] = true, [ReplyKind.FormSubmitted] = true }

local KIND_FIELD = 'kind'
local PANEL_INSTANCES_MAX = 8
local REPLY_QUEUE_MAX_LENGTH = 1000
local PANEL_MAX_ITEMS = 1000
local MAX_REPORTED_ERRORS = 20
local CONTRACT_VERSIONS_MAX = 16
local ONCE_PER_MINUTE_MS = 60000
local SAFE_INTEGER_MAX = 9007199254740991
local IDENTIFIER_PATTERN = '^[a-z0-9][a-z0-9_.:%-]*$'
local IDENTIFIER_MAX_LENGTH = 64
local RESERVED_NAMES = { constructor = true, prototype = true, __proto__ = true }
local FIELD_VALUE_MAX_LENGTH = 500
local DESCRIPTION_MAX_LENGTH = 240
local UTF8_MAX_BYTES = 4
local RADIAL_COPY_FIRST_DEPTH = 1
local CONTRACT_ERROR_PATH_MAX_LENGTH = 256
local CONTRACT_ERROR_DETAIL_MAX_LENGTH = 1024
local RADIAL_COPY_DEPTH_MAX = 4
local LINE_PREFIX = '[omk_ui sdk]'
local LINE_DETAIL_MAX_LENGTH = 200
local NEUTRAL_CHARACTER = ' '
local COLOUR_CODE_PATTERN = '%^(%d)'
local NEUTRAL_COLOUR_CODE = '^ %1'
local NO_CALLER = '-'
local NO_INVOKING_RESOURCE = ''
local NO_ERROR = 'unknown'
local CALL_RESULT_DETAIL = 'callResult'
local QUEUE_FULL_DETAIL = 'queueFull'
local PANEL_INSTANCES_DETAIL = 'panelInstances'
local CONFIRM_OUTSIDE_THREAD = 'OmkUi.confirm must run inside a thread (CreateThread)'

-- Unicode format characters (\p{Cf}) and line separators can reorder or hide text in the console.
local HIDDEN_CHARACTER_RANGES = {
  { 0x00AD, 0x00AD }, { 0x0600, 0x0605 }, { 0x061C, 0x061C }, { 0x06DD, 0x06DD }, { 0x070F, 0x070F },
  { 0x0890, 0x0891 }, { 0x08E2, 0x08E2 }, { 0x180E, 0x180E }, { 0x200B, 0x200F }, { 0x2028, 0x202E },
  { 0x2060, 0x2064 }, { 0x2066, 0x206F }, { 0xFEFF, 0xFEFF }, { 0xFFF9, 0xFFFB }, { 0x110BD, 0x110BD },
  { 0x110CD, 0x110CD }, { 0x13430, 0x1343F }, { 0x1BCA0, 0x1BCA3 }, { 0x1D173, 0x1D17A }, { 0xE0001, 0xE0001 },
  { 0xE0020, 0xE007F },
}

local function valueSet(vocabulary)
  local set = {}
  for _, value in pairs(vocabulary) do set[value] = true end
  return set
end

local CLOSE_REASONS = valueSet(CloseReason)
local CONTRACT_ERROR_CODES = valueSet(ContractErrorCode)

-- State ----------------------------------------------------------------------

local function newOrderedStore()
  return { keys = {}, values = {} }
end

local function storeSet(store, key, value)
  if store.values[key] == nil then table.insert(store.keys, key) end
  store.values[key] = value
end

local function storeDelete(store, key)
  if store.values[key] == nil then return end
  store.values[key] = nil
  for index, existing in ipairs(store.keys) do
    if existing == key then
      table.remove(store.keys, index)
      return
    end
  end
end

local function storeTake(store, key)
  local value = store.values[key]
  storeDelete(store, key)
  return value
end

local function storeValues(store)
  local values = {}
  for _, key in ipairs(store.keys) do table.insert(values, store.values[key]) end
  return values
end

local function storeClear(store)
  store.keys, store.values = {}, {}
end

local panelInstances = newOrderedStore()
-- An evicted instance still gets its PanelClosed from the kit: that reply must not reach the next instance.
local evictedCounts = {}
local closedEntries = {}
local confirms = newOrderedStore()
local prompts = newOrderedStore()
local radials = newOrderedStore()
local replyQueue = { generation = 0, pending = 0 }
local lastPrintedAt = {}

local function unclaimedInstances(panelId)
  local unclaimed = {}
  for _, entry in ipairs(panelInstances.values[panelId] or {}) do
    if not closedEntries[entry] then table.insert(unclaimed, entry) end
  end
  return unclaimed
end

local function addPanelInstance(panelId, entry)
  local unclaimed = unclaimedInstances(panelId)
  local evicted = #unclaimed >= PANEL_INSTANCES_MAX and unclaimed[1] or nil
  local instances = {}
  for _, instance in ipairs(panelInstances.values[panelId] or {}) do
    if instance ~= evicted then table.insert(instances, instance) end
  end
  table.insert(instances, entry)
  storeSet(panelInstances, panelId, instances)
  if evicted ~= nil then evictedCounts[panelId] = (evictedCounts[panelId] or 0) + 1 end
  return evicted
end

local function peekPanelInstance(panelId)
  if evictedCounts[panelId] ~= nil then return ClaimKind.Evicted end
  local entry = unclaimedInstances(panelId)[1]
  if entry == nil then return ClaimKind.Missing end
  return ClaimKind.Claimed, entry
end

local function claimPanelInstance(panelId)
  local evicted = evictedCounts[panelId]
  if evicted ~= nil then
    evictedCounts[panelId] = evicted > 1 and evicted - 1 or nil
    return ClaimKind.Evicted
  end
  local kind, entry = peekPanelInstance(panelId)
  if kind == ClaimKind.Claimed then closedEntries[entry] = true end
  return kind, entry
end

local function hasPanelInstance(panelId, entry)
  for _, instance in ipairs(panelInstances.values[panelId] or {}) do
    if instance == entry then return true end
  end
  return false
end

local function removePanelInstance(panelId, entry)
  closedEntries[entry] = nil
  local remaining = {}
  for _, instance in ipairs(panelInstances.values[panelId] or {}) do
    if instance ~= entry then table.insert(remaining, instance) end
  end
  if #remaining == 0 then storeDelete(panelInstances, panelId) else storeSet(panelInstances, panelId, remaining) end
end

local function allPanelInstances()
  local all = {}
  for _, instances in ipairs(storeValues(panelInstances)) do
    for _, entry in ipairs(instances) do table.insert(all, entry) end
  end
  return all
end

local function clearPanelInstances()
  storeClear(panelInstances)
  evictedCounts, closedEntries = {}, {}
end

-- Queue and threads ----------------------------------------------------------
-- Console lines

local function isHiddenCodepoint(codepoint)
  if codepoint < 0x20 or (codepoint >= 0x7F and codepoint <= 0x9F) then return true end
  for _, range in ipairs(HIDDEN_CHARACTER_RANGES) do
    if codepoint >= range[1] and codepoint <= range[2] then return true end
  end
  return false
end

local function printableCharacter(character)
  if utf8.len(character) ~= 1 or isHiddenCodepoint(utf8.codepoint(character)) then return NEUTRAL_CHARACTER end
  return character
end

-- Bytes outside a UTF-8 sequence never match utf8.charpattern: they are dropped.
local function neutralized(text)
  local characters = {}
  local bounded = string.sub(text, 1, LINE_DETAIL_MAX_LENGTH * UTF8_MAX_BYTES)
  for character in string.gmatch(bounded, utf8.charpattern) do table.insert(characters, printableCharacter(character)) end
  local printable = string.gsub(table.concat(characters), COLOUR_CODE_PATTERN, NEUTRAL_COLOUR_CODE)
  local cut = utf8.offset(printable, LINE_DETAIL_MAX_LENGTH + 1)
  return cut == nil and printable or string.sub(printable, 1, cut - 1)
end

local function printLine(kind, detail)
  print(string.format('%s %s: %s', LINE_PREFIX, kind, neutralized(detail)))
end

local function isDueAgain(key)
  local now = GetGameTimer()
  local last = lastPrintedAt[key]
  if last ~= nil and now - last < ONCE_PER_MINUTE_MS then return false end
  lastPrintedAt[key] = now
  return true
end

local function callerName(caller)
  if type(caller) == LuaType.String and #caller > 0 then return caller end
  return NO_CALLER
end

local function reportForgedCall(event, caller)
  if isDueAgain(event) then printLine(LineKind.ForgedCall, string.format('%s from %s', event, callerName(caller))) end
end

local function describeError(contractError)
  return string.format('%s: %s', contractError.path, contractError.code)
end

local function describeErrors(errors)
  local first = errors[1]
  return first == nil and NO_ERROR or describeError(first)
end

local function printRefusal(exportName, errors)
  local described = {}
  for _, contractError in ipairs(errors) do table.insert(described, describeError(contractError)) end
  printLine(string.format('%s %s', LineKind.Refused, exportName), table.concat(described, ', '))
end

-- Handlers and threads
-- Each reply gets a thread of its own, created in the order of reception: a handler
-- that waits (confirm, a server round trip in onSubmit) never holds back the next one.

local function describedProblem(problem)
  local described, text = pcall(tostring, problem)
  return described and type(text) == LuaType.String and text or NO_ERROR
end

local function runHandler(handler, ...)
  if handler == nil then return end
  local succeeded, problem = pcall(handler, ...)
  if not succeeded then printLine(LineKind.HandlerFailed, describedProblem(problem)) end
end

local function runHandlerInThread(handler, ...)
  if handler == nil then return end
  local arguments = table.pack(...)
  CreateThread(function() runHandler(handler, table.unpack(arguments, 1, arguments.n)) end)
end

-- Resolving in the export call would resume the waiting confirm inside the kit's call.
local function settleInThread(pending, confirmed)
  CreateThread(function() pending:resolve(confirmed) end)
end

local function enqueueReply(item, dispatch)
  if replyQueue.pending >= REPLY_QUEUE_MAX_LENGTH then
    printLine(SdkWarningKind.InvalidReply, QUEUE_FULL_DETAIL)
    return
  end
  replyQueue.pending = replyQueue.pending + 1
  local generation = replyQueue.generation
  CreateThread(function()
    if generation ~= replyQueue.generation then return end
    replyQueue.pending = replyQueue.pending - 1
    dispatch(item)
  end)
end

local function clearReplyQueue()
  replyQueue.generation = replyQueue.generation + 1
  replyQueue.pending = 0
end

-- Dispatch -------------------------------------------------------------------
-- Reading received data
-- A received value is hostile until read: closed lists, rawget and next only, so that no
-- metamethod of a received table ever runs; unknown fields are left out of the copy.

local function countKeys(raw, limit)
  local count, key = 0, next(raw)
  while key ~= nil and count < limit do
    count = count + 1
    key = next(raw, key)
  end
  return count
end

local function readList(raw, maxLength, readItem)
  if type(raw) ~= LuaType.Table then return nil end
  local length = rawlen(raw)
  if length > maxLength or countKeys(raw, maxLength + 1) ~= length then return nil end
  local list = {}
  for index = 1, length do
    local item = readItem(rawget(raw, index))
    if item == nil then return nil end
    list[index] = item
  end
  return list
end

local function readContractError(raw)
  if type(raw) ~= LuaType.Table then return nil end
  local path, code, detail = rawget(raw, 'path'), rawget(raw, 'code'), rawget(raw, 'detail')
  if type(path) ~= LuaType.String or type(code) ~= LuaType.String or not CONTRACT_ERROR_CODES[code] then return nil end
  if #path > CONTRACT_ERROR_PATH_MAX_LENGTH then return nil end
  if detail ~= nil and (type(detail) ~= LuaType.String or #detail > CONTRACT_ERROR_DETAIL_MAX_LENGTH) then return nil end
  return { path = path, code = code, detail = detail }
end

local function readCallResult(answer)
  if type(answer) ~= LuaType.Table then return nil end
  local status = rawget(answer, 'status')
  if status == CallStatus.Done then return { status = CallStatus.Done } end
  if status ~= CallStatus.Refused then return nil end
  local errors = readList(rawget(answer, 'errors'), MAX_REPORTED_ERRORS, readContractError)
  return errors and { status = CallStatus.Refused, errors = errors } or nil
end
local function readNumber(value)
  if type(value) == LuaType.Number and value == value then return value end
  return nil
end

local function readKitVersion(answer)
  if type(answer) ~= LuaType.Table then return nil end
  local kit, contract = rawget(answer, 'kit'), rawget(answer, 'contract')
  if type(kit) ~= LuaType.String then return nil end
  local single = readNumber(contract)
  if single ~= nil then return { kit = kit, contract = { single } } end
  local versions = readList(contract, CONTRACT_VERSIONS_MAX, readNumber)
  return versions and { kit = kit, contract = versions } or nil
end

-- The pattern admits ASCII only, so the byte length is the length in characters.
local function readIdentifier(value)
  if type(value) ~= LuaType.String then return nil, ContractErrorCode.WrongType end
  if #value > IDENTIFIER_MAX_LENGTH or string.find(value, IDENTIFIER_PATTERN) == nil or RESERVED_NAMES[value] then
    return nil, ContractErrorCode.BadIdentifier
  end
  return value
end

-- The byte length is measured first, so that no text is walked beyond what its length allows.
local function textReader(maxLength)
  return function(value)
    if type(value) ~= LuaType.String then return nil, ContractErrorCode.WrongType end
    if #value > maxLength * UTF8_MAX_BYTES then return nil, ContractErrorCode.TooLong end
    local length = utf8.len(value)
    if length == nil then return nil, ContractErrorCode.WrongType end
    if length > maxLength then return nil, ContractErrorCode.TooLong end
    return value
  end
end

local readFieldText = textReader(FIELD_VALUE_MAX_LENGTH)
local readDescription = textReader(DESCRIPTION_MAX_LENGTH)

local function readFlag(value)
  if type(value) ~= LuaType.Boolean then return nil, ContractErrorCode.WrongType end
  return value
end

local function readFieldValue(value)
  local valueType = type(value)
  if valueType == LuaType.String then return readFieldText(value) end
  if valueType == LuaType.Boolean then return value end
  if valueType == LuaType.Number and value == value then return value end
  return nil, ContractErrorCode.WrongType
end

local function recordReader(readValue)
  return function(raw)
    if type(raw) ~= LuaType.Table then return nil, ContractErrorCode.WrongType end
    local record, count = {}, 0
    local key, value = next(raw)
    while key ~= nil do
      count = count + 1
      if count > PANEL_MAX_ITEMS then return nil, ContractErrorCode.TooMany end
      local identifier, keyProblem = readIdentifier(key)
      local readValueOf, valueProblem = readValue(value)
      if identifier == nil or valueProblem ~= nil then return nil, keyProblem or valueProblem end
      record[identifier] = readValueOf
      key, value = next(raw, key)
    end
    return record
  end
end

local readFieldValues = recordReader(readFieldValue)
local readFieldErrors = recordReader(readDescription)

local function readSubmissionId(value)
  local integer = type(value) == LuaType.Number and math.tointeger(value) or nil
  if integer == nil then return nil, ContractErrorCode.WrongType end
  if integer < 0 or integer > SAFE_INTEGER_MAX then return nil, ContractErrorCode.OutOfRange end
  return integer
end

local FIELD_READERS = {
  [FieldCheck.Identifier] = readIdentifier,
  [FieldCheck.OptionalIdentifier] = function(value)
    if value == nil then return nil end
    return readIdentifier(value)
  end,
  [FieldCheck.SubmissionId] = readSubmissionId,
  [FieldCheck.Flag] = readFlag,
  [FieldCheck.FieldValue] = readFieldValue,
  [FieldCheck.FieldValues] = readFieldValues,
  [FieldCheck.CloseReason] = function(value)
    if type(value) ~= LuaType.String or not CLOSE_REASONS[value] then return nil, ContractErrorCode.UnknownValue end
    return value
  end,
}
-- What onSubmit returns is read like a reply, against FormResultSchema: strict keys, bounded texts.
local FORM_RESULT_READERS = {
  [FormOutcome.Accepted] = { [FormResultKey.KeepOpen] = readFlag },
  [FormOutcome.Rejected] = { [FormResultKey.FieldErrors] = readFieldErrors, [FormResultKey.Message] = readDescription },
}

local function readFormResult(raw)
  if type(raw) ~= LuaType.Table then return nil end
  local outcome = rawget(raw, FormResultKey.Outcome)
  local readers = FORM_RESULT_READERS[outcome]
  if readers == nil then return nil end
  local result = { [FormResultKey.Outcome] = outcome }
  local key, value = next(raw)
  while key ~= nil do
    if key ~= FormResultKey.Outcome then
      local readField = readers[key]
      if readField == nil then return nil end
      local checked, problem = readField(value)
      if problem ~= nil then return nil end
      result[key] = checked
    end
    key, value = next(raw, key)
  end
  return result
end

-- Calling the kit

local function unreadableCallResult()
  printLine(SdkWarningKind.InvalidCallResult, CALL_RESULT_DETAIL)
  return { status = CallStatus.Refused, errors = { { path = '', code = ContractErrorCode.WrongType, detail = CALL_RESULT_DETAIL } } }
end

local function invokeKitExport(exportName, ...)
  local kit = exports[KIT_RESOURCE]
  return kit[exportName](kit, ...)
end

-- The SDK does not validate calls (the kit does, 4.4): a refusal is printed for the developer.
local function callKit(exportName, ...)
  local answered, answer = pcall(invokeKitExport, exportName, ...)
  local result = answered and readCallResult(answer) or nil
  if result == nil then return unreadableCallResult() end
  if result.status == CallStatus.Refused then printRefusal(exportName, result.errors) end
  return result
end

local function isDone(result)
  return result.status == CallStatus.Done
end

-- Settling replies

local function unknownTarget(kind, identifier)
  printLine(SdkWarningKind.UnknownTarget, string.format('%s:%s', kind, identifier))
end

local function withPanelTarget(item, use)
  local reply, target = item.reply, item.target
  if target ~= nil and hasPanelInstance(reply.panelId, target) then use(target) else unknownTarget(reply.kind, reply.panelId) end
end

local function formResultOf(onSubmit, values)
  return readFormResult(onSubmit(values))
end

local function settledFormResult(entry, panelId, values)
  local succeeded, result = pcall(formResultOf, entry.onSubmit, values)
  if succeeded and result ~= nil then return result end
  printLine(SdkWarningKind.SubmitFailed, panelId)
  return { outcome = FormOutcome.Rejected }
end

local function submitForm(entry, reply)
  local result = settledFormResult(entry, reply.panelId, reply.values)
  if not hasPanelInstance(reply.panelId, entry) then return end
  if not isDone(callKit(KitExport.ResolveForm, reply.panelId, reply.submissionId, result)) then
    printLine(SdkWarningKind.CallRefused, KitExport.ResolveForm)
  end
end
local QUEUED_REPLY_DISPATCHERS = {
  [ReplyKind.ItemSelected] = function(item)
    withPanelTarget(item, function(entry) runHandler(entry.onSelect, item.reply.itemId) end)
  end,
  [ReplyKind.ValueChanged] = function(item)
    withPanelTarget(item, function(entry) runHandler(entry.onChange, item.reply.itemId, item.reply.value) end)
  end,
  [ReplyKind.FormSubmitted] = function(item)
    withPanelTarget(item, function(entry)
      if entry.onSubmit == nil then unknownTarget(item.reply.kind, item.reply.panelId) else submitForm(entry, item.reply) end
    end)
  end,
  [ReplyKind.RadialSelected] = function(item)
    local registration = radials.values[item.reply.entryId]
    if registration == nil then unknownTarget(item.reply.kind, item.reply.entryId) else runHandler(registration.onSelect, item.reply.childId) end
  end,
  [ReplyKind.PromptCompleted] = function(item)
    local registration = prompts.values[item.reply.promptId]
    if registration == nil then unknownTarget(item.reply.kind, item.reply.promptId) else runHandler(registration.onComplete) end
  end,
}

local function dispatchQueuedReply(item)
  QUEUED_REPLY_DISPATCHERS[item.reply.kind](item)
end

local function settleConfirm(reply)
  local pending = storeTake(confirms, reply.confirmId)
  if pending == nil then unknownTarget(reply.kind, reply.confirmId) else settleInThread(pending, reply.confirmed) end
end

local function closeOnReception(reply)
  local kind, entry = claimPanelInstance(reply.panelId)
  if kind == ClaimKind.Evicted then return end
  if kind == ClaimKind.Missing then
    unknownTarget(reply.kind, reply.panelId)
    return
  end
  CreateThread(function()
    if not hasPanelInstance(reply.panelId, entry) then return end
    runHandler(entry.onClose, reply.reason)
    removePanelInstance(reply.panelId, entry)
  end)
end

-- A reply belongs to the instance open when it arrives, not to the one open when its thread runs.
local function bindOnReception(reply)
  if not PANEL_REPLY_KINDS[reply.kind] then return { reply = reply } end
  local kind, entry = peekPanelInstance(reply.panelId)
  if kind == ClaimKind.Evicted then
    unknownTarget(reply.kind, reply.panelId)
    return nil
  end
  return { reply = reply, target = entry }
end

local function closeEverythingOnKitStop()
  clearReplyQueue()
  for _, pending in ipairs(storeValues(confirms)) do settleInThread(pending, false) end
  storeClear(confirms)
  for _, entry in ipairs(allPanelInstances()) do runHandlerInThread(entry.onClose, CloseReason.KitStopped) end
  clearPanelInstances()
  storeClear(prompts)
end

local function registerRadialEntriesAgain()
  for _, registration in ipairs(storeValues(radials)) do
    if not isDone(callKit(KitExport.AddRadialEntry, registration.entry)) then
      printLine(SdkWarningKind.CallRefused, KitExport.AddRadialEntry)
    end
  end
end

-- Reply control --------------------------------------------------------------

local function problemAt(path, code)
  return string.format('%s: %s', path, code)
end

local function readReply(raw)
  if type(raw) ~= LuaType.Table then return nil, problemAt('', ContractErrorCode.WrongType) end
  local kind = rawget(raw, KIND_FIELD)
  local fields = type(kind) == LuaType.String and REPLY_FIELDS[kind] or nil
  if fields == nil then return nil, problemAt(KIND_FIELD, ContractErrorCode.UnknownValue) end
  local reply = { kind = kind }
  for _, field in ipairs(fields) do
    local name, check = field[1], field[2]
    local value, problem = FIELD_READERS[check](rawget(raw, name))
    if problem ~= nil then return nil, problemAt(name, problem) end
    reply[name] = value
  end
  return reply
end

local function receiveReply(raw)
  local reply, problem = readReply(raw)
  if reply == nil then
    printLine(SdkWarningKind.InvalidReply, problem)
  elseif reply.kind == ReplyKind.ConfirmAnswered then
    settleConfirm(reply)
  elseif reply.kind == ReplyKind.PanelClosed then
    closeOnReception(reply)
  else
    local item = bindOnReception(reply)
    if item ~= nil then enqueueReply(item, dispatchQueuedReply) end
  end
end

local function fromKitOnly(event, listener)
  return function(...)
    local caller = GetInvokingResource()
    if caller == KIT_RESOURCE then listener(...) else reportForgedCall(event, caller) end
  end
end

local function triggeredByTheEngine(caller)
  return caller == nil or caller == NO_INVOKING_RESOURCE
end

local function onResourceStop(resourceName)
  if resourceName ~= KIT_RESOURCE then return end
  local caller = GetInvokingResource()
  if triggeredByTheEngine(caller) then
    closeEverythingOnKitStop()
  else
    reportForgedCall(RESOURCE_STOP_EVENT, caller)
  end
end

-- Wiring

exports(REPLY_EXPORT, fromKitOnly(REPLY_EXPORT, receiveReply))
AddEventHandler(KIT_READY_EVENT, fromKitOnly(KIT_READY_EVENT, registerRadialEntriesAgain))
AddEventHandler(RESOURCE_STOP_EVENT, onResourceStop)

-- API ------------------------------------------------------------------------

-- The entry is kept as the kit accepted it: the resource may reuse its own table afterwards.
local function copiedData(value, depth)
  local valueType = type(value)
  if valueType ~= LuaType.Table then
    if valueType == LuaType.String or valueType == LuaType.Number or valueType == LuaType.Boolean then return value end
    return nil
  end
  if depth > RADIAL_COPY_DEPTH_MAX then return nil end
  local copy = {}
  local key, item = next(value)
  while key ~= nil do
    local keyType = type(key)
    if keyType == LuaType.String or keyType == LuaType.Number then copy[key] = copiedData(item, depth + 1) end
    key, item = next(value, key)
  end
  return copy
end

local function handlersOf(handlers)
  return type(handlers) == LuaType.Table and handlers or {}
end

local function menuEntry(handlers)
  local given = handlersOf(handlers)
  return { onSelect = given.onSelect, onChange = given.onChange, onClose = given.onClose }
end

local function formEntry(handlers)
  local given = handlersOf(handlers)
  return { onSubmit = given.onSubmit, onClose = given.onClose }
end

local function registerPanelInstance(panelId, entry)
  local evicted = addPanelInstance(panelId, entry)
  if evicted == nil then return end
  printLine(SdkWarningKind.UnknownTarget, string.format('%s:%s', PANEL_INSTANCES_DETAIL, panelId))
  runHandlerInThread(evicted.onClose, CloseReason.ClosedByOwner)
end

local function addConfirm(confirmId, pending)
  local replaced = storeTake(confirms, confirmId)
  if replaced ~= nil then settleInThread(replaced, false) end
  storeSet(confirms, confirmId, pending)
end

local function onDone(result, register)
  if isDone(result) then register() end
  return result
end

function OmkUi.version()
  local answered, answer = pcall(invokeKitExport, KitQuery.Version)
  local version = answered and readKitVersion(answer) or nil
  if version == nil and isDueAgain(KitQuery.Version) then printLine(SdkWarningKind.InvalidCallResult, KitQuery.Version) end
  return version
end

function OmkUi.openMenu(panel, handlers)
  return onDone(callKit(KitExport.OpenPanel, panel), function() registerPanelInstance(panel.id, menuEntry(handlers)) end)
end

function OmkUi.pushMenu(panel, parentId, handlers)
  return onDone(callKit(KitExport.PushPanel, panel, parentId), function() registerPanelInstance(panel.id, menuEntry(handlers)) end)
end

function OmkUi.openForm(panel, handlers)
  return onDone(callKit(KitExport.OpenPanel, panel), function() registerPanelInstance(panel.id, formEntry(handlers)) end)
end

function OmkUi.updatePanel(panel)
  return callKit(KitExport.UpdatePanel, panel)
end

function OmkUi.closePanel(panelId)
  return callKit(KitExport.ClosePanel, panelId)
end

function OmkUi.confirm(request)
  if not coroutine.isyieldable() then error(CONFIRM_OUTSIDE_THREAD, 0) end
  local result = callKit(KitExport.Confirm, request)
  if not isDone(result) then
    printLine(SdkWarningKind.CallRefused, describeErrors(result.errors))
    return false
  end
  local pending = promise.new()
  addConfirm(request.id, pending)
  return Citizen.Await(pending)
end

function OmkUi.notify(notification)
  return callKit(KitExport.Notify, notification)
end

function OmkUi.addRadialEntry(entry, onSelect)
  return onDone(callKit(KitExport.AddRadialEntry, entry), function()
    local accepted = copiedData(entry, RADIAL_COPY_FIRST_DEPTH)
    storeDelete(radials, accepted.id)
    storeSet(radials, accepted.id, { entry = accepted, onSelect = onSelect })
  end)
end

function OmkUi.removeRadialEntry(entryId)
  return onDone(callKit(KitExport.RemoveRadialEntry, entryId), function() storeDelete(radials, entryId) end)
end

function OmkUi.showPrompt(prompt, onComplete)
  return onDone(callKit(KitExport.ShowPrompt, prompt), function() storeSet(prompts, prompt.id, { onComplete = onComplete }) end)
end

function OmkUi.hidePrompt(promptId)
  return onDone(callKit(KitExport.HidePrompt, promptId), function() storeDelete(prompts, promptId) end)
end
