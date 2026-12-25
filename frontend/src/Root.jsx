import App from './App.jsx'
import { useIdioma } from './i18n/useIdioma.js'

// Trocar o idioma redesenha as telas no novo idioma, sem recarregar e sem
// sair da página (a sessão e o endereço ficam; só as telas são refeitas)
function Root() {
  const { lang } = useIdioma()
  return <App key={lang} />
}

export default Root
