// Ponte entre o botão + do menu (no Layout) e as telas.
// O + abre o registro de qualquer tela; ao salvar, a tela aberta recarrega.
const bus = new EventTarget();

// receipt: { file, text } quando veio um comprovante (print ou compartilhado)
export function openQuickAdd(type = 'EXPENSE', voice = false, receipt = null) {
  bus.dispatchEvent(new CustomEvent('open', { detail: { type, voice, receipt } }));
}

export function onOpenQuickAdd(handler) {
  const listener = (e) => handler(e.detail);
  bus.addEventListener('open', listener);
  return () => bus.removeEventListener('open', listener);
}

export function notifyDataChanged() {
  bus.dispatchEvent(new Event('changed'));
}

export function onDataChanged(handler) {
  bus.addEventListener('changed', handler);
  return () => bus.removeEventListener('changed', handler);
}
