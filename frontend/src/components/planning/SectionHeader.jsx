// Cabeçalho das seções do Mês e do Mais.
// compact: a aba já diz o assunto, então o título fica só para leitores de tela e o texto de apoio some
function SectionHeader({ id, icon: Icon, title, description, compact = false, children }) {
  if (compact && !children) {
    return <h2 id={id} className="sr-only">{title}</h2>;
  }
  if (compact) {
    return (
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 id={id} className="sr-only">{title}</h2>
        {children && <div className="ml-auto">{children}</div>}
      </div>
    );
  }
  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div className="min-w-0">
        <h2 id={id} className="scroll-mt-6 font-display text-[16px] font-semibold tracking-tight flex items-center gap-2">
          <Icon size={16} className="text-accent" aria-hidden="true" />
          {title}
        </h2>
        {description && <p className="text-muted text-[12px] mt-1 max-w-[560px]">{description}</p>}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

export default SectionHeader;
