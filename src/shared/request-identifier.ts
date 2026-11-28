import * as v from 'valibot'

const IDENTIFIER_MIN = 0

export const RequestIdentifierSchema = v.pipe(v.number(), v.safeInteger(), v.minValue(IDENTIFIER_MIN))
