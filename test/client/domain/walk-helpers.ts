import { Modality } from '../../../src/protocol/intents'
import { UiMode } from '../../../src/protocol/page-vocabulary'
import { PushToTalkPolicy, WalkPolicy, type FocusContext } from '../../../src/client/domain/focus-policy'

export const WALKING: FocusContext = Object.freeze({
  mode: UiMode.Panels,
  modality: Modality.Gamepad,
  paused: false,
  awaitingEscapeRelease: false,
  releaseGuardControls: Object.freeze([]),
  textEntryActive: false,
  pushToTalk: PushToTalkPolicy.Blocked,
  walk: WalkPolicy.On,
  onFoot: true,
})
