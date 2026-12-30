# Meu Dia

App web pessoal, de usuário único, para tarefas, agenda, ganhos e gastos, desejos de compra, Bíblia, anotações, lembretes e um assistente com o Claude. Next.js, Supabase e PWA, no fuso America/Porto_Velho.

## Colocar para rodar

Você precisa de Node 20.9 ou mais novo.

### 1. Supabase

1. Crie um projeto **só para este app** em [supabase.com/dashboard](https://supabase.com/dashboard), região São Paulo. Não reaproveite o banco de outro sistema: o passo 4 desliga o cadastro do projeto inteiro.
2. Em **SQL Editor**, execute os arquivos de `supabase/migrations` em ordem, cada um uma única vez.
3. Em **Authentication > Users**, use **Add user** para criar o seu usuário com e-mail e senha.
4. Nas configurações de **Authentication**, desative a opção que permite novos cadastros.

### 2. Variáveis

Copie `.env.example` para `.env.local` e preencha com a URL e a chave *publishable* do projeto (**Settings > API Keys**). Gere o `LOCK_SECRET` com o comando que está no arquivo. O `.env.local` não vai para o Git.

#### Dividir o projeto com outro sistema

`scripts/banco-dividido.mjs` monta o app no esquema `meu_dia`, sem tocar em `public`, e só libera os dados para a sua conta. Não use a migração `uma_conta` nesse caso: ela bloquearia o cadastro do outro sistema. Depois:

1. No Supabase, em **Integrations > Data API > Settings**, acrescente `meu_dia` em **Exposed schemas**, sem tirar os outros.
2. Defina `NEXT_PUBLIC_SUPABASE_SCHEMA=meu_dia` e `APP_OWNER_ID` com o id da sua conta.

### 3. Conversa dentro do app (opcional)

Usa uma chave da API, paga por uso. Para usar a sua assinatura do Claude, pule para o passo 6.

1. Entre em [platform.claude.com](https://platform.claude.com). É uma conta separada do claude.ai e cobrada por uso.
2. Coloque créditos e defina um limite de gasto mensal.
3. Em **API Keys**, crie uma chave e cole no app, em **Mais > Conectar o Claude**. O app confere a chave e guarda cifrada com `LOCK_SECRET`. Se preferir, use a variável `ANTHROPIC_API_KEY`. Não envie a chave por mensagem.

O que você escreve, as fotos do chat e os dados que o Claude consulta para responder são enviados à Anthropic. O modelo usado (Claude Opus 5.6) exige retenção de 30 dias.

### 4. Rodar

```bash
npm install
npm run dev
```

Abra http://localhost:3000 e entre com o usuário criado.

### 5. Vercel e celular

1. Importe o projeto na Vercel e cadastre as variáveis do `.env.example`.
2. Abra o endereço publicado no celular.
3. Android (Chrome): menu > **Instalar app**. iPhone (Safari): **Compartilhar > Adicionar à Tela de Início**.

### 6. Conectar ao seu Claude

O app funciona como um conector (servidor MCP) em `/api/mcp`. Precisa estar publicado: o Claude não alcança `localhost`.

1. No Supabase, em **Authentication > URL Configuration**, coloque o endereço publicado do app em **Site URL**.
2. Em **Authentication > OAuth Server**, ative o servidor, defina **Authorization Path** como `/oauth/consent` e permita o registro dinâmico de aplicativos.
3. No app, em **Mais > Conectar o Claude**, toque em **Conectar meu Claude**. O Claude abre com o nome e o endereço preenchidos.
4. Confirme lá, toque em Conectar e autorize. A tela do app mostra o último uso.

**E-mails:** com o Gmail também conectado no Claude, peça "Atualize meus e-mails no Meu Dia". Ele lê a caixa de entrada e grava aqui só os resumos (`guardar_emails`). O app não tem acesso ao Gmail.

A tela de autorização só aceita pedidos de `claude.ai` e `claude.com`. O bloqueio por Face ID ou senha não vale para o Claude depois de autorizado.

## Segurança

- **Login:** e-mail e senha a cada 90 dias.
- **Bloqueio:** vem desligado. Ligue em **Mais > Configurações**, em cada aparelho, para o app pedir Face ID, digital ou senha após 5 minutos sem uso ou ao ser reaberto.
- **Sem internet:** as telas guardadas ficam no navegador do aparelho, sem criptografia própria. Com o bloqueio ligado, o app só as mostra depois da biometria ou da senha. Todas são apagadas ao sair da conta. Para conferir a senha sem internet, guarda um código derivado dela (PBKDF2), nunca a senha.
- **Biometria:** com o bloqueio ligado, ative em **Mais > Configurações**, uma vez em cada aparelho. Ela vale só para o endereço em que foi cadastrada e exige HTTPS (ou `localhost`).

Os dois prazos ficam em `src/lib/lock-config.ts`.

- **Desejo pelo link:** ao colar o link da loja, o app busca nome, preço e foto (`src/lib/product.ts`). Lojas que barram robôs só rendem o nome; no computador, o botão "Guardar no Meu Dia", no fim da tela Desejos, vai para a barra de favoritos e lê a página pelo próprio navegador.
- **Olho mágico:** em Hoje, Dinheiro e Desejos, os valores ficam escondidos até você tocar no olho. Após 5 minutos parado ou ao reabrir o app, escondem de novo. É só visual: o valor continua na página.

- **Gastos automáticos:** a chave usada pelo iPhone só cria lançamentos, não lê nada. O banco guarda apenas o SHA-256 dela, e o texto dos avisos ignorados não é guardado.

## Gastos automáticos

O app Atalhos do iPhone manda o texto do aviso do banco para `/api/captura`, e o app lança o gasto. Precisa estar publicado. O passo a passo e a chave ficam em **Dinheiro > Lançar sozinho pela notificação do banco**.

- Por e-mail, SMS ou notificação do banco: `POST` em JSON com `chave` e `texto` (e, se quiser, `titulo` e `app`). De texto comprido, fica só o trecho da compra. O gatilho de notificação existe a partir do iOS 27 e há relatos de falha com apps de banco.
- Por aproximação: `chave`, `loja` e `valor`, com o gatilho Transação.
- `src/lib/notices.ts` tem as regras de leitura. Se um aviso do seu banco não for entendido, inclua o texto em `tests/notices.test.ts` e ajuste.
- O banco avisa só o valor total. Compra parcelada se divide em **Editar > Parcelas**: vira um gasto por mês, com `(3/10)` no fim do nome (`src/lib/installments.ts`).
- Valor igual a um gasto do mesmo dia ou a uma conta em aberto fica para conferir, para não lançar duas vezes.

## Mensagens, lembretes e música

- `src/data/apoio.ts`: frases da tela **Hoje**, separadas por situação (dia andando, tarefa parada, fim do dia, tudo feito), e dos lembretes. O aparelho lembra as que já saíram: uma frase só volta depois de todas as outras da mesma lista.
- Na hora do lembrete, um aviso aparece em qualquer tela e volta no intervalo escolhido (10 minutos, de início) até ser marcado.
- Em **Mais > Notificações** ficam o som, o intervalo, o horário de silêncio, os tipos de aviso e as suas próprias frases. Com o app fechado, o aviso chega pelo envio descrito abaixo.
- **Música** troca entre Spotify, YouTube e rádios no botão do topo. O Spotify conectado mostra início com capas, playlists, álbuns, curtidas, recentes e busca, e o tocador tem tempo, aleatório e repetir. O YouTube toca links guardados. Os formatos de link estão em `src/lib/music.ts`.
- **Vídeo do YouTube** minimiza numa janelinha que pode ser arrastada para qualquer canto e não recomeça ao trocar de tela. Tocar com a tela desligada e sem anúncio só existe no app do YouTube, com Premium.
- **Rádios** (em Música) toca rádios ao vivo do catálogo aberto Radio Browser. O Radio Garden não permite abrir o globo dentro de outro app. As favoritas ficam no aparelho.
- **Notícias** junta os sites de Vilhena e região (lista em `src/lib/news.ts`), separa por assunto pelas palavras do título e tira repetidas. O sininho da tela Hoje conta as que chegaram desde a última visita.
- **Dólar e Bitcoin** (em Dinheiro) mostra preço, gráfico de até 90 dias e um guia para começar. Preços da AwesomeAPI, com Banco Central e CoinGecko de reserva. A lista de onde comprar e as regras de imposto são de dezembro de 2026 e precisam de revisão de tempos em tempos.

### Avisos com o app fechado

O banco chama `/api/avisos` a cada minuto (`pg_cron` e `pg_net`), e o app manda a notificação para os aparelhos que liberaram. Cada item chama na hora e mais duas vezes, e nunca repete o mesmo aviso. O despertador também chama, até no horário de silêncio.

1. Rode a migração `avisos_push` e, com o app já publicado, `DATABASE_URL="..." SITE_URL="https://SEU-APP" node scripts/avisos.mjs` (precisa de `npm i --no-save pg`).
2. No celular, abra **Mais > Notificações** e toque em **Liberar notificações**. No iPhone, só funciona no app instalado na Tela de Início.

As chaves ficam na tabela `push_config`, fora do alcance do app e do navegador.

### Avisos sem internet

Notificação da web não chega em celular sem conexão: ela espera até 4 horas e aparece quando a internet volta. Para avisar mesmo offline, **Mais > Notificações > Avisos sem internet** gera um endereço que o app Calendário do iPhone assina (`/api/calendario/CHAVE.ics`). Ao assinar, deixe **Remover Alertas** desligado. O endereço só mostra títulos e horários, e pode ser trocado ou desligado. O formato está em `src/lib/ics.ts`.

### Conectar o Spotify

Precisa de conta Premium. A tela **Mais > Música** mostra os passos e o endereço de retorno.

1. No [painel do Spotify](https://developer.spotify.com/dashboard), toque em **Create app** e cole o endereço de retorno em **Redirect URI**.
2. Copie o **Client ID** para a tela Música e autorize. O Client Secret não é usado.
3. Ao publicar o app, inclua também o endereço de retorno publicado (`https://SEU-APP/api/spotify/volta`).

O acesso é renovado sozinho a cada hora. A autorização vale 180 dias, prazo do Spotify que a renovação não aumenta: perto do fim, a tela Música abre o login de novo. Os códigos de acesso ficam cifrados no banco com o `LOCK_SECRET`: se ele mudar, conecte de novo. Sem conectar, os links do Spotify tocam no tocador dele, que pode liberar só um trecho.

### Conectar o YouTube

Mostra playlists, curtidos e inscrições da conta, só para leitura, e busca vídeos, playlists e canais. O YouTube libera 100 buscas por dia. Sem conectar, o YouTube toca por link. A tela **Mais > Música > YouTube** tem os passos e o endereço de retorno.

1. No [Google Cloud](https://console.cloud.google.com/projectcreate), crie um projeto e ative a **YouTube Data API v3**.
2. Configure a tela de login com o público **Pessoal**. Com **Externo**, publique o aplicativo: em teste, o Google encerra o acesso em 7 dias.
3. Crie um cliente do tipo **Aplicativo da Web** com o endereço de retorno (`https://SEU-APP/api/youtube/volta`) e copie o ID e a chave secreta para a tela Música.

A chave e os acessos ficam cifrados no banco com o `LOCK_SECRET`. O Google encerra o acesso depois de seis meses sem uso ou se a permissão for retirada. Histórico e Assistir mais tarde não são liberados pelo YouTube: a aba Histórico mostra o que tocou pelo app. O ponto em que cada vídeo parou fica no banco (`video_history`), para continuar em outro aparelho. O vídeo precisa ficar visível e para com o app fechado.

## Leitura

Na Bíblia, **Página e letra** muda a cor da página, a fonte e o tamanho. De início, página amarela e Arial. A escolha fica no aparelho e vale também para a palavra do dia. As cores estão no fim de `src/app/globals.css`; as opções, em `src/lib/reading-look.ts`.

## Já fez?

Passada a hora, o app pergunta **Já fez?**: *Feita*, *Esqueci* ou *Outra opção*. Em *Esqueci*, o lembrete para de cobrar no dia, a tarefa vai para amanhã e conta quantas vezes foi esquecida, e a leitura continua no plano. Dá para desfazer. As regras estão em `src/lib/answers.ts` e em `answerEntry`.

## Despertador

Em **Mais > Despertador** (ou no cartão da tela Hoje) fica **Meu sono**, com a hora de dormir e a de acordar, e os outros horários. Tarefas, lembretes e compromissos com horário também podem tocar em tela cheia.

- O de acordar só desliga depois de 4 contas certas. Recarregar o app não escapa: volta a tocar por até 3 horas. Fechar o app de vez, porém, silencia.
- Com o app fechado ou a tela bloqueada, chega só um aviso, sem o toque longo nem as contas. O **modo cabeceira** mantém a tela acesa e escura à noite. Deixe também o alarme do próprio celular como reserva.
- `src/lib/ring.ts` tem as regras de quando tocar e as contas; `src/lib/sound.ts`, os sons, gerados no aparelho.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Ambiente de desenvolvimento |
| `npm test` | Testa datas, recorrência, leitura, finanças, bloqueio e segurança do banco (Postgres local, sem tocar no Supabase) |
| `npm run lint` | Verifica o código |
| `npm run build` | Gera a versão de produção |

## Como está organizado

- `supabase/migrations`: esquema do banco, com RLS em todas as tabelas
- `src/app/(app)`: telas que exigem login
- `src/lib/actions`: gravações no servidor
- `src/lib/assistant`: instruções do Claude, o que ele pode fazer no app e o servidor MCP
- `src/lib/routine.ts`: horários sugeridos para refeições e leitura
- `src/lib/water.ts`: meta de água e horários dos copos (35 ml por quilo, para adultos saudáveis)
- `src/lib/games.ts` e `src/components/games`: Genius, Senha, Luzes e 2048; recordes ficam no aparelho
- `src/lib/push.ts` e `src/app/api/avisos`: avisos com o app fechado
- `vercel.json`: roda o app em São Paulo, perto do banco
- `src/lib/finance.ts`: contas e dicas da tela de gastos
- `src/data/temas.ts`: palavras-chave da busca na Bíblia e os versículos que abrem cada uma
- `src/lib/period.ts` e `src/lib/moves.ts`: dia, semana, mês e ano, busca de lançamentos e valores de exemplo
- `src/lib/holidays.ts`: feriados nacionais, de Rondônia e de Vilhena, e datas comemorativas
- `src/lib/offline` e `public/sw.js`: telas guardadas, fila de envio e desbloqueio sem internet
- `src/lib/wishes.ts`: contas da tela de desejos
- `src/data/biblia`: texto da Bíblia, um arquivo por livro
- `src/lib/schemas.ts`: validação dos dados
- `src/lib/recurrence.ts` e `src/lib/dates.ts`: repetição dos lembretes e fuso horário
- `src/proxy.ts`: renova a sessão e protege as rotas

Nada é apagado em definitivo: o usuário do app não tem permissão de `DELETE`, só arquiva.

As fotos são reduzidas no aparelho e salvas em base64 na tabela `photos`. Elas ocupam espaço do banco, então acompanhe o uso no painel do Supabase.

## Sem internet

Funciona no app publicado ou com `npm run build` e `npm start`; em `npm run dev`, não.

- **Abre:** as telas principais, as folhas do caderno e a leitura do dia, na última versão guardada. Outros capítulos da Bíblia só se já tiverem sido abertos direto no aparelho.
- **Salva:** marcar, criar, editar e arquivar. As alterações ficam em uma fila no aparelho e são enviadas em ordem quando a internet volta. Se o mesmo item foi mudado em outro lugar, vale o que for enviado por último.
- **Precisa de internet:** conversa com o Claude, criar ou arquivar plano de leitura, montar rotina e configurações.

Ao criar uma ação nova, use `act(...)` e registre em `src/lib/offline/registry.ts`.

## Abertura e palavra do dia

Ao abrir o app, o ícone se monta e dá lugar à tela Hoje. No primeiro uso de cada dia, a palavra do dia aparece sozinha, uma vez só: versículo, explicação, uma ideia prática e os botões para ler na Bíblia, anotar no caderno e começar o dia. Para rever, toque em Palavra do dia na tela Hoje ou na Bíblia.

- `src/data/palavras.ts`: as 92 passagens, com tema e explicação. As explicações foram escritas pelo Claude; edite ou acrescente à vontade. Depois da última, a lista recomeça.
- O versículo vem sempre de `src/data/biblia`, e `npm test` confere se todas as passagens existem.
- `src/components/intro.tsx` e `public/icons/abertura`: a animação e as peças recortadas do ícone.

## Bíblia

O texto é a **Bíblia Livre**, © 2018 Diego Santos, Mario Sérgio e Marco Teles, licença [CC BY 3.0 BR](https://creativecommons.org/licenses/by/3.0/br/). A licença permite o uso com crédito, por isso não retire o crédito que aparece na tela.

No alto da Bíblia e de cada capítulo dá para ir direto por livro, capítulo e versículo. **Marca-página** e **Escrever** ficam em uma folha do caderno que é sempre a mesma para cada capítulo (`pageNoteId`, em `src/lib/bible.ts`), por isso não precisam de tabela própria. **Marca-texto** pinta o versículo. Os três também estão na palavra do dia, e tudo aparece em Bíblia, Marcados.

O botão **Falar** escreve o que a pessoa diz, na Bíblia, na palavra do dia e no caderno. Quem ouve é o navegador (Web Speech API): o som vai para o serviço dele, não para o app. O Opera tem esse recurso só no nome, então no computador o próprio app transcreve, com o modelo aberto Whisper rodando no navegador (`src/lib/speech-worker.ts`): baixa uns 300 MB na primeira vez, é grátis e o áudio não sai do aparelho. No iPhone o modelo não cabe; se o navegador não ouvir, o app ensina a usar o microfone do teclado.

O texto já vem no projeto. Para gerar de novo, baixe `porbr2018_usfm.zip` em [ebible.org](https://ebible.org/details.php?id=porbr2018), extraia e rode `node scripts/importar-biblia.mjs <pasta>`.

## Fases

Feito: login e bloqueio, Hoje, Tarefas, Agenda, Ganhos e gastos, Desejos, Bíblia, Rotina, Modo foco, Anotações, Lembretes, Despertador, Notificações, Listas, Onde guardei, fotos, conversa com o Claude, conector MCP e uso sem internet.

Falta:

- WhatsApp e disparo automático dos lembretes
- Mensagens e áudio
- Vilhena
