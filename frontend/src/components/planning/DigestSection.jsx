import { useEffect, useState } from 'react';
import { Eye, Mail } from 'lucide-react';
import { getDigestSettings, saveDigestSettings, getDigestPreview } from '../../services/digest';
import { showToast, getErrorMessage } from '../../lib/toast';
import Modal from '../Modal';
import { Skeleton } from '../Skeleton';
import SectionHeader from './SectionHeader';
import { t } from '../../i18n/idioma';

// Interruptor acessível (role="switch")
function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full border transition shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        checked ? 'bg-lime/80 border-lime/60' : 'bg-panel-strong border-panel-border'
      }`}
    >
      <span
        className={`absolute top-[3px] w-4 h-4 rounded-full bg-text transition-all ${checked ? 'left-[22px]' : 'left-[3px]'}`}
      />
    </button>
  );
}

function PreviewModal({ preview, onClose }) {
  return (
    <Modal title={t('Prévia do resumo desta semana')} onClose={onClose} className="max-w-lg p-6">
      <p className="text-[11px] text-muted mb-1">{t('Assunto')}</p>
      <p className="money text-[13px] font-medium mb-5">{preview.subject}</p>
      <div className="bg-panel-strong border border-panel-border rounded-[14px] p-5 flex flex-col gap-4 max-h-[55vh] overflow-y-auto">
        <p className="text-[13.5px]">{preview.greeting}</p>
        {preview.sections.map((section) => (
          <div key={section.title}>
            <p className="text-[12.5px] font-semibold mb-1.5">{section.title}</p>
            <ul className="flex flex-col gap-1">
              {section.lines.map((line, i) => (
                <li key={i} className={`money text-[12.5px] leading-relaxed ${i === 0 ? '' : 'text-muted'}`}>
                  {line}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted mt-4">
        {t('O e-mail traz também um botão para abrir o Finan+ e um link para parar de receber.')}
      </p>
    </Modal>
  );
}

function DigestSection() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    let ignore = false;
    getDigestSettings()
      .then((data) => !ignore && setSettings(data))
      .catch((error) => {
        if (ignore) return;
        showToast(getErrorMessage(error, t('Não foi possível carregar o resumo semanal.')));
        setSettings({ failed: true });
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function handleToggle(value) {
    setSaving(true);
    try {
      setSettings(await saveDigestSettings(value));
      showToast(value ? t('Resumo semanal ligado.') : t('Resumo semanal desligado.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não foi possível salvar.')));
    } finally {
      setSaving(false);
    }
  }

  async function handlePreview() {
    setLoadingPreview(true);
    try {
      setPreview(await getDigestPreview());
    } catch (error) {
      showToast(getErrorMessage(error, t('Não foi possível montar a prévia.')));
    } finally {
      setLoadingPreview(false);
    }
  }

  return (
    <section aria-labelledby="resumo" className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[24px_28px]">
      <SectionHeader
        id="resumo"
        icon={Mail}
        title={t('Resumo semanal por e-mail')}
        description={t('Toda segunda, às 8h: quanto você gastou nos últimos 7 dias, as categorias perto do limite e as contas que vencem na semana.')}
      />

      {!settings ? (
        <Skeleton className="h-12 w-full" />
      ) : settings.failed ? null : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4 bg-panel-strong border border-panel-border rounded-xl px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[13px] font-medium">{t('Receber o resumo')}</p>
              <p className="text-[11.5px] text-muted truncate">
                {settings.weeklyDigest ? t('Chega em {email}', { email: settings.email }) : t('Será enviado para {email}', { email: settings.email })}
              </p>
            </div>
            <Switch
              checked={settings.weeklyDigest}
              onChange={handleToggle}
              disabled={saving}
              label={t('Receber o resumo semanal por e-mail')}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handlePreview}
              disabled={loadingPreview}
              className="flex items-center gap-1.5 bg-panel-strong border border-panel-border px-3.5 py-2 rounded-[10px] text-[12px] font-medium hover:border-accent/40 transition disabled:opacity-50"
            >
              <Eye size={14} /> {loadingPreview ? t('Montando...') : t('Ver prévia desta semana')}
            </button>
            {!settings.sending && (
              <p className="text-[11.5px] text-muted">{t('O envio de e-mails ainda está sendo configurado.')}</p>
            )}
          </div>
        </div>
      )}

      {preview && <PreviewModal preview={preview} onClose={() => setPreview(null)} />}
    </section>
  );
}

export default DigestSection;
