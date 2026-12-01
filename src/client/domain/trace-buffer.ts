import { isPlainObject } from '@openmemorykit/core/shared'
import { ReportKind } from '../../shared/report/report-kind'
import { JSON_MAX_DEPTH } from '../../shared/report/json-value'
import type { ReportEnvelope } from '../../shared/report/report-envelope'
import { REPORT_MAX_BYTES } from '../../shared/report/report-limits'
import { utf8ByteLength } from '../../shared/utf8-byte-length'

export const TRACE_CAPACITY = 100
export const TRACE_MAX_BYTES = 65_536
export const TRACE_LINE_MAX_BYTES = REPORT_MAX_BYTES
export const TRACE_LINE_MAX_NODES = 512
export const TRACE_LINE_MAX_DEPTH = JSON_MAX_DEPTH

export type TraceLine = ReportEnvelope

export interface TraceBuffer {
  readonly lines: readonly TraceLine[]
  readonly sizes: readonly number[]
  readonly totalBytes: number
}

export const EMPTY_TRACE: TraceBuffer = Object.freeze({ lines: Object.freeze([]), sizes: Object.freeze([]), totalBytes: 0 })

const REPORT_KINDS: ReadonlySet<unknown> = new Set(Object.values(ReportKind))

interface TraceDrain {
  readonly lines: readonly TraceLine[]
  readonly buffer: TraceBuffer
}

class Budget {
  private nodes = 0

  constructor(private characters: number) {}

  spend(characters: number): boolean {
    this.nodes += 1
    this.characters += characters
    return this.nodes <= TRACE_LINE_MAX_NODES && this.characters <= TRACE_LINE_MAX_BYTES
  }
}

function ownDataValues(value: object, keys: readonly string[], children: unknown[]): boolean {
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (descriptor === undefined || !('value' in descriptor)) return false
    children.push(descriptor.value)
  }
  return true
}

function childrenOf(value: object): readonly unknown[] | null {
  const isList = Array.isArray(value)
  if (isList ? value.length > TRACE_LINE_MAX_NODES : !isPlainObject(value)) return null
  const keys = isList ? Array.from({ length: value.length }, (_hole, index) => String(index)) : Object.keys(value)
  const children: unknown[] = []
  if (keys.length > TRACE_LINE_MAX_NODES || !ownDataValues(value, keys, children)) return null
  return isList ? children : keys.flatMap((key, index) => [key, children[index]])
}

function acceptable(value: unknown, depth: number, budget: Budget): boolean {
  if (typeof value === 'string') return budget.spend(value.length)
  if (value === null || typeof value === 'boolean') return budget.spend(0)
  if (typeof value === 'number') return Number.isFinite(value) && budget.spend(0)
  if (typeof value !== 'object' || depth >= TRACE_LINE_MAX_DEPTH || !budget.spend(0)) return false
  const children = childrenOf(value)
  return children !== null && children.every((child) => acceptable(child, depth + 1, budget))
}

function deepFrozen<Value>(value: Value): Value {
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(deepFrozen)
  return Object.freeze(value)
}

interface Snapshot {
  readonly line: TraceLine
  readonly bytes: number
}

function hasKnownEnvelope(line: TraceLine): boolean {
  return Number.isInteger(line.at) && line.at >= 0 && REPORT_KINDS.has(line.kind)
}

function snapshotOf(line: TraceLine): Snapshot | null {
  try {
    if (!hasKnownEnvelope(line) || !acceptable(line.data, 0, new Budget(line.kind.length))) return null
    const text = JSON.stringify({ at: line.at, kind: line.kind, data: line.data })
    const bytes = utf8ByteLength(text)
    return bytes > TRACE_LINE_MAX_BYTES ? null : { line: deepFrozen(JSON.parse(text) as TraceLine), bytes }
  } catch {
    return null
  }
}

function repeatsLast(buffer: TraceBuffer, line: TraceLine): boolean {
  for (let index = buffer.lines.length - 1; index >= 0; index -= 1) {
    const previous = buffer.lines[index]
    if (previous?.kind === line.kind) return JSON.stringify(previous.data) === JSON.stringify(line.data)
  }
  return false
}

interface Eviction {
  readonly dropped: number
  readonly totalBytes: number
}

function evictionFor(buffer: TraceBuffer, incomingBytes: number): Eviction {
  let dropped = 0
  let totalBytes = buffer.totalBytes + incomingBytes
  for (const size of buffer.sizes) {
    if (buffer.lines.length - dropped < TRACE_CAPACITY && totalBytes <= TRACE_MAX_BYTES) break
    totalBytes -= size
    dropped += 1
  }
  return { dropped, totalBytes }
}

export function appendTrace(buffer: TraceBuffer, line: TraceLine): TraceBuffer {
  const snapshot = snapshotOf(line)
  if (snapshot === null || repeatsLast(buffer, snapshot.line)) return buffer
  const { dropped, totalBytes } = evictionFor(buffer, snapshot.bytes)
  return { lines: [...buffer.lines.slice(dropped), snapshot.line], sizes: [...buffer.sizes.slice(dropped), snapshot.bytes], totalBytes }
}

export function drainTrace(buffer: TraceBuffer): TraceDrain {
  return { lines: buffer.lines, buffer: EMPTY_TRACE }
}
