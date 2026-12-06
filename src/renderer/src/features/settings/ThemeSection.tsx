import { css } from '@linaria/core'
import { Button, useMantineColorScheme, type MantineColorScheme } from '@mantine/core'

const classes = {
  choices: css`
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  `
}

const CHOICES: { value: MantineColorScheme; label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'auto', label: 'System' }
]

export function ThemeSection() {
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  return (
    <div className={classes.choices}>
      {CHOICES.map(({ value, label }) => (
        <Button
          key={value}
          size="md"
          px="xs"
          fz="sm"
          variant={colorScheme === value ? 'light' : 'default'}
          aria-pressed={colorScheme === value}
          onClick={() => setColorScheme(value)}
        >
          {label}
        </Button>
      ))}
    </div>
  )
}
