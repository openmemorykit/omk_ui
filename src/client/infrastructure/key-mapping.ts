import { registerHoldCommand, KeyMapper } from '@openmemorykit/core/client'
import { GlyphSet } from '../../protocol/page-vocabulary'
import { guardedCall, type FailureHandler } from '../../shared/guarded-call'

export const KeyCommand = { Radial: 'omk_ui_radial', Interact: 'omk_ui_interact', Glyphs: 'omk_glyphs' } as const
export const DEFAULT_RADIAL_KEY = 'F1'
export const DEFAULT_INTERACT_KEY = 'E'

const CHAT_SUGGESTION_EVENT = 'chat:addSuggestion'
const CHAT_RESOURCE = 'chat'
const RESOURCE_START_EVENT = 'onClientResourceStart'
const SUGGESTION_SOURCE = `keyMapping.${KeyCommand.Glyphs}.suggestion`

export interface HoldBinding {
  readonly description: string
  readonly defaultKey?: string
  readonly onPress: () => void
  readonly onRelease: () => void
}

export interface GlyphsCommand {
  readonly onCommand: (args: readonly string[]) => void
  readonly help?: string
  readonly argumentHelp?: string
}

export interface KeyMappingOptions {
  readonly radial: HoldBinding
  readonly interact: HoldBinding
  readonly glyphs: GlyphsCommand
  readonly onFailure: FailureHandler
}

function shielded(onFailure: FailureHandler, source: string, handler: () => void): () => void {
  return () => guardedCall(onFailure, source, handler, undefined)
}

function registerBinding(command: string, binding: HoldBinding, defaultKey: string, onFailure: FailureHandler): void {
  registerHoldCommand({
    name: command,
    description: binding.description,
    mapper: KeyMapper.Keyboard,
    defaultKey: binding.defaultKey ?? defaultKey,
    onPress: shielded(onFailure, `keyMapping.${command}.press`, binding.onPress),
    onRelease: shielded(onFailure, `keyMapping.${command}.release`, binding.onRelease),
  })
}

function suggestGlyphsCommand(glyphs: GlyphsCommand, help: string): void {
  const options = Object.values(GlyphSet).map((glyphSet) => glyphSet.toLowerCase()).join('|')
  TriggerEvent(CHAT_SUGGESTION_EVENT, `/${KeyCommand.Glyphs}`, help, [{ name: options, help: glyphs.argumentHelp ?? '' }])
}

function registerGlyphsCommand(glyphs: GlyphsCommand, onFailure: FailureHandler): void {
  RegisterCommand(KeyCommand.Glyphs, (_source: number, args: unknown) => {
    guardedCall(onFailure, `keyMapping.${KeyCommand.Glyphs}`, () => glyphs.onCommand(Array.isArray(args) ? args.map(String) : []), undefined)
  }, false)
  const { help } = glyphs
  if (help === undefined) return
  const suggest = (): void => guardedCall(onFailure, SUGGESTION_SOURCE, () => suggestGlyphsCommand(glyphs, help), undefined)
  suggest()
  on(RESOURCE_START_EVENT, (startedName: unknown) => {
    if (startedName === CHAT_RESOURCE) suggest()
  })
}

export function registerKeyMappings(options: KeyMappingOptions): void {
  const { onFailure } = options
  guardedCall(onFailure, `keyMapping.${KeyCommand.Radial}`, () => registerBinding(KeyCommand.Radial, options.radial, DEFAULT_RADIAL_KEY, onFailure), undefined)
  guardedCall(onFailure, `keyMapping.${KeyCommand.Interact}`, () => registerBinding(KeyCommand.Interact, options.interact, DEFAULT_INTERACT_KEY, onFailure), undefined)
  guardedCall(onFailure, 'keyMapping.glyphsCommand', () => registerGlyphsCommand(options.glyphs, onFailure), undefined)
}
