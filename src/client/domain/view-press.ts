import { Modality } from '../../protocol/intents'

export const ViewPressVerdict = { PadPress: 'padPress', ToConfirmNextFrame: 'toConfirmNextFrame', NoPress: 'noPress' } as const
export type ViewPressVerdict = (typeof ViewPressVerdict)[keyof typeof ViewPressVerdict]

export interface ViewPressReading {
  readonly modality: Modality
  readonly justPressed: boolean
  readonly held: boolean
  readonly keyboardReadingLastFrame: boolean
}

export function verdictOfViewPress(reading: ViewPressReading): ViewPressVerdict {
  if (reading.modality === Modality.Gamepad) {
    return reading.justPressed || (reading.keyboardReadingLastFrame && reading.held) ? ViewPressVerdict.PadPress : ViewPressVerdict.NoPress
  }
  return reading.justPressed ? ViewPressVerdict.ToConfirmNextFrame : ViewPressVerdict.NoPress
}

export function canConcludeNoPress(reading: Pick<ViewPressReading, 'justPressed' | 'keyboardReadingLastFrame'>): boolean {
  return !reading.justPressed && !reading.keyboardReadingLastFrame
}
