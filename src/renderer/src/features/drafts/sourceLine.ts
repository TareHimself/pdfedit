import type { DraftSource } from '@shared/drafts'

export function formatSourceLine(source: DraftSource): string {
  switch (source.kind) {
    case 'file':
      return `From ${source.folder}`
    case 'created': {
      const { kind, count } = source.creation
      const noun = kind === 'images' ? 'scanned image' : 'file'
      return `New document from ${count} ${noun}${count === 1 ? '' : 's'}`
    }
    case 'blank':
      return 'New blank document'
  }
}
