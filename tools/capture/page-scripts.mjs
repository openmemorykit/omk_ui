export const ESSENTIAL_MOTION_SELECTOR = '[data-motion="essential"], .omk-spinner'

const PAGE_CONSTANTS = {
  skippedTags: ['SCRIPT', 'STYLE', 'NOSCRIPT'],
  essential: ESSENTIAL_MOTION_SELECTOR,
  previewChrome: '[data-surface^="preview-"]:not([data-surface="preview-scene"])',
  msPerSecond: 1000,
  alphaOpaque: 1,
}

function alphaOf(color) {
  const match = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(color)
  return match === null ? PAGE_CONSTANTS.alphaOpaque : Number(match[1])
}

function opacityProduct(element) {
  let product = 1
  for (let node = element; node !== null; node = node.parentElement) product *= Number(getComputedStyle(node).opacity)
  return product
}

function backgroundsOf(element) {
  const layers = []
  for (let node = element; node !== null; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor
    const alpha = alphaOf(color)
    if (alpha > 0) layers.push(color)
    if (alpha === PAGE_CONSTANTS.alphaOpaque) break
  }
  return layers
}

function screenScaleOf(element) {
  if (element.closest('svg') === null || typeof element.getScreenCTM !== 'function') return 1
  return element.getScreenCTM()?.a ?? 1
}

function isPreviewChrome(element) {
  return element.closest(PAGE_CONSTANTS.previewChrome) !== null
}

function isVisible(element) {
  const rect = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  return rect.width > 0 && rect.height > 0 && style.visibility === 'visible' && style.display !== 'none'
}

function colorOfToken(token) {
  const probe = document.createElement('span')
  probe.style.color = `var(${token})`
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}

function colorRoles() {
  return new Map([[colorOfToken('--ink'), 'primary'], [colorOfToken('--ink-2'), 'secondary'], [colorOfToken('--ink-3'), 'secondary'], [colorOfToken('--accent-text'), 'accent']])
}

function isSurveyedText(element, content) {
  return element !== null && content !== '' && !PAGE_CONSTANTS.skippedTags.includes(element.tagName) && !isPreviewChrome(element) && isVisible(element) && opacityProduct(element) !== 0
}

function surveyTexts() {
  const roles = colorRoles()
  const texts = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const element = node.parentElement
    const content = node.textContent.trim()
    if (!isSurveyedText(element, content)) continue
    const style = getComputedStyle(element)
    texts.push({ text: content.slice(0, 40), fontSize: parseFloat(style.fontSize) * screenScaleOf(element), role: roles.get(style.color) ?? 'other', color: style.color, backgrounds: backgroundsOf(element) })
  }
  return texts
}

function surveySurfaces() {
  return [...document.querySelectorAll('[data-surface]')].filter((element) => !isPreviewChrome(element) && element.dataset.surface !== 'preview-scene' && isVisible(element)).map((element) => {
    const style = getComputedStyle(element)
    return { surface: element.dataset.surface, backgroundColor: style.backgroundColor, opacityProduct: opacityProduct(element), backdropFilter: style.backdropFilter || 'none', filter: style.filter, backgroundImage: style.backgroundImage }
  })
}

function surveyRadial(radialSelector) {
  const element = document.querySelector(radialSelector)
  if (element === null) return null
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
}

function surveyLegend() {
  const element = document.querySelector('.omk-app__radial-legend')
  if (element === null) return null
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
}

function surveyColumn() {
  const element = document.querySelector('[data-surface="column"]')
  if (element === null) return null
  return {
    dimmed: element.hasAttribute('data-dimmed'),
    opacityProduct: opacityProduct(element),
    veilColor: getComputedStyle(element, '::after').backgroundColor,
    veilDisplay: getComputedStyle(element, '::after').display,
  }
}

function durationsInMs(list) {
  return list.split(',').map((item) => (item.trim().endsWith('ms') ? parseFloat(item) : parseFloat(item) * PAGE_CONSTANTS.msPerSecond))
}

function selectorOf(element) {
  const classes = element.className && typeof element.className === 'string' ? `.${element.className.trim().split(/\s+/).join('.')}` : ''
  return `${element.tagName.toLowerCase()}${classes}`
}

function surveyAnimations() {
  const animations = []
  let essentialAnimated = 0
  for (const element of document.querySelectorAll('*')) {
    const style = getComputedStyle(element)
    const animated = style.animationName !== 'none'
    const durationsMs = [...(animated ? durationsInMs(style.animationDuration) : []), ...durationsInMs(style.transitionDuration)].filter((duration) => duration > 0)
    const exempt = element.closest(PAGE_CONSTANTS.essential) !== null
    if (animated && exempt && element.matches(PAGE_CONSTANTS.essential)) essentialAnimated += 1
    if (durationsMs.length > 0) animations.push({ selector: selectorOf(element), durationsMs, exempt })
  }
  return { animations, essentialAnimated }
}

export function surveyPage(radialSelector) {
  const { animations, essentialAnimated } = surveyAnimations()
  return {
    viewport: { width: window.innerWidth, height: window.innerHeight },
    scrollWidth: document.documentElement.scrollWidth,
    texts: surveyTexts(),
    surfaces: surveySurfaces(),
    radial: surveyRadial(radialSelector),
    legend: surveyLegend(),
    column: surveyColumn(),
    animations,
    essentialAnimated,
  }
}

const PAGE_READERS = [alphaOf, opacityProduct, backgroundsOf, screenScaleOf, isPreviewChrome, isVisible, colorOfToken, colorRoles, isSurveyedText, surveyTexts, surveySurfaces, surveyRadial, surveyLegend, surveyColumn, durationsInMs, selectorOf, surveyAnimations, surveyPage]

// Playwright serializes one function at a time, so the browser gets every reader and the constants in one script.
export function surveyPageScript(radialSelector) {
  const declarations = [`const PAGE_CONSTANTS = ${JSON.stringify(PAGE_CONSTANTS)}`, ...PAGE_READERS.map(String)]
  return `(() => {\n${declarations.join('\n')}\nreturn surveyPage(${JSON.stringify(radialSelector)})\n})()`
}

export async function settleAnimations(essentialSelector) {
  const finite = document.getAnimations().filter((animation) => {
    const target = animation.effect?.target
    return animation.effect?.getComputedTiming().iterations !== Infinity && !(target instanceof Element && target.closest(essentialSelector) !== null)
  })
  await Promise.all(finite.map((animation) => animation.finished.catch(() => undefined)))
}

export const PROMPT_RING_FRACTION = 0.62

export function freezePromptRing(fraction, root = document) {
  const RING = '.omk-prompt__ring'
  const animations = root.getAnimations().filter((animation) => (animation.effect?.target?.closest?.(RING) ?? null) !== null)
  const totalMs = Math.max(0, ...animations.map((animation) => animation.effect.getComputedTiming().endTime))
  for (const animation of animations) {
    animation.pause()
    animation.currentTime = fraction * totalMs
  }
  return animations.length
}
