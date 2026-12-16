import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import BudgetSection from '../components/planning/BudgetSection';
import BillsSection from '../components/planning/BillsSection';
import DigestSection from '../components/planning/DigestSection';

// Planejamento: o que olha para a frente (limites do mês, contas a vencer)
function Planning() {
  const { hash } = useLocation();

  // Links do painel apontam para uma seção (ex.: /planning#contas)
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <div className="flex flex-1 flex-col gap-4 md:gap-[18px]">
      <div className="mb-2 md:mb-4">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Planejamento</h1>
        <p className="text-muted text-[12.5px] mt-1">
          Defina limites, acompanhe as contas do mês e receba um resumo toda semana
        </p>
      </div>

      <BudgetSection />
      <BillsSection />
      <DigestSection />
    </div>
  );
}

export default Planning;
