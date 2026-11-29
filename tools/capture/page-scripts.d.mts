import type { Survey } from './checks.mjs'

export const PROMPT_RING_FRACTION: number
export function surveyPage(radialSelector: string): Survey
export const ESSENTIAL_MOTION_SELECTOR: string
export function settleAnimations(essentialSelector: string): Promise<void>
export function freezePromptRing(fraction: number, root?: Document): number
export function surveyPageScript(radialSelector: string): string
