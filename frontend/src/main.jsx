import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Fontes servidas pelo próprio site (antes vinham do Google Fonts): nenhum
// endereço de fora fica sabendo quem abriu o app, e a política de segurança
// (CSP) não precisa liberar outro domínio. Só os pesos usados, só o alfabeto latino.
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/space-grotesk/latin-400.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { setupPwa } from './lib/pwa.js'
import { startLang } from './i18n/idioma.js'
import { useIdioma } from './i18n/useIdioma.js'

setupPwa()

// Trocar o idioma redesenha as telas no novo idioma, sem recarregar e sem
// sair da página (a sessão e o endereço ficam; só as telas são refeitas)
function Root() {
  const { lang } = useIdioma()
  return <App key={lang} />
}

// O idioma (escolha guardada ou o do navegador) vem antes do primeiro desenho:
// quem lê inglês não vê o português piscar
startLang().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <BrowserRouter>
        <ErrorBoundary>
          <AuthProvider>
            <Root />
          </AuthProvider>
        </ErrorBoundary>
      </BrowserRouter>
    </StrictMode>,
  )
})