const VUE_WARNING_PREFIX = '[Vue warn]'

export function throwOnVueWarning(parts: readonly unknown[]): void {
  if (typeof parts[0] === 'string' && parts[0].startsWith(VUE_WARNING_PREFIX)) throw new Error(`Vue warned: ${parts[0]}`)
}
