import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { getTesterMetrics } from '../services/premium';
import { Skeleton } from '../components/Skeleton';
import { t, msg, getLang, locale } from '../i18n/idioma';

// "AAAA-MM-DD" -> "18/12" (em inglês "12/18")
function shortDay(key) {
  if (!key) return '—';
  const day = key.slice(8, 10);
  const month = key.slice(5, 7);
  return getLang() === 'en' ? `${month}/${day}` : `${day}/${month}`;
}

function percent(rate) {
  return rate === null || rate === undefined ? '—' : `${Math.round(rate * 100)}%`;
}

const RETENTION_ROWS = [
  { key: 'd1', title: msg('Voltou no dia seguinte'), hint: 'D1' },
  { key: 'd7', title: msg('Voltou na 2ª semana'), hint: msg('D7 · dias 7 a 13'), goal: 0.5 },
  { key: 'd30', title: msg('Voltou depois de 1 mês'), hint: msg('D30 · dias 30 a 36'), goal: 0.3 },
];

// Números dos testadores: só a conta do dono recebe os dados do servidor.
// Tudo anônimo ("Pessoa 1"), sem nome, e-mail ou valor de gasto.
function Numbers() {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | hidden | error
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((promise) => {
    return promise
      .then((result) => {
        setData(result);
        setState('ready');
      })
      .catch((error) => setState(error?.response?.status === 404 ? 'hidden' : 'error'));
  }, []);

  useEffect(() => {
    apply(getTesterMetrics());
  }, [apply]);

  async function handleRefresh() {
    setRefreshing(true);
    await apply(getTesterMetrics());
    setRefreshing(false);
  }

  return (
    <div className="flex flex-1 flex-col w-full max-w-[760px]">
      <Link to="/more" className="self-start min-h-11 -ml-1 flex items-center gap-1.5 text-[13.5px] text-muted hover:text-text transition">
        <ArrowLeft size={16} aria-hidden="true" /> {t('Mais')}
      </Link>
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-tight">{t('Números dos testadores')}</h1>
          <p className="text-muted text-[12.5px] mt-1">{t('Só você vê. Contas anônimas, sem valores de gasto.')}</p>
        </div>
        {state === 'ready' && (
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label={t('Atualizar números')}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-[10px] border border-panel-border text-muted hover:text-text transition disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
          </button>
        )}
      </div>

      {state === 'loading' && (
        <div className="grid grid-cols-2 gap-3" role="status" aria-label={t('Carregando números')}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[84px] rounded-[14px]" />
          ))}
        </div>
      )}
      {state === 'hidden' && (
        <p className="text-[14px] text-muted">{t('Esta tela é só para a conta de quem cuida do app.')}</p>
      )}
      {state === 'error' && (
        <p className="text-[14px] text-neg" role="alert">{t('Não deu para carregar os números agora. Tente de novo daqui a pouco.')}</p>
      )}
      {state === 'ready' && data && <Report data={data} />}
    </div>
  );
}

