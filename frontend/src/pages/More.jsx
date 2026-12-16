import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Tags, Mail, Eye, EyeOff, LogOut, ChevronRight, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useHideValues } from '../hooks/useHideValues';
import { toggleHidden } from '../lib/privacy';
import DigestSection from '../components/planning/DigestSection';

const ROW = 'w-full flex items-center gap-3.5 min-h-[56px] border-b border-panel-border text-left text-[14.5px] transition hover:bg-white/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';

// Mais: o que se usa de vez em quando fica aqui, fora do caminho do dia a dia
function More() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const hidden = useHideValues();
  const [digestOpen, setDigestOpen] = useState(false);
  const isDemo = Boolean(user?.demo);

  async function handleLogout() {
    await logout();
    if (isDemo) navigate('/', { replace: true });
  }

  return (
    <div className="flex flex-1 flex-col w-full max-w-[560px]">
      <div className="mb-4">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Mais</h1>
        <p className="text-muted text-[12.5px] mt-1 truncate">
          {user?.name} · {isDemo ? 'Demonstração' : 'Conta pessoal'}
        </p>
      </div>

      <div className="border-t border-panel-border">
        <Link to="/categories" className={ROW}>
          <Tags size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">Categorias</span>
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </Link>

        <button type="button" onClick={() => setDigestOpen((v) => !v)} aria-expanded={digestOpen} className={ROW}>
          <Mail size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">Resumo por e-mail</span>
          <ChevronDown size={16} className={`text-muted transition ${digestOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {digestOpen && (
          <div className="py-4 border-b border-panel-border">
            <DigestSection />
          </div>
        )}

        <button type="button" onClick={toggleHidden} aria-pressed={hidden} className={ROW}>
          {hidden ? (
            <EyeOff size={19} className="text-muted" aria-hidden="true" />
          ) : (
            <Eye size={19} className="text-muted" aria-hidden="true" />
          )}
          <span className="flex-1">Esconder valores</span>
          <span className="text-[12.5px] text-muted">{hidden ? 'Ligado' : 'Desligado'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 min-h-11 self-start flex items-center gap-2 text-[14px] text-muted hover:text-neg transition"
      >
        <LogOut size={16} aria-hidden="true" />
        {isDemo ? 'Sair da demonstração' : 'Sair'}
      </button>
    </div>
  );
}

export default More;
