import { CALL_DONE, CallStatus, ContractErrorCode, KitExport } from '@openmemorykit/ui/contract'
import * as v from 'valibot'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { withArguments } from '../../../src/client/application/export-arguments'
import { FixtureOwner } from '../../fixtures/owned'
import { createReadyHarness } from './use-case-harness'

const TEXT_PARAMETER = { name: 'text', schema: v.string(ContractErrorCode.WrongType) }
const COUNT_PARAMETER = { name: 'count', schema: v.number(ContractErrorCode.WrongType) }
const SECOND_VALUE = 2
const CALL = { name: KitExport.Notify, owner: FixtureOwner.Garage }

describe('withArguments', () => {
  it('hands the handler one value per parameter, typed by the schema of that parameter', () => {
    const harness = createReadyHarness()
    const seen: unknown[] = []
    const handler = withArguments([TEXT_PARAMETER, COUNT_PARAMETER], (_context, _call, values) => {
      expectTypeOf(values).toEqualTypeOf<readonly [string, number]>()
      seen.push(...values)
      return CALL_DONE
    })
    expect(handler(harness.context, CALL, ['a', SECOND_VALUE])).toStrictEqual(CALL_DONE)
    expect(seen).toStrictEqual(['a', SECOND_VALUE])
  })

  it('refuses a missing argument with the name of its parameter as the path', () => {
    const harness = createReadyHarness()
    const handler = withArguments([TEXT_PARAMETER, COUNT_PARAMETER], () => CALL_DONE)
    const result = handler(harness.context, CALL, ['a'])
    expect(result.status === CallStatus.Refused && result.errors).toStrictEqual([{ path: 'count', code: ContractErrorCode.Missing }])
  })
})
