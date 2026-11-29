const STYLE_OPEN = '<style'
const STYLE_CLOSE = '</style>'
const NOT_FOUND = -1

export function styleBlockOf(componentSource: string): string {
  const open = componentSource.indexOf(STYLE_OPEN)
  const close = componentSource.indexOf(STYLE_CLOSE)
  if (open === NOT_FOUND || close === NOT_FOUND) throw new Error('component has no style block')
  return componentSource.slice(componentSource.indexOf('>', open) + 1, close)
}

export function installStyle(css: string): () => void {
  const sheet = document.createElement('style')
  sheet.textContent = css
  document.head.append(sheet)
  return () => sheet.remove()
}

export function installComponentStyle(componentSource: string): () => void {
  return installStyle(styleBlockOf(componentSource))
}

interface KeyframeEnds { readonly from: string; readonly to: string }

export function keyframeEnds(name: string): KeyframeEnds {
  const rule = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).find((candidate): candidate is CSSKeyframesRule => candidate instanceof CSSKeyframesRule && candidate.name === name)
  if (rule === undefined) throw new Error(`no @keyframes ${name}`)
  const [first, last] = [rule.cssRules[0], rule.cssRules[rule.cssRules.length - 1]]
  return { from: (first as CSSKeyframeRule).style.transform, to: (last as CSSKeyframeRule).style.transform }
}
