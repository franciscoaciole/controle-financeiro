import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { privacyUpdatedLabel, PRIVACY_CONTACT_EMAIL } from '../lib/legal';
import { t, msg } from '../i18n/idioma';

// Política de privacidade. Pública (o Google Play exige um endereço aberto) e
// escrita a partir do que o código faz de verdade: se o app mudar o que guarda
// ou com quem fala, esta página muda junto.

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="font-display text-[19px] font-semibold tracking-tight text-text">
        {title}
      </h2>
      <div className="mt-3 flex flex-col gap-3 text-[15px] leading-relaxed text-text/85">{children}</div>
    </section>
  );
}

// Põe um elemento (um link) no lugar de {nome} dentro de um texto já traduzido
function withSlot(text, slot, node) {
  const [before, after = ''] = text.split(`{${slot}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

function List({ items }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map(([label, text]) => (
        <li key={label} className="pl-4 border-l border-panel-border">
          <strong className="font-semibold text-text">{label}</strong>
          {text && <span className="text-text/80">: {text}</span>}
        </li>
      ))}
    </ul>
  );
}

const PROVIDERS = [
  ['Google Firebase Hosting', msg('entrega as páginas do site e do app. Recebe dados técnicos de acesso, como o endereço IP.')],
  [msg('Render (Estados Unidos)'), msg('roda o servidor do Finan+, que recebe e responde os pedidos do app.')],
  [msg('Neon (Estados Unidos)'), msg('guarda o banco de dados com a sua conta e os seus registros.')],
  [
    'Google Gemini',
    msg('escreve o resumo do mês com IA, só quando você pede, e transforma em texto a voz gravada no iPhone e no iPad. Para o resumo, recebe os totais do mês e os nomes das suas categorias, nunca descrições de lançamentos, seu nome ou seu e-mail. Para a voz, recebe o áudio da frase e os nomes das suas categorias (para entender melhor o que você falou), sem nome ou e-mail. Pelos termos do Google, conteúdo enviado à versão gratuita da API pode ser usado para melhorar os serviços do Google.'),
  ],
  [msg('Resend (Estados Unidos)'), msg('envia os e-mails do Finan+ (resumo semanal e redefinição de senha). Recebe seu e-mail, seu primeiro nome e o conteúdo da mensagem.')],
  [
    'Have I Been Pwned',
    msg('confere se uma senha nova já apareceu em vazamentos. Recebe só os 5 primeiros caracteres de um código (hash) da senha. A senha em si nunca sai do servidor.'),
  ],
];

function Privacy() {
  useEffect(() => {
    document.title = t('Política de privacidade · Finan+');
    // Link para uma parte (ex.: /privacidade#premium): rola até ela
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="border-b border-panel-border">
        <div className="max-w-[720px] mx-auto px-5 h-16 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5 min-h-11 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
            <img src="/logo.svg" alt="" className="w-8 h-8" />
            <span className="font-display text-[15px] font-semibold">Finan+</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 min-h-11 px-2 text-[13.5px] text-muted hover:text-text transition rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <ArrowLeft size={16} aria-hidden="true" /> {t('Voltar')}
          </Link>
        </div>
      </header>

      <main className="max-w-[720px] mx-auto px-5 pt-10 pb-20">
        <h1 className="font-display text-[30px] sm:text-[36px] font-semibold tracking-tight leading-tight">
          {t('Política de privacidade')}<span className="text-lime">.</span>
        </h1>
        <p className="mt-3 text-[13.5px] text-muted">{t('Última atualização: {data}', { data: privacyUpdatedLabel() })}</p>

        {/* Resumo primeiro: quem lê pelo celular decide aqui se precisa do resto */}
        <div className="mt-8 rounded-2xl border border-panel-border bg-panel p-5 sm:p-6">
          <h2 className="font-display text-[16px] font-semibold">{t('Em poucas palavras')}</h2>
          <ul className="mt-3 flex flex-col gap-2 text-[15px] leading-relaxed text-text/85 list-disc pl-5 marker:text-lime">
            <li>{t('O Finan+ guarda só o que você registra nele e o necessário para a sua conta funcionar.')}</li>
            <li>{t('Não vendemos dados, não mostramos anúncios e não usamos ferramentas de rastreamento.')}</li>
            <li>{t('Para saber se o app está sendo útil, contamos só em que dias você usa e quantos lançamentos faz, sem valores.')}</li>
            <li>{t('Não pedimos senha de banco, número de cartão nem CPF.')}</li>
            <li>{t('Prints de comprovante são lidos no seu celular e não saem dele.')}</li>
            <li>{t('A foto do perfil é opcional, fica reduzida e sem localização, e só você vê.')}</li>
            <li>{t('No iPhone, a voz é gravada por alguns segundos e vai ao Google Gemini virar texto. O áudio não é guardado.')}</li>
            <li>{t('Você exporta seus lançamentos ou apaga a conta inteira quando quiser, pela aba Mais.')}</li>
          </ul>
        </div>

        <Section id="quem" title={t('Quem cuida dos seus dados')}>
          <p>
            {t('O Finan+ é um app de controle financeiro pessoal criado e mantido por Francisco Aciole, que é o controlador dos dados pessoais tratados no app, nos termos da Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).')}
          </p>
        </Section>

        <Section id="o-que" title={t('O que o Finan+ guarda')}>
          <List
            items={[
              [t('Conta'), t('nome, e-mail e senha. A senha é guardada só como hash (bcrypt): nem nós conseguimos lê-la.')],
              [t('O que você registra'), t('lançamentos (descrição, valor, data e categoria), categorias, limites por categoria e contas fixas com os meses pagos.')],
              [t('Preferências'), t('se você quer receber o resumo semanal por e-mail e em quais semanas ele foi enviado.')],
              [t('Perfil'), t('o apelido que você escolher, como você recebe (dia do mês, duas datas, dia útil ou "varia") e a meta, com nome, ícone, cor, valor, prazo e o que você guardou ou tirou dela. Serve só para o app te chamar pelo nome e calcular o "pode gastar hoje".')],
              [t('Foto do perfil (opcional)'), t('se você puser uma, o próprio celular a reduz para 256 por 256 pixels antes de enviar, o que também tira dados escondidos da foto, como a localização onde ela foi tirada. A foto fica no banco do Finan+, só a sua conta consegue vê-la e ela nunca vai para IA nem para outros serviços. Remover a foto ou excluir a conta apaga na hora.')],
              [t('Uso do app'), t('os dias em que você usou o app e quantos lançamentos fez à mão em cada dia. Só a contagem: nenhum valor, descrição ou categoria entra aqui. É medido no próprio servidor do Finan+, sem ferramenta de terceiros, e serve para saber se o app está sendo útil.')],
              [t('Lista do Premium'), t('se você tocou em "Quero ser avisado" e quando. O aviso vai para o e-mail da sua conta.')],
              [t('Segurança da conta'), t('um número de versão da sessão, que permite desconectar todos os aparelhos, e os pedidos de redefinição de senha (guardados só como hash, valem 30 minutos e uma única vez).')],
              [t('Dados técnicos'), t('endereço IP e o e-mail digitado no login ou no pedido de senha nova, usados só para limitar tentativas repetidas. Ficam na memória do servidor por no máximo 1 hora. O provedor do servidor também guarda registros técnicos de funcionamento e erros por tempo limitado.')],
            ]}
          />
          <p>
            {t('Ao importar um extrato, o arquivo é lido no seu próprio aparelho. Só os lançamentos que você confirma vão para o servidor; o arquivo não é enviado.')}
          </p>
          <p>
            {t('Ao ler um comprovante (print, foto, PDF ou texto), a leitura é feita no seu próprio aparelho: o arquivo não é enviado ao servidor nem a nenhuma IA, e não é guardado. O mesmo vale para um comprovante compartilhado do app do banco. No iPhone e no iPad, o atalho do Finan+ no app Atalhos lê o comprovante no próprio aparelho, copia o texto lido e abre o Finan+, que só lê a área de transferência quando você toca em Colar (ou recebe o texto no endereço do link, se o atalho foi montado assim). Quando o comprovante chega compartilhado do app do banco (pelo atalho ou no Android), o gasto é salvo na hora e o aviso mostra Desfazer e Editar. No computador, colar ou arrastar o print segue a mesma leitura local e mostra o cartão para conferir. Só o lançamento (valor, data, descrição e categoria) vai para o servidor; o texto do comprovante não. Na primeira leitura, o app baixa do próprio site do Finan+ os arquivos do leitor, que ficam guardados no navegador para as próximas vezes.')}
          </p>
          <p>
            {t('Ao falar um gasto no computador ou no Android, o reconhecimento de voz é feito pelo navegador. No Chrome e no Android, o áudio é processado pelo serviço de voz do Google, conforme a política de privacidade do Google. O Finan+ recebe só o texto da frase.')}
          </p>
          <p id="voz">
            {t('No iPhone e no iPad, o Finan+ grava a sua fala por no máximo 15 segundos, desliga o microfone e envia o áudio ao servidor do Finan+, que o repassa ao Google Gemini só para virar texto, junto com os nomes das suas categorias para ajudar a entender a frase. O servidor não salva o áudio: ele é descartado assim que o texto volta. Pelos termos do Google, conteúdo enviado à versão gratuita da API do Gemini pode ser usado para melhorar os produtos do Google. Por isso o app avisa antes do primeiro uso, e a recomendação é falar só o gasto, sem nomes ou outros dados pessoais. Se preferir, registre pelos botões e pelo teclado do app, sem usar a voz.')}
          </p>
        </Section>

        <Section id="premium" title={t('Lista do Premium')}>
          <p>
            {t('O Premium ainda não existe e nada é cobrado. Em Mais > Premium em breve, você pode tocar em "Quero ser avisado": o Finan+ guarda só que você entrou na lista e quando. Quando o Premium abrir, você recebe um aviso no e-mail da sua conta. Para sair, toque em "Sair da lista" no mesmo lugar: o registro é apagado na hora. Excluir a conta também apaga.')}
          </p>
        </Section>

        <Section id="aparelho" title={t('O que fica no seu aparelho')}>
          <p>
            {t('O Finan+ não usa cookies. No armazenamento do navegador ficam: o token da sua sessão (vale 30 dias e é renovado enquanto você usa o app, até um ano depois de entrar), seu nome e e-mail para mostrar na tela, o apelido e como você recebe (para o Hoje abrir já com o seu ciclo), a preferência de esconder valores e, depois da primeira leitura de print, os arquivos do leitor. Na demonstração, os dados de exemplo ficam só na aba aberta e somem ao fechá-la. Ao sair da conta, a sessão é apagada do aparelho.')}
          </p>
        </Section>

        <Section id="por-que" title={t('Por que usamos os dados (bases legais)')}>
          <List
            items={[
              [t('Para o app funcionar'), t('conta, lançamentos, limites, contas fixas, perfil, meta e o resumo com IA que você pede. Base: execução de contrato (LGPD, art. 7º, V).')],
              [t('Para proteger a conta'), t('limite de tentativas de login, bloqueio de senhas vazadas e registros técnicos. Base: legítimo interesse (art. 7º, IX).')],
              [t('Resumo semanal por e-mail'), t('só se você ligar. Base: consentimento (art. 7º, I), que você retira quando quiser.')],
              [t('Melhorar o app'), t('contagem de dias de uso e de lançamentos, vista só por quem cuida do Finan+ e sempre sem identificar a pessoa. Base: legítimo interesse (art. 7º, IX).')],
              [t('Aviso do Premium'), t('só se você entrar na lista. Base: consentimento (art. 7º, I). Nada é cobrado por estar na lista.')],
            ]}
          />
          <p>{t('Os dados não são usados para publicidade, perfilamento de crédito nem vendidos a ninguém.')}</p>
        </Section>

        <Section id="fornecedores" title={t('Com quem os dados são compartilhados')}>
          <p>
            {t('Só com os serviços que fazem o Finan+ funcionar, cada um com o mínimo necessário para a sua parte:')}
          </p>
          <List items={PROVIDERS.map(([label, text]) => [t(label), t(text)])} />
          <p>
            {t('O servidor e o banco de dados ficam nos Estados Unidos. Essa transferência internacional é necessária para prestar o serviço que você contratou (LGPD, art. 33, IX). Os dados também podem ser informados a autoridades quando a lei exigir.')}
          </p>
        </Section>

        <Section id="quanto-tempo" title={t('Por quanto tempo')}>
          <p>
            {t('Seus dados ficam guardados enquanto a conta existir. Ao excluir a conta, tudo é apagado do banco na hora. As cópias de recuperação do banco de dados deixam de existir em até 6 horas. E-mails já enviados continuam na sua caixa de entrada.')}
          </p>
        </Section>

        <Section id="direitos" title={t('Seus direitos e como exercê-los')}>
          <List
            items={[
              [t('Ver e corrigir seus dados'), t('tudo o que você registrou aparece no app e pode ser editado.')],
              [t('Levar seus dados'), t('Mais > Exportar transações gera um arquivo CSV.')],
              [t('Apagar tudo'), t('Mais > Excluir conta apaga a conta e todos os registros de uma vez.')],
              [t('Retirar o consentimento'), t('desligue o resumo semanal em Mais ou pelo link "Parar de receber" no e-mail, e saia da lista do Premium em Mais > Premium em breve.')],
              [t('Outros pedidos'), t('confirmação, informação sobre compartilhamento ou revisão: fale com a gente pelo contato abaixo.')],
            ]}
          />
          <p>
            {withSlot(
              t('Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD), em {site}.'),
              'site',
              <a href="https://www.gov.br/anpd" target="_blank" rel="noopener noreferrer" className="text-lime underline underline-offset-4">
                gov.br/anpd
              </a>,
            )}
          </p>
        </Section>

        <Section id="seguranca" title={t('Como protegemos os dados')}>
          <p>
            {t('Conexão sempre criptografada (HTTPS), senha guardada só como hash, sessões que podem ser encerradas em todos os aparelhos, limite de tentativas de login e bloqueio de senhas que já vazaram. Nenhum sistema é 100% seguro: se houver um incidente que afete você, avisaremos e comunicaremos a ANPD, como manda a lei.')}
          </p>
        </Section>

        <Section id="menores" title={t('Crianças e adolescentes')}>
          <p>{t('O Finan+ não é direcionado a menores de 18 anos.')}</p>
        </Section>

        <Section id="mudancas" title={t('Mudanças nesta política')}>
          <p>
            {t('Quando esta política mudar, a data no topo muda junto. Se a mudança for importante, avisaremos no app antes de ela valer.')}
          </p>
        </Section>

        <Section id="contato" title={t('Contato')}>
          {PRIVACY_CONTACT_EMAIL ? (
            <p>
              {withSlot(
                t('Para qualquer pedido sobre seus dados, escreva para {email}. Respondemos em até 15 dias.'),
                'email',
                <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className="text-lime underline underline-offset-4">
                  {PRIVACY_CONTACT_EMAIL}
                </a>,
              )}
            </p>
          ) : (
            <p>{t('O e-mail de contato para pedidos sobre dados pessoais será publicado aqui.')}</p>
          )}
        </Section>
      </main>
    </div>
  );
}

export default Privacy;
