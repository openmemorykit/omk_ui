const VUE_WARNING_PREFIX = '[Vue warn]'
const warnOfConsole = console.warn.bind(console)

console.warn = (...parts: unknown[]): void => {
  if (typeof parts[0] === 'string' && parts[0].startsWith(VUE_WARNING_PREFIX)) throw new Error(`Vue warned: ${parts[0]}`)
  warnOfConsole(...parts)
}
