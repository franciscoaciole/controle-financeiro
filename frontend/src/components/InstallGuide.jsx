import { Share, SquarePlus, Check, EllipsisVertical, Download, Compass, Smartphone } from 'lucide-react';
import Modal from './Modal';
import { t, msg } from '../i18n/idioma';

const SITE = 'meufinanmais.web.app';

// Passo a passo por aparelho. Ícones iguais aos que a pessoa vai ver no navegador,
// para ela reconhecer o botão em vez de ler instrução longa.
const STEPS = {
  'ios-safari': [
    [Share, msg('Toque em Compartilhar'), msg('O quadrado com a seta para cima. Se não aparecer, toque antes em ⋯.')],
    [SquarePlus, msg('Escolha Adicionar à Tela de Início'), msg('Role a lista para baixo se não estiver à vista.')],
    [Check, msg('Toque em Adicionar'), msg('Pronto: o Finan+ abre em tela cheia, como app.')],
  ],
  'ios-other': [
    [Share, msg('Toque em Compartilhar'), msg('No Chrome e no Edge fica ao lado do endereço, no alto.')],
    [SquarePlus, msg('Escolha Adicionar à Tela de Início'), msg('Role a lista para baixo se não estiver à vista.')],
    [Check, msg('Toque em Adicionar'), msg('Se a opção não aparecer, abra o Finan+ no Safari e repita.')],
  ],
  android: [
    [EllipsisVertical, msg('Toque no menu ⋮'), msg('No canto de cima do navegador.')],
    [Download, msg('Escolha Instalar app'), msg('Em alguns celulares o nome é Adicionar à tela inicial.')],
    [Check, msg('Confirme em Instalar'), msg('O Finan+ aparece junto com os outros apps.')],
  ],
  'in-app': [
    [Compass, msg('Abra no navegador'), msg('Toque em ⋯ e escolha Abrir no navegador (Safari ou Chrome).')],
    [Smartphone, msg('Instale de lá'), msg('Dentro do Instagram ou do WhatsApp não dá para instalar.')],
  ],
  desktop: [
    [Smartphone, msg('Abra no celular'), msg('Entre em {site} pelo navegador do celular.')],
    [Download, msg('Ou instale aqui'), msg('No Chrome e no Edge, use o ícone de instalar na barra de endereço.')],
  ],
};

function InstallGuide({ platform, onClose }) {
  const steps = STEPS[platform] || STEPS.desktop;
  return (
    <Modal title={t('Instalar o Finan+')} onClose={onClose} variant="sheet" className="max-w-md px-5 pt-5 pb-6 sm:p-6" headerClassName="mb-4">
      {/* Como vai ficar: o ícone na tela de início, para a pessoa saber o que procurar depois */}
      <div className="flex items-center gap-3 mb-5">
        <img src="/icon-192.png" alt="" width="52" height="52" className="rounded-[14px]" />
        <p className="text-[13.5px] text-muted leading-snug">
          {t('Ainda não está nas lojas, mas dá para pôr na tela de início. Leva 10 segundos e não ocupa espaço.')}
        </p>
      </div>

      <ol className="flex flex-col">
        {steps.map(([Icon, title, hint], i) => (
          <li key={title} className="flex items-start gap-3 py-3 border-t border-panel-border first:border-t-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-panel-strong text-text" aria-hidden="true">
              <Icon size={19} />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium">
                <span className="text-muted num mr-1.5">{i + 1}.</span>
                {t(title)}
              </span>
              <span className="block text-[12.5px] text-muted mt-0.5">{t(hint, { site: SITE })}</span>
            </span>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full h-12 rounded-[14px] bg-lime text-bg text-[14px] font-semibold transition active:scale-[0.98]"
      >
        {t('Entendi')}
      </button>
    </Modal>
  );
}

export default InstallGuide;
