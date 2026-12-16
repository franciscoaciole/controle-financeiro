// Ponte entre o botão + do menu (no Layout) e as telas.
// O + abre o registro de qualquer tela; ao salvar, a tela aberta recarrega.
const bus = new EventTarget();

export function openQuickAdd(type = 'EXPENSE', voice = false) {
  bus.dispatchEvent(new CustomEvent('open', { detail: { type, voice } }));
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
