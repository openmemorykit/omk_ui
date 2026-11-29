import * as v from 'valibot'

const NAME_MAX_GRAPHEMES = 8

export const ShortName = v.pipe(v.string(), v.maxGraphemes(NAME_MAX_GRAPHEMES))
