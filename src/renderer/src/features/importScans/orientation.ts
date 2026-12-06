export type QuarterTurns = 0 | 1 | 2 | 3

export interface Orientation {
  mirrored: boolean
  turns: QuarterTurns
}

export type DrawMatrix = [a: number, b: number, c: number, d: number]

export const ORIGINAL: Orientation = { mirrored: false, turns: 0 }

const COS = [1, 0, -1, 0]
const SIN = [0, 1, 0, -1]

function turnsOf(value: number): QuarterTurns {
  return (((value % 4) + 4) % 4) as QuarterTurns
}

export function rotate(orientation: Orientation, direction: 1 | -1): Orientation {
  return { ...orientation, turns: turnsOf(orientation.turns + direction) }
}

export function flipHorizontally(orientation: Orientation): Orientation {
  return { mirrored: !orientation.mirrored, turns: turnsOf(-orientation.turns) }
}

export function flipVertically(orientation: Orientation): Orientation {
  return { mirrored: !orientation.mirrored, turns: turnsOf(2 - orientation.turns) }
}

export function isChanged(orientation: Orientation): boolean {
  return orientation.mirrored || orientation.turns !== 0
}

export function orientationLabel(orientation: Orientation): string | null {
  const { mirrored, turns } = orientation
  if (!mirrored) return [null, 'Rotated right', 'Upside down', 'Rotated left'][turns] ?? null
  return ['Flipped', 'Flipped, rotated right', 'Flipped', 'Flipped, rotated left'][turns] ?? null
}

export function orientedSize(width: number, height: number, orientation: Orientation): { width: number; height: number } {
  return orientation.turns % 2 === 0 ? { width, height } : { width: height, height: width }
}

export function drawMatrix(orientation: Orientation): DrawMatrix {
  const cos = COS[orientation.turns]!
  const sin = SIN[orientation.turns]!
  const sign = orientation.mirrored ? -1 : 1
  return [cos * sign + 0, sin * sign + 0, -sin + 0, cos + 0]
}
