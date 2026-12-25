import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mic } from 'lucide-react';
import Modal from './Modal';
import { answerVoiceNotice, subscribeVoiceNotice } from '../lib/voiceNotice';
import { t } from '../i18n/idioma';

// Aparece só no primeiro uso do microfone: diz para onde vai a fala antes de gravar
function VoiceNotice() {
  const [open, setOpen] = useState(false);
  useEffect(() => subscribeVoiceNotice(setOpen), []);
  if (!open) return null;

  return (
    <Modal title={t('Antes de usar a voz')} onClose={() => answerVoiceNotice(false)} variant="sheet" className="max-w-md p-6">
      <div className="flex items-start gap-3 mb-5">
        <span className="h-10 w-10 shrink-0 rounded-full bg-lime/10 text-lime grid place-items-center" aria-hidden="true">
          <Mic size={18} />
        </span>
        <p className="text-[14px] leading-relaxed text-muted">
          {t(
            'Sua fala é gravada por alguns segundos e vai para o Google Gemini virar texto. O Finan+ não guarda o áudio. No plano grátis do Gemini, o Google pode usar o áudio para melhorar os produtos dele. Evite falar dados pessoais, só o gasto.'
          )}{' '}
          <Link to="/privacidade#voz" className="text-text underline underline-offset-4" onClick={() => answerVoiceNotice(false)}>
            {t('Política de privacidade')}
          </Link>
        </p>
      </div>
      <div className="grid gap-2">
        <button
          type="button"
          onClick={() => answerVoiceNotice(true)}
          className="min-h-12 rounded-xl bg-lime text-bg font-semibold transition active:scale-[0.98]"
        >
          {t('Entendi, usar a voz')}
        </button>
        <button
          type="button"
          onClick={() => answerVoiceNotice(false)}
          className="min-h-12 rounded-xl border border-panel-border text-text"
        >
          {t('Agora não, uso os botões')}
        </button>
      </div>
    </Modal>
  );
}

export default VoiceNotice;
