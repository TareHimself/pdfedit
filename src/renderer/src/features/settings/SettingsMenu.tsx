import { css } from '@linaria/core'
import { ActionIcon, Popover, Text, Title } from '@mantine/core'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { useId, useState } from 'react'
import { SETTINGS_SECTIONS } from './sections'

const classes = {
  dialog: css`
    display: flex;
    flex-direction: column;
    gap: 14px;
  `,
  section: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
  `
}

export function SettingsMenu() {
  const [opened, setOpened] = useState(false)
  const titleId = useId()
  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" width={320} radius="lg" shadow="md">
      <Popover.Target>
          <ActionIcon
            variant={opened ? 'light' : 'subtle'}
            color={opened ? 'brand' : 'gray'}
            size="lg"
            aria-label="Settings"
            aria-expanded={opened}
            onClick={() => setOpened((current) => !current)}
          >
            <IconAdjustmentsHorizontal size={18} stroke={1.8} />
          </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown p="md" aria-labelledby={titleId}>
        <div className={classes.dialog}>
          <Title id={titleId} order={2} size="sm" fw={600}>
            Settings
          </Title>
          {SETTINGS_SECTIONS.map((section) => (
            <div key={section.id} className={classes.section}>
              <Text size="xs" fw={500} c="dimmed">
                {section.title}
              </Text>
              {section.render()}
            </div>
          ))}
        </div>
      </Popover.Dropdown>
    </Popover>
  )
}
