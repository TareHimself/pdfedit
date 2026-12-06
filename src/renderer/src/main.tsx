import '@fontsource-variable/inter'
import '@mantine/core/styles.css'
import '@mantine/dropzone/styles.css'
import './theme/tokens.css'
import { MantineProvider } from '@mantine/core'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { createPlatform, PlatformProvider } from './platform/PlatformContext'
import { applyInitialColorScheme, colorSchemeManager, DEFAULT_COLOR_SCHEME } from './theme/colorScheme'
import { theme } from './theme/theme'

applyInitialColorScheme()
const platform = createPlatform()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider
      theme={theme}
      defaultColorScheme={DEFAULT_COLOR_SCHEME}
      colorSchemeManager={colorSchemeManager}
    >
      <PlatformProvider platform={platform}>
        <App />
      </PlatformProvider>
    </MantineProvider>
  </StrictMode>
)
