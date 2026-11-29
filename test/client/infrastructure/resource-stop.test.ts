import { installNatives, type NativeRecorder } from '@openmemorykit/core/testing'
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { registerResourceStop, RESOURCE_STOP_EVENT, ResourceStopOperation, type ResourceStopHandlers } from '../../../src/client/infrastructure/resource-stop'

const KIT = 'omk_ui'
const OTHER = 'garage'
const NUMERIC_NAME = 7
const ENGINE_CALLERS: readonly unknown[] = [null, undefined, '']
const ENGINE_CALLER = ''
const FORGING_CALLERS = [OTHER, KIT, 'cheater']
const UNEXPECTED_CALLERS: readonly [string, unknown][] = [['zero', 0], ['true', true], ['a table', {}], ['a list', []]]
const UNKNOWN_CALLER = '-'

type StopListener = (name: unknown) => void

let natives: NativeRecorder | null = null
let listeners: StopListener[] = []

function install(overrides: Readonly<Record<string, (...args: never[]) => unknown>> = {}): void {
  listeners = []
  natives = installNatives({
    GetCurrentResourceName: () => KIT,
    GetInvokingResource: () => ENGINE_CALLER,
    on: (_name: string, listener: StopListener) => listeners.push(listener),
    ...overrides,
  })
}

function handlersSpy(): Readonly<Record<keyof ResourceStopHandlers, Mock>> {
  return { onOtherResourceStopped: vi.fn(), onSelfStopping: vi.fn(), onForgedStop: vi.fn() }
}

function stop(name: unknown): void {
  listeners.forEach((listener) => listener(name))
}

afterEach(() => {
  natives?.restore()
  natives = null
})

describe('registerResourceStop', () => {
  it('listens to onResourceStop once, as a local event', () => {
    install()
    registerResourceStop(handlersSpy(), vi.fn())
    expect(natives?.callsOf('on').map(([name]) => name)).toEqual([RESOURCE_STOP_EVENT])
    expect(RESOURCE_STOP_EVENT).toBe('onResourceStop')
  })

  it('tells the kit it is stopping when the stopped resource is the current one', () => {
    install()
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(KIT)
    expect(handlers.onSelfStopping).toHaveBeenCalledTimes(1)
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
  })

  it('hands the name of another stopped resource to the kit', () => {
    install()
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(OTHER)
    expect(handlers.onOtherResourceStopped).toHaveBeenCalledWith(OTHER)
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
  })

  it('reads the current resource name at each event, not at registration', () => {
    let current = KIT
    install({ GetCurrentResourceName: () => current })
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    current = OTHER
    stop(OTHER)
    expect(handlers.onSelfStopping).toHaveBeenCalledTimes(1)
  })

  it('ignores an event whose resource name is not a text', () => {
    install()
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    ;[undefined, null, NUMERIC_NAME, {}].forEach(stop)
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
  })

  it('keeps a failing handler out of the event and reports it', () => {
    install()
    const failure = new Error('handler broke')
    const onFailure = vi.fn()
    registerResourceStop({ onOtherResourceStopped: () => { throw failure }, onSelfStopping: () => { throw failure }, onForgedStop: vi.fn() }, onFailure)
    expect(() => {
      stop(OTHER)
      stop(KIT)
    }).not.toThrow()
    expect(onFailure.mock.calls).toEqual([[ResourceStopOperation.Event, failure], [ResourceStopOperation.Event, failure]])
  })

  it('keeps a failing GetCurrentResourceName out of the event and reports it', () => {
    const failure = new Error('native broke')
    install({ GetCurrentResourceName: () => { throw failure } })
    const onFailure = vi.fn()
    registerResourceStop(handlersSpy(), onFailure)
    expect(() => stop(OTHER)).not.toThrow()
    expect(onFailure).toHaveBeenCalledWith(ResourceStopOperation.Event, failure)
  })

  it.each(ENGINE_CALLERS)('trusts a stop triggered by the engine, with invoking resource %j, for the kit and for another resource', (caller) => {
    install({ GetInvokingResource: () => caller })
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(KIT)
    stop(OTHER)
    expect(handlers.onSelfStopping).toHaveBeenCalledTimes(1)
    expect(handlers.onOtherResourceStopped).toHaveBeenCalledWith(OTHER)
    expect(handlers.onForgedStop).not.toHaveBeenCalled()
  })

  it.each(UNEXPECTED_CALLERS)('refuses a stop whose invoking resource is %s, and names the unknown caller as the forger', (_label, caller) => {
    install({ GetInvokingResource: () => caller })
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(KIT)
    stop(OTHER)
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
    expect(handlers.onForgedStop.mock.calls).toEqual([[UNKNOWN_CALLER], [UNKNOWN_CALLER]])
  })

  it('reads the invoking resource at each event, not at registration', () => {
    install()
    registerResourceStop(handlersSpy(), vi.fn())
    expect(natives?.callsOf('GetInvokingResource')).toEqual([])
    stop(OTHER)
    stop(KIT)
    expect(natives?.callsOf('GetInvokingResource')).toEqual([[], []])
  })

  it.each(FORGING_CALLERS)('ignores a stop of the kit itself triggered from %s, and names that caller as the forger', (caller) => {
    install({ GetInvokingResource: () => caller })
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(KIT)
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
    expect(handlers.onForgedStop.mock.calls).toEqual([[caller]])
  })

  it.each(FORGING_CALLERS)('ignores a stop of another resource triggered from %s, and names that caller as the forger', (caller) => {
    install({ GetInvokingResource: () => caller })
    const handlers = handlersSpy()
    registerResourceStop(handlers, vi.fn())
    stop(OTHER)
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
    expect(handlers.onForgedStop.mock.calls).toEqual([[caller]])
  })

  it('keeps a failing GetInvokingResource out of the event, reports it and trusts nothing', () => {
    const failure = new Error('invoking native broke')
    install({ GetInvokingResource: () => { throw failure } })
    const handlers = handlersSpy()
    const onFailure = vi.fn()
    registerResourceStop(handlers, onFailure)
    expect(() => {
      stop(KIT)
      stop(OTHER)
    }).not.toThrow()
    expect(onFailure.mock.calls).toEqual([[ResourceStopOperation.Event, failure], [ResourceStopOperation.Event, failure]])
    expect(handlers.onSelfStopping).not.toHaveBeenCalled()
    expect(handlers.onOtherResourceStopped).not.toHaveBeenCalled()
    expect(handlers.onForgedStop).not.toHaveBeenCalled()
  })

  it('keeps a failing registration out of startup and reports it', () => {
    const failure = new Error('on broke')
    install({ on: () => { throw failure } })
    const onFailure = vi.fn()
    expect(() => registerResourceStop(handlersSpy(), onFailure)).not.toThrow()
    expect(onFailure).toHaveBeenCalledWith(ResourceStopOperation.Register, failure)
  })
})
