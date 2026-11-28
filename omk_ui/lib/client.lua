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
