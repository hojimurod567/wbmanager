import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PreferencesProvider } from './preferences'

// Google OAuth treats localhost and 127.0.0.1 as different origins. Keep local
// sign-in on the localhost origin configured for this app's OAuth client.
if (window.location.hostname === '127.0.0.1' && window.location.port === '5173') {
  window.location.replace(`http://localhost:5173${window.location.pathname}${window.location.search}${window.location.hash}`)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider>
      <App />
    </PreferencesProvider>
  </StrictMode>,
)
