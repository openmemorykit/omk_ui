import { throwOnVueWarning } from './vue-warning'

const warnOfConsole = console.warn.bind(console)

console.warn = (...parts: unknown[]): void => {
  throwOnVueWarning(parts)
  warnOfConsole(...parts)
}
