import { lazy } from 'react';

const RELOADED_KEY = 'finan-recarregou';

function storage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// Tela carregada sob demanda. Depois de uma atualização do site, os arquivos
// antigos deixam de existir e quem estava com o app aberto via a tela em branco
// ao trocar de aba. Aqui o app recarrega uma vez e já abre na versão nova.
export function lazyPage(load) {
  return lazy(() =>
    load().then(
      (module) => {
        storage()?.removeItem(RELOADED_KEY);
        return module;
      },
      (error) => {
        const s = storage();
        if (s && !s.getItem(RELOADED_KEY)) {
          s.setItem(RELOADED_KEY, '1');
          window.location.reload();
          return new Promise(() => {}); // espera a página recarregar
        }
        throw error;
      }
    )
  );
}
