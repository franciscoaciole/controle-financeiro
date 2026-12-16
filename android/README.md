# Finan+ na Play Store (app Android via TWA)

O app Android é uma **Trusted Web Activity (TWA)**: uma casca nativa que abre
`https://meufinanmais.web.app` em tela cheia, usando o Chrome do aparelho.
Não existe um segundo código de app para manter: o que vai para o web.app
aparece no app na hora, sem nova versão na loja.

Para a barra de endereço do Chrome não aparecer, o site precisa provar que é
do mesmo dono do app. Essa prova é o arquivo
`frontend/public/.well-known/assetlinks.json`, com a impressão digital das
chaves que assinam o app.

## O que está neste diretório

| Arquivo | Para quê |
| --- | --- |
| `twa-manifest.json` | Configuração do Bubblewrap (nome, cores, ícones, pacote, chave). Validada com o próprio Bubblewrap. |
| `set-assetlinks.mjs` | Grava o `assetlinks.json` com as impressões digitais. |
| `.gitignore` | Garante que chave, `.aab` e projeto gerado nunca entrem no repositório. |

**Nome do pacote: `app.web.meufinanmais`.** Depois do primeiro envio à Play
Store ele **não muda nunca mais**. Se preferir outro (ex.: `br.com.finanmais.app`
quando tiver o domínio), troque `packageId` no `twa-manifest.json` antes de gerar.

## Antes de começar

- A branch com PWA e ícones novos precisa estar na `main` e publicada no web.app:
  o Bubblewrap baixa os ícones de lá.
- Node já instalado no PC (você tem).

## Passo a passo no seu PC (Windows, PowerShell)

### 1. Instalar o Bubblewrap

```powershell
npm i -g @bubblewrap/cli
bubblewrap doctor
```

Na primeira vez ele pergunta se pode instalar o **JDK 17** e o **Android SDK**:
responda sim (Y) às duas e aceite as licenças do SDK. Fica tudo dentro de
`%USERPROFILE%\.bubblewrap`.

### 2. Pasta de trabalho FORA do repositório

```powershell
mkdir C:\dev\finanmais-android
copy C:\dev\controle-financeiro\android\twa-manifest.json C:\dev\finanmais-android\
cd C:\dev\finanmais-android
```

Fora do repositório porque aqui vai morar a chave de assinatura.

### 3. Criar a chave de upload (uma vez só, para sempre)

Use o `keytool` do JDK que o Bubblewrap instalou (a pasta `jdk-17...` dentro de
`%USERPROFILE%\.bubblewrap\jdk`):

```powershell
& "$env:USERPROFILE\.bubblewrap\jdk\<pasta-jdk-17>\bin\keytool.exe" -genkeypair -v `
  -keystore finanmais-upload.keystore -alias finanmais `
  -keyalg RSA -keysize 2048 -validity 10000
```

Ele pede uma senha e seus dados (nome, cidade). **Guarde a senha num
gerenciador de senhas e faça backup do arquivo `.keystore`** (pendrive ou
nuvem pessoal). Sem ele você não consegue mandar atualizações; como a Play
guarda a chave final do app (Play App Signing), dá para pedir a troca da chave
de upload ao suporte, mas leva dias.

### 4. Gerar o projeto e o `.aab`

```powershell
bubblewrap update --skipVersionUpgrade
bubblewrap build
```

O `build` pede a senha da chave e gera `app-release-bundle.aab` (é o que vai
para a loja) e `app-release-signed.apk` (para instalar direto no seu celular e
testar).

### 5. Impressão digital da chave de upload

```powershell
bubblewrap fingerprint list
```

Se a lista vier vazia: `keytool -list -v -keystore finanmais-upload.keystore -alias finanmais`
e copie a linha `SHA256:`.

### 6. Play Console (conta de desenvolvedor: US$ 25, pagamento único)

1. Crie a conta em play.google.com/console (pessoal), pague e faça a
   verificação de identidade (documento com foto).
2. **Criar app** → nome Finan+, idioma pt-BR, App, Gratuito.
3. **Testar e lançar → Teste fechado** → crie uma faixa e envie o
   `app-release-bundle.aab`. Aceite o **Play App Signing** (a Play guarda a
   chave final; a sua vira só chave de upload).
4. Em **Configuração → Integridade do app → Assinatura de apps**, copie o
   SHA-256 do **certificado da chave de assinatura do app** (o da Play).

### 7. Publicar o assetlinks (com as DUAS impressões digitais)

No repositório:

```powershell
node android/set-assetlinks.mjs <SHA256-da-chave-de-upload> <SHA256-da-Play>
git add frontend/public/.well-known/assetlinks.json
git commit -m "assetlinks do app Android"
git push
```

Impressão digital é pública (não é a chave), pode ir para o GitHub. Depois do
deploy, confira: `https://meufinanmais.web.app/.well-known/assetlinks.json`.
Com o app de teste instalado, ele deve abrir **sem** a barra do Chrome.

### 8. Ficha da loja e formulários

- **Política de privacidade:** `https://meufinanmais.web.app/privacidade`
- **Exclusão de conta** (a Play pede um link): `https://meufinanmais.web.app/privacidade#direitos`
- **Público-alvo:** 18 anos ou mais (a política diz que o app não é para menores).
- **Anúncios:** não contém.
- **Segurança dos dados** (respostas que batem com o que o app faz):
  - Coleta: **Informações pessoais → Nome e Endereço de e-mail** (gerenciamento
    da conta) e **Informações financeiras → Outras informações financeiras**
    (os lançamentos que a pessoa registra; funcionalidade do app).
  - Compartilhamento com terceiros: **não** (Render, Neon, Gemini e Resend
    processam em nome do app; a Play não conta isso como compartilhamento).
  - Criptografia em trânsito: **sim** (HTTPS em tudo).
  - A pessoa pode pedir a exclusão: **sim** (Mais → Excluir conta, imediato).
  - Coleta obrigatória/opcional: nome e e-mail obrigatórios; lançamentos opcionais.
- **Capturas de tela:** a Play aceita PNG ou JPEG (mínimo 2, proporção até 2:1). Os prints de celular em `frontend/public/landing/*-mobile.webp` servem depois de convertidos para PNG.

### 9. Teste fechado → produção

Conta pessoal nova precisa de **12 testadores com o teste ativo por 14 dias
seguidos** antes de liberar a produção. Junte 12+ e-mails de Gmail (amigos,
colegas de curso), coloque na lista de testadores da faixa fechada e mande o
link de participação. Depois dos 14 dias, peça acesso à produção no Console.

## Atualizar o app depois

O conteúdo atualiza sozinho com o site. Só gere `.aab` novo se mudar nome,
ícone, cores ou o `twa-manifest.json`: aumente `appVersionCode`, rode
`bubblewrap update` e `bubblewrap build` e envie.
