// Como instalar o Finan+ na tela de início, enquanto não está nas lojas.
// Puro (sem React) para dar para testar com o user agent de cada aparelho.
//
// installed  : já abriu como app (tela inicial ou app Android)
// prompt     : Chrome/Edge deixam instalar com um toque (janela do próprio navegador)
// ios-safari : iPhone/iPad no Safari: Compartilhar > Adicionar à Tela de Início
// ios-other  : iPhone no Chrome, Edge ou Firefox: também tem Compartilhar no iOS 16.4+
// in-app     : navegador de dentro do Instagram, WhatsApp etc.: não instala, abrir no Safari/Chrome
// android    : Android sem a janela pronta (Samsung Internet, Firefox): pelo menu do navegador
// desktop    : computador sem a janela pronta
export function isIOS(ua = '', touchPoints = 0) {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

export function installPlatform({ ua = '', touchPoints = 0, standalone = false, canPrompt = false } = {}) {
  if (standalone) return 'installed';
  if (/Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|LinkedInApp|TikTok|musical_ly|; wv\)/.test(ua)) return 'in-app';
  if (canPrompt) return 'prompt';
  if (isIOS(ua, touchPoints)) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'ios-safari';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

// Vale oferecer a instalação sem a pessoa pedir (aviso no Hoje e na página inicial)?
// No computador só quando o navegador já deixa instalar com um toque.
export function worthOffering(platform) {
  return ['prompt', 'ios-safari', 'ios-other', 'android'].includes(platform);
}
