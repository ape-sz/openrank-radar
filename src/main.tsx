import React from 'react'
import ReactDOM from 'react-dom/client'
import { BaseStyles, ThemeProvider } from '@primer/react'
import App from './App'
import {I18nProvider} from './i18n'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider colorMode="day" dayScheme="light">
      <BaseStyles>
        <I18nProvider>
          <App />
        </I18nProvider>
      </BaseStyles>
    </ThemeProvider>
  </React.StrictMode>,
)
