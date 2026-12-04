import type { ValueOf } from '@openmemorykit/core/shared'
import { PadControl } from './pad-snapshot'

export const PadButton = {
  A: 'a',
  B: 'b',
  X: 'x',
  Y: 'y',
  DpadUp: 'dpadUp',
  DpadDown: 'dpadDown',
  DpadLeft: 'dpadLeft',
  DpadRight: 'dpadRight',
  Lb: 'lb',
  Rb: 'rb',
  Lt: 'lt',
  Rt: 'rt',
  L3: 'l3',
  R3: 'r3',
  View: 'view',
  Start: 'start',
  LeftStick: 'leftStick',
} as const
export type PadButton = ValueOf<typeof PadButton>

export interface WalkButtonRow {
  readonly readAs: readonly PadControl[]
  readonly blocks: readonly number[]
}

function row(readAs: readonly PadControl[], gameControlsByName: Readonly<Record<string, number>>): WalkButtonRow {
  return Object.freeze({ readAs: Object.freeze([...readAs]), blocks: Object.freeze(Object.values(gameControlsByName)) })
}

export const PAD_BUTTON_GAME_CONTROLS: Readonly<Record<PadButton, WalkButtonRow>> = Object.freeze({
  [PadButton.A]: row([PadControl.FrontendAccept], { skipCutscene: 18, sprint: 21, meleeAttackHeavy: 141, parachuteSmoke: 154, cellphoneSelect: 176, frontendRdown: 191, frontendAccept: 201, frontendEndscreenAccept: 215, scriptRdown: 223, creatorAccept: 255, rappelJump: 258, meleeAttack2: 264, replayStartStopRecording: 288, replayPause: 298, replayNewmarker: 301 }),
  [PadButton.B]: row([PadControl.FrontendCancel], { reload: 45, dropAmmo: 57, meleeAttackLight: 140, saveReplayClip: 170, cellphoneCancel: 177, frontendRright: 194, frontendCancel: 202, scriptRright: 225, meleeAttack1: 263 }),
  [PadButton.X]: row([PadControl.FrontendX], { jump: 22, meleeBlock: 143, cellphoneExtraOption: 179, frontendRleft: 193, frontendX: 203, frontendDelete: 214, frontendEndscreenExpand: 216, scriptRleft: 224, creatorDelete: 256, rappelLongJump: 259, replayStartStopRecordingSecondary: 289, replayMarkerDelete: 296, replaySnapmaticPhoto: 349 }),
  [PadButton.Y]: row([PadControl.FrontendY], { enter: 23, arrest: 49, weaponSpecial: 53, dropWeapon: 56, parachuteDeploy: 144, parachuteDetach: 145, cellphoneOption: 178, frontendRup: 192, frontendY: 204, scriptRup: 222, replayClipDelete: 297, mapPoi: 348 }),
  [PadButton.DpadUp]: row([PadControl.FrontendUp], { phone: 27, sniperZoomInSecondary: 42, cellphoneUp: 172, frontendUp: 188, scriptPadUp: 232, replayScreenshot: 303 }),
  [PadButton.DpadDown]: row([PadControl.FrontendDown], { characterWheel: 19, multiplayerInfo: 20, sniperZoomOutSecondary: 43, hudSpecial: 48, cellphoneDown: 173, frontendDown: 187, scriptPadDown: 233, replayTools: 309, replayShowhotkey: 311 }),
  [PadButton.DpadLeft]: row([PadControl.FrontendLeft], { weaponWheelPrev: 15, detonate: 47, contextSecondary: 52, throwGrenade: 58, cellphoneLeft: 174, frontendLeft: 189, scriptPadLeft: 234, prevWeapon: 261, replayBack: 308, replayCyclemarkerleft: 312 }),
  [PadButton.DpadRight]: row([PadControl.FrontendRight], { weaponWheelNext: 14, talk: 46, context: 51, weaponSpecialTwo: 54, cellphoneRight: 175, frontendRight: 190, scriptPadRight: 235, nextWeapon: 262, replayAdvance: 307, replayCyclemarkerright: 313, switchVisor: 344 }),
  [PadButton.Lb]: row([PadControl.FrontendLb], { selectWeapon: 37, pickup: 38, parachuteBrakeLeft: 152, cellphoneCameraDof: 185, frontendLb: 205, scriptLb: 226, replayRewind: 299, replayFovdecrease: 315 }),
  [PadButton.Rb]: row([PadControl.FrontendRb], { cover: 44, dive: 55, parachuteBrakeRight: 153, cellphoneCameraGrid: 183, frontendRb: 206, frontendLeaderboard: 211, frontendSocialClubSecondary: 213, scriptRb: 227, replayFfwd: 300, replayFovincrease: 314, quadLocoReverse: 358 }),
  [PadButton.Lt]: row([], { scriptedFlyZup: 10, aim: 25, cellphoneCameraFocusLock: 182, frontendLt: 207, scriptLt: 228, creatorLt: 252 }),
  [PadButton.Rt]: row([], { scriptedFlyZdown: 11, attack: 24, meleeAttackAlternate: 142, frontendRt: 208, scriptRt: 229, creatorRt: 253, attack2: 257, rappelSmashWindow: 260, replayPreviewAudio: 328 }),
  [PadButton.L3]: row([], { specialAbility: 28, duck: 36, cellphoneCameraExpression: 186, frontendLs: 209, scriptLs: 230, creatorLs: 250 }),
  [PadButton.R3]: row([], { cinematicSlowmo: 7, lookBehind: 26, specialAbilitySecondary: 29, accurateAim: 50, cellphoneCameraSelfie: 184, frontendRs: 210, scriptRs: 231, creatorRs: 251, replayHidehud: 304 }),
  [PadButton.View]: row([PadControl.NextCamera], { nextCamera: 0, frontendSocialClub: 212, frontendSelect: 217, scriptSelect: 236, interactionMenu: 244, replayRestart: 310 }),
  [PadButton.Start]: row([PadControl.FrontendPause], { frontendPause: 199, replaySave: 318 }),
  [PadButton.LeftStick]: row([PadControl.FrontendAxisX, PadControl.FrontendAxisY], {}),
})

export const WALK_TABLED_CONTROLS: readonly number[] = Object.freeze([...new Set(Object.values(PAD_BUTTON_GAME_CONTROLS).flatMap((buttonRow) => buttonRow.blocks))])

const LEFT_STICK_ON_FOOT: Readonly<Record<string, number>> = Object.freeze({ moveLeftRight: 30, moveUpDown: 31, moveUpOnly: 32, moveDownOnly: 33, moveLeftOnly: 34, moveRightOnly: 35, moveLeft: 266, moveRight: 267, moveUp: 268, moveDown: 269 })
const RIGHT_STICK_ON_FOOT: Readonly<Record<string, number>> = Object.freeze({ lookLeftRight: 1, lookUpDown: 2, lookUpOnly: 3, lookDownOnly: 4, lookLeftOnly: 5, lookRightOnly: 6, lookLeft: 270, lookRight: 271, lookUp: 272, lookDown: 273 })

export const WALK_OPEN_CONTROLS: readonly number[] = Object.freeze([...Object.values(LEFT_STICK_ON_FOOT), ...Object.values(RIGHT_STICK_ON_FOOT)])
