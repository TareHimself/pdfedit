import type { Locator } from '@playwright/test'

export function contrastRatio(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    type Rgba = [number, number, number, number]
    const canvas = document.createElement('canvas').getContext('2d')!
    const parse = (css: string): Rgba => {
      canvas.fillStyle = '#000000'
      canvas.fillStyle = css
      const normalized = canvas.fillStyle
      if (normalized.startsWith('#')) {
        const value = parseInt(normalized.slice(1), 16)
        return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 1]
      }
      if (normalized.startsWith('color(')) {
        const [r, g, b, a] = normalized.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number)
        return [r! * 255, g! * 255, b! * 255, a ?? 1]
      }
      const [r, g, b, a] = normalized.match(/[\d.]+/g)!.map(Number)
      return [r!, g!, b!, a ?? 1]
    }
    const over = (top: Rgba, bottom: Rgba): Rgba => {
      const alpha = top[3] + bottom[3] * (1 - top[3])
      const mix = (i: 0 | 1 | 2): number => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / alpha
      return [mix(0), mix(1), mix(2), alpha]
    }
    const luminance = ([r, g, b]: Rgba): number => {
      const lin = (v: number): number => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    }
    let background: Rgba = [255, 255, 255, 1]
    const layers: Rgba[] = []
    for (let node: Element | null = element; node; node = node.parentElement) {
      layers.push(parse(getComputedStyle(node).backgroundColor))
    }
    for (const layer of layers.reverse()) background = over(layer, background)
    const foreground = over(parse(getComputedStyle(element).color), background)
    const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
    return (lighter! + 0.05) / (darker! + 0.05)
  })
}
