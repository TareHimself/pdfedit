import { css } from '@linaria/core'
import { Button, Group, Text, Title } from '@mantine/core'
import { Dropzone, MIME_TYPES, PDF_MIME_TYPE } from '@mantine/dropzone'
import { IconFileText } from '@tabler/icons-react'
import { useDrafts } from '@/features/drafts/useDrafts'
import { SettingsMenu } from '@/features/settings/SettingsMenu'
import { RecentDrafts } from './RecentDrafts'
import type { FileActions } from './useFileActions'

const content = css`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  text-align: center;

  & button {
    pointer-events: auto;
  }
`

const classes = {
  root: css`
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--app-bg);
    color: var(--app-text);
  `,
  header: css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 56px;
    padding: 6px 16px;
    background: var(--app-panel);
    border-bottom: 1px solid var(--app-line);
  `,
  main: css`
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 32px;
    padding: 32px 20px;
  `,
  dropzone: css`
    width: 100%;
    max-width: 560px;
    padding: 48px 32px;
    background: var(--app-panel);
    border: 2px dashed var(--app-dashed);
    cursor: default;

    &[data-accept] {
      border-color: var(--mantine-color-brand-6);
      background: var(--app-accent-soft);
    }
  `,
  recentMain: css`
    flex: 1;
    box-sizing: border-box;
    width: 100%;
    max-width: 1000px;
    margin: 0 auto;
    padding: 36px 20px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  `,
  strip: css`
    padding: 18px 20px;
    border: 2px dashed var(--app-dashed);
    background: transparent;
    cursor: default;

    &[data-accept] {
      border-color: var(--mantine-color-brand-6);
      background: var(--app-accent-soft);
    }
  `,
  stripInner: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  `,
  stripText: css`
    display: flex;
    flex-direction: column;
    gap: 4px;
  `,
  content,
  copy: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
  `,
  icon: css`
    width: 56px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 14px;
    background: var(--app-accent-soft);
    color: var(--app-accent-text);
  `
}

const ACCEPTED = [...PDF_MIME_TYPE, MIME_TYPES.png, MIME_TYPES.jpeg]

function Header() {
  return (
    <header className={classes.header}>
      <Text fw={600} size="sm">
        PDF Editor
      </Text>
      <SettingsMenu />
    </header>
  )
}

export function StartScreen({ actions }: { actions: FileActions }) {
  const { drafts, discard } = useDrafts()

  if (drafts === null) {
    return (
      <div className={classes.root}>
        <Header />
      </div>
    )
  }

  if (drafts.length > 0) {
    return (
      <div className={classes.root}>
        <Header />
        <main className={classes.recentMain}>
          <RecentDrafts drafts={drafts} onResume={(draft) => void actions.resumeDraft(draft)} onDiscard={discard} />
          <Dropzone
            className={classes.strip}
            accept={ACCEPTED}
            multiple
            activateOnClick={false}
            radius="lg"
            aria-label="Open something else"
            onDrop={(files) => void actions.openDroppedFiles(files)}
          >
            <div className={classes.stripInner}>
              <div className={classes.stripText}>
                <Text size="sm" fw={600}>
                  Start something else
                </Text>
                <Text size="sm" c="dimmed">
                  Drop PDFs or images here, or pick them from your computer.
                </Text>
              </div>
              <Group gap="sm">
              <Button h={44} variant="default" style={{ pointerEvents: 'auto' }} onClick={() => void actions.openFile()}>
                Open files
              </Button>
              <Button h={44} variant="default" style={{ pointerEvents: 'auto' }} onClick={actions.newBlankDocument}>
                New blank document
              </Button>
              </Group>
            </div>
          </Dropzone>
        </main>
      </div>
    )
  }

  return (
    <div className={classes.root}>
      <Header />
      <main className={classes.main}>
        <Dropzone
          className={classes.dropzone}
          accept={ACCEPTED}
          multiple
          activateOnClick={false}
          radius="lg"
          onDrop={(files) => void actions.openDroppedFiles(files)}
        >
          <div className={classes.content}>
            <div className={classes.icon}>
              <IconFileText size={26} stroke={1.8} />
            </div>
            <div className={classes.copy}>
              <Title order={1} size="h3" fw={600}>
                Open a PDF to start editing
              </Title>
              <Text c="dimmed">Drop PDFs or images here, or pick them from your computer.</Text>
            </div>
            <Group justify="center" gap="sm">
              <Button onClick={() => void actions.openFile()}>Open files</Button>
              <Button variant="default" onClick={actions.newBlankDocument}>
                New blank document
              </Button>
            </Group>
            <Text c="dimmed" size="xs">
              Files are opened and saved on this device. Nothing is uploaded.
            </Text>
          </div>
        </Dropzone>
      </main>
    </div>
  )
}
