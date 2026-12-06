import { createTheme, type MantineColorsTuple } from '@mantine/core'

const brand: MantineColorsTuple = [
  '#e8eefc',
  '#d0dcf8',
  '#a5baf0',
  '#7896e8',
  '#5276e0',
  '#3a62da',
  '#2457d6',
  '#1c46b0',
  '#15368a',
  '#0e2664'
]

const dark: MantineColorsTuple = [
  '#e8eaef',
  '#cdd2db',
  '#9aa3b2',
  '#8791a1',
  '#2f3541',
  '#262b34',
  '#1c1f26',
  '#15171c',
  '#0e1014',
  '#0a0c0f'
]

export const theme = createTheme({
  fontFamily: '"Inter Variable", Inter, system-ui, sans-serif',
  primaryColor: 'brand',
  primaryShade: 6,
  defaultRadius: 'md',
  colors: { brand, dark }
})
