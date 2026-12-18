// Liga e desliga num toque (role="switch": o leitor de tela fala "ligado/desligado")
function Switch({ checked, onChange, label, hint }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 min-h-[52px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-[10px]"
    >
      <span className="text-[13px]">
        {label}
        {hint && <span className="block text-[11.5px] text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? 'bg-lime' : 'bg-white/[0.12]'}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full transition-all ${checked ? 'left-6 bg-bg' : 'left-1 bg-muted'}`}
        />
      </span>
    </button>
  );
}

export default Switch;
