import { css } from '@linaria/core'
import { ActionIcon, AppShell, Text } from '@mantine/core'
import { IconTrash } from '@tabler/icons-react'
import { PropertiesPanel } from '@/features/properties/PropertiesPanel'
import { ThumbnailsPanel } from '@/features/thumbnails/ThumbnailsPanel'
import { PageList } from '@/features/viewer/PageList'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { FileRow } from './FileRow'
import { ToolRow } from './ToolRow'
import type { FileActions } from './useFileActions'

const classes = {
  sidebar: css`
    padding: 12px 16px;
    overflow-y: auto;
  `,
  sidebarHeader: css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 28px;
  `,
  main: css`
    min-height: 100vh;
    background: var(--app-canvas);
    overflow-x: auto;
  `,
  canvas: css`
    padding: 24px;
    width: max-content;
    min-width: 100%;
    box-sizing: border-box;
  `,
  properties: css`
    padding: 16px;
    overflow-y: auto;
  `
}

export function EditorShell({ actions }: { actions: FileActions }) {
  const pageCount = useEditorStore((state) => state.pages.length)
  const selectedCount = useEditorStore((state) => state.selectedPageIds.length)

  return (
    <AppShell
      header={{ height: 105 }}
      navbar={{ width: 176, breakpoint: 0 }}
      aside={{ width: 280, breakpoint: 0 }}
      padding={0}
    >
      <AppShell.Header>
        <FileRow actions={actions} />
        <ToolRow />
      </AppShell.Header>
      <AppShell.Navbar aria-label="Pages" className={classes.sidebar}>
        <div className={classes.sidebarHeader}>
          {selectedCount > 1 ? (
            <Text fw={600} size="xs" style={{ whiteSpace: 'nowrap' }}>
              {`${selectedCount} of ${pageCount} selected`}
            </Text>
          ) : (
            <>
              <Text fw={600} size="xs">
                Pages
              </Text>
              <Text c="dimmed" size="xs">
                {pageCount}
              </Text>
            </>
          )}
          {selectedCount > 0 && (
            <ActionIcon
              size="sm"
              radius="md"
              variant="subtle"
              color="red"
              aria-label={selectedCount > 1 ? 'Delete selected pages' : 'Delete selected page'}
              disabled={selectedCount >= pageCount}
              onClick={() => editorStore.getState().deletePages(editorStore.getState().selectedPageIds)}
            >
              <IconTrash size={14} />
            </ActionIcon>
          )}
        </div>
        <ThumbnailsPanel onInsertFiles={actions.insertFiles} />
      </AppShell.Navbar>
      <AppShell.Main className={classes.main}>
        <div className={classes.canvas}>
          <PageList />
        </div>
      </AppShell.Main>
      <AppShell.Aside aria-label="Properties" className={classes.properties}>
        <PropertiesPanel />
      </AppShell.Aside>
    </AppShell>
  )
}