function Report({ data }) {
  const { totals, retention, series, people } = data;
  const maxActive = Math.max(1, ...series.map((d) => d.active));

  if (totals.people === 0) {
    return (
      <p className="text-[14px] text-muted leading-relaxed">
        {t('Ainda não tem testador com conta. Os números aparecem aqui assim que alguém entrar e usar o app.')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-7">
      <div className="grid grid-cols-2 gap-3">
        <Stat label={t('Usaram hoje')} value={totals.activeToday} detail={t('de {n}', { n: totals.people })} />
        <Stat label={t('Últimos 7 dias')} value={totals.activeLast7} detail={t('de {n}', { n: totals.people })} />
        <Stat label={t('Dias por semana')} value={Number(totals.avgDaysPerWeek).toLocaleString(locale())} detail={t('média de quem usou')} />
        <Stat label={t('Lista do Premium')} value={totals.waitlist} detail={t('pediram aviso')} accent />
      </div>

      <section aria-labelledby="ret-title">
        <h2 id="ret-title" className="mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Voltaram?')}</h2>
        <div className="border-t border-panel-border">
          {RETENTION_ROWS.map((row) => {
            const r = retention[row.key];
            const hit = row.goal !== undefined && r.rate !== null && r.rate >= row.goal;
            return (
              <div key={row.key} className="py-3 border-b border-panel-border">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[14.5px]">{t(row.title)}</span>
                  <span className={`font-display text-[17px] font-semibold tabular-nums ${hit ? 'text-pos' : ''}`}>
                    {percent(r.rate)}
                  </span>
                </div>
                <div className="mt-1 flex justify-between gap-3 text-[12px] text-muted">
                  <span>{t(row.hint)}</span>
                  <span>
                    {r.eligible ? t('{n} de {total}', { n: r.retained, total: r.eligible }) : t('ninguém chegou nesse dia ainda')}
                    {row.goal !== undefined && ` · ${t('meta {pct}%', { pct: Math.round(row.goal * 100) })}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="days-title">
        <h2 id="days-title" className="mb-3 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Últimos 14 dias')}</h2>
        <ol className="flex items-end gap-1 h-[120px]" aria-label={t('Pessoas que usaram por dia')}>
          {series.map((d) => (
            <li key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
              <span className="text-[10.5px] tabular-nums text-muted">{d.active || ''}</span>
              <span
                className="w-full rounded-t-[4px] bg-lime/80"
                style={{ height: `${Math.max(d.active ? 6 : 2, (d.active / maxActive) * 80)}px`, opacity: d.active ? 1 : 0.25 }}
                aria-hidden="true"
              />
              <span className="sr-only">
                {t('{dia}: {pessoas} pessoas, {lancamentos} lançamentos', { dia: shortDay(d.day), pessoas: d.active, lancamentos: d.entries })}
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-1.5 flex justify-between text-[11px] text-muted" aria-hidden="true">
          <span>{shortDay(series[0].day)}</span>
          <span>{t('hoje')}</span>
        </div>
        <p className="mt-2 text-[12.5px] text-muted">
          {t('Lançamentos nos 14 dias: {n}. Contam os feitos à mão e as contas fixas pagas; importar extrato não conta.', {
            n: series.reduce((sum, d) => sum + d.entries, 0),
          })}
        </p>
      </section>

      <section aria-labelledby="people-title">
        <h2 id="people-title" className="mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Por pessoa')}</h2>
        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-[13px] tabular-nums">
            <thead>
              <tr className="text-left text-[11.5px] text-muted border-b border-panel-border">
                <th scope="col" className="py-2 pr-2 font-normal">{t('Quem')}</th>
                <th scope="col" className="py-2 px-2 font-normal">{t('Entrou em')}</th>
                <th scope="col" className="py-2 px-2 font-normal text-right">{t('Dias')}</th>
                <th scope="col" className="py-2 px-2 font-normal text-right">{t('7 dias')}</th>
                <th scope="col" className="py-2 px-2 font-normal text-right">{t('Lanç.')}</th>
                <th scope="col" className="py-2 pl-2 font-normal text-right">{t('Último uso')}</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.label} className="border-b border-panel-border">
                  <th scope="row" className="py-2.5 pr-2 font-normal text-left">{p.label}</th>
                  <td className="py-2.5 px-2 text-muted">{shortDay(p.signupDay)}</td>
                  <td className="py-2.5 px-2 text-right">{p.activeDays}</td>
                  <td className={`py-2.5 px-2 text-right ${p.activeLast7 ? '' : 'text-muted'}`}>{p.activeLast7}</td>
                  <td className="py-2.5 px-2 text-right">{p.entries}</td>
                  <td className="py-2.5 pl-2 text-right text-muted">{shortDay(p.lastActive)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, detail, accent = false }) {
  return (
    <div className="rounded-[14px] border border-panel-border bg-panel px-4 py-3.5">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={`mt-1 font-display text-[26px] leading-none font-semibold tabular-nums ${accent ? 'text-lime' : ''}`}>{value}</p>
      <p className="mt-1.5 text-[11.5px] text-muted">{detail}</p>
    </div>
  );
}

export default Numbers;
