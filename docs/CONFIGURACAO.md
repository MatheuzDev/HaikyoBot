# ⚙️ Configuração detalhada

Bot WhatsApp em Node.js 22 + Baileys 7.3, com menus estilizados, comandos de grupo, revelação de visualização única, figurinhas e IA multimodelo.

## Requisitos

- Node.js 22+
- ffmpeg e yt-dlp (necessários para os comandos de media)
- Chaves de API próprias para os fornecedores que pretendes ativar

## Instalação

```bash
npm install
cp .env.example .env
# Preenche apenas as chaves que vais usar
npm start
```

Na primeira execução, o terminal apresenta o código de ligação do WhatsApp. A sessão fica em `sessao/` e os dados locais em `dados/`.

## Configuração das APIs

### UnoRouter

Define `UNOROUTER_API_KEY`. O bot consulta `GET https://api.unorouter.com/v1/models` com essa chave e escolhe um modelo real que corresponda à família solicitada. Não há IDs de modelos inventados ou fixos no código.

Comandos: `/nemotron`, `/mistral`, `/muse`, `/luna`, `/claude`, `/claudecode`, `/gpt`, `/minimax`, `/qwen`, `/hy4`, `/kimi`, `/deepseek`.

Se a chave não listar um modelo da família, o bot informa que ele não está disponível. A seleção pode variar conforme o catálogo, as permissões e o saldo/limites da conta UnoRouter.

Documentação: https://unorouter.com/pt-BR/docs/platform/quickstart e https://unorouter.com/pt-BR/docs/platform/platform-api

### Google Gemini

Define `GEMINI_API_KEY`. O bot consulta a lista de modelos Gemini e seleciona um que anuncie suporte a `generateContent`. Opcionalmente, define `GEMINI_TEXT_MODEL` para fixar um modelo de texto que exista na tua conta e suporte esse método. Para análise de imagens, define também `GEMINI_VISION_MODEL` com um modelo cuja documentação confirme entrada visual; o bot valida se o modelo aparece na tua lista e suporta `generateContent`.

`/gemini pergunta` também pode analisar uma imagem anexada à mensagem ou citada, se o modelo selecionado aceitar entrada de imagem.

Documentação: https://ai.google.dev/gemini-api/docs

### Cloudflare Workers AI

Define `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID`.

- `CLOUDFLARE_TEXT_MODEL` é obrigatório para `/cloudflare`; coloca o ID exato de um modelo de geração de texto do catálogo da tua conta.
- `CLOUDFLARE_IMAGE_MODEL` pode ser definido para um modelo de geração de imagens disponível. O exemplo usa `@cf/black-forest-labs/flux-1-schnell`.
- `/imagem descrição` envia o resultado de imagem para o WhatsApp.

Consulta o catálogo e os formatos de entrada/saída antes de trocar o ID: https://developers.cloudflare.com/workers-ai/models/

## Aluguer do bot (Pix)

`/alugar` mostra os planos definidos em `PLANOS` (`config.js`) com botões para escolher. O plano `gratis` confirma logo o acesso; os pagos geram um código Pix "copia e cola" verdadeiro (padrão EMV do Banco Central, com CRC), a partir de `PIX_CHAVE`, `PIX_NOME` e `PIX_CIDADE` no `.env`. O bot **não confirma pagamentos sozinho** — o Baileys não tem acesso ao teu banco — por isso a ativação do plano continua a ser manual, depois de receberes o comprovativo.

## Cartazes de boas-vindas e saída

`/setbv1` e `/setbv2` (respondendo a uma imagem) guardam dois fundos para o cartaz de entrada; `/setsaiu1` e `/setsaiu2` fazem o mesmo para a saída. Sem fundo definido, o bot usa um gradiente do tema. O nome, a foto de perfil e o número de membro são escritos na própria imagem. `/adeus1` e `/adeus2` testam o cartaz de saída sem ninguém sair: `/adeus1` escreve o texto na imagem; `/adeus2` manda a imagem com o texto na legenda (copiável).

## Experiência WhatsApp

Os comandos de IA usam `sendPresenceUpdate('composing')` durante a chamada e `paused` ao terminar. A mensagem temporária de estado é removida depois do resultado. O bot não afirma que está a raciocinar depois de a chamada terminar.

O histórico de conversa de cada utilizador/chat fica em memória (últimas 12 mensagens) e é perdido ao reiniciar o processo.

## Comandos principais

- `/menu`, `/listacmd`, `/ping`, `/info`, `/criador`
- `/tema vermelho|azul|verde|roxo|rosa|preto|branco|amarelo|ciano`
- `/revelar` e `/revelar dm`
- `/sticker` ou `/spack` (marca imagem/vídeo), `/toimg`
- `/imagem <descrição>`
- Comandos de IA listados acima
- `/cloudflare <pergunta>`
- Comandos de grupo e administração conforme permissões existentes

O botão `Hɑɪƙყø 乂 site Offc` aponta para https://haikyo-bot-site-dev.vercel.app.

## Limitações conhecidas e segurança

- `/tema` muda a cor/identidade visual das respostas do bot por conversa. A API Baileys não oferece uma operação oficial para alterar remotamente o tema nativo ou o papel de parede do WhatsApp do utilizador/grupo. Por isso, o bot não finge mudar a interface do WhatsApp.
- A geração de imagens depende de um modelo Cloudflare disponível, permissões, créditos e do formato de resposta desse modelo.
- O bot não instala código JavaScript arbitrário no próprio `index.js`. Um comando que se auto-edita (`addcase2`) seria um vetor de execução de código e pode corromper a instalação.
- O comando `fakemsg` não foi integrado: editar/apagar mensagens de terceiros para as fazer parecer escritas por outra pessoa não é uma capacidade legítima/fiável da API Baileys.
- Conteúdo adulto foi retirado do menu e do despacho.
- O projeto não contém chaves API. Nunca publiques o teu `.env` nem coloques tokens diretamente no código.

## Estrutura

```text
index.js
config.js
.env.example
visual.js
estilo.js
menus.js
estado.js
comandos/
  ia.js
  auto.js
  revelar.js
  antidelete.js
  extras.js
  media.js
```

## Atalhos

Usa `/atalhos` no WhatsApp para ver os nomes curtos (ex.: `/lmin` = `/logominimalist`).

## Comandos adicionados

- **Proteções** (`comandos/protecoes.js`): membros, definições do grupo, conteúdo, spam, mensagens editadas e chamadas. O bot precisa de ser admin. `antiall` não liga as novas (algumas expulsam membros): ativa uma a uma.
- `antifake 258,55` define os indicativos permitidos (padrão: 258, 244, 351, 55).
- Os filtros de conteúdo (`antiporn`, `antigore`, `antiscam`...) analisam texto e nomes de ficheiros, não o interior das imagens. `antiprivacy` apaga números de telefone e contactos. `antibot` só deteta os bots que usam IDs `BAE5`.
- **Figurinhas** (`comandos/figurinhas.js`): `ttp`, `attp1`–`attp15`, `brat`, `qc`, `take`, `rgtake`, `togif`, `figu_*`.
- **Utilidades** (`comandos/utilidades.js`): pesquisas, `clima`, `apk`, `mega`, `mediafire`, `drive`, `pdf`, `tourl`, `zip`, `entrar`, `atualizar`.
- O texto nas figurinhas precisa de fontes no servidor (`fonts-dejavu-core`, já no Dockerfile).
