import * as v from 'valibot'

const STACK_MAX_BYTES = 8

export const ShortStack = v.pipe(v.string(), v.maxBytes(STACK_MAX_BYTES))
