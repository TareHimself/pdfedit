const SEPARATOR = ' \u203a '
const DRIVE = /^[A-Za-z]:$/

function segments(path: string): string[] {
  return path.split(/[\\/]+/).filter((part) => part !== '' && !DRIVE.test(part))
}

function startsWith(path: string[], prefix: string[]): boolean {
  const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
  return prefix.length > 0 && prefix.length <= path.length && prefix.every((part, index) => same(part, path[index]!))
}

export function folderLabel(directory: string, home: string): string {
  const parts = segments(directory)
  const homeParts = segments(home)
  if (startsWith(parts, homeParts)) {
    const inside = parts.slice(homeParts.length)
    return inside.length === 0 ? 'your home folder' : inside.slice(-2).join(SEPARATOR)
  }
  return parts.length === 0 ? 'the top level of a drive' : parts.slice(-2).join(SEPARATOR)
}
