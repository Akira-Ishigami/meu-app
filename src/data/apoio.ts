// Frases que o app usa conforme o momento. {nome} vira o primeiro nome e {tarefa}, o que está parado.
// Edite ou acrescente à vontade: cada uma só volta depois que todas as outras da mesma lista apareceram.
export const FRASES = {
  /** À noite, com coisa por fazer. */
  calma: [
    "Fica tranquilo, {nome}. Tem dias que não conseguimos fazer tudo o que planejamos.",
    "O que não deu hoje não sumiu, {nome}. Só mudou de dia.",
    "Você fez o que deu com o dia que teve. Isso conta.",
    "Dia cheio cansa mesmo. Escolha uma coisa para amanhã e deixe o resto dormir.",
    "Descansar também é parte do plano, {nome}.",
    "Nem todo dia rende igual, e tudo bem.",
    "Ficou coisa na lista? Ficou. Amanhã você olha para ela com a cabeça fresca.",
    "Ninguém zera a vida em um dia só, {nome}.",
    "Pense em uma coisa que deu certo hoje. Provavelmente teve mais de uma.",
    "O dia acabou, a cobrança também pode acabar.",
    "Dormir bem hoje já é adiantar o serviço de amanhã.",
    "Hoje foi um dia, {nome}, não a prova final.",
    "A lista espera. O corpo, nem sempre. Cuide dele primeiro.",
    "Tem semana que é de plantar. Parece que nada andou, mas andou.",
    "Se o dia saiu do trilho, amanhã tem outro trem.",
    "Pode fechar o dia em paz, {nome}. O importante continua anotado aqui.",
  ],
  /** Tarefa parada há dias. */
  parada: [
    "{nome}, \"{tarefa}\" já está criando raiz aqui. Dez minutos resolvem o começo.",
    "\"{tarefa}\" mandou lembranças, {nome}.",
    "Pensar em \"{tarefa}\" já deve ter cansado mais do que fazer.",
    "Se \"{tarefa}\" não importa mais, arquive sem culpa. Se importa, hoje é um bom dia.",
    "Comece \"{tarefa}\" mal feito mesmo. Depois você melhora.",
    "\"{tarefa}\" já virou parte da decoração, {nome}.",
    "Qual é o primeiro passo de \"{tarefa}\"? Faça só esse.",
    "Imagine riscar \"{tarefa}\" ainda hoje. Bom, né?",
    "\"{tarefa}\" não morde, {nome}. Já conferi.",
    "O que está travando \"{tarefa}\"? Às vezes é só uma ligação ou uma mensagem.",
    "Faz um trato comigo, {nome}: \"{tarefa}\" primeiro, o resto depois.",
    "\"{tarefa}\" está há tanto tempo aqui que já podia pagar aluguel.",
    "Dá para dividir \"{tarefa}\" em duas partes menores? Comece pela mais fácil.",
    "O melhor dia para \"{tarefa}\" foi outro. O segundo melhor é hoje.",
  ],
  /** O dia andou e nada foi marcado. */
  parado: [
    "A lista está intacta, {nome}. Linda, mas intacta.",
    "Escolha a menor de todas e faça agora. O resto fica mais leve.",
    "Vontade costuma chegar depois que a gente começa.",
    "O dia já andou, {nome}. Ainda dá tempo de andar junto.",
    "Só uma. Ninguém está pedindo as outras agora.",
    "Aquele vídeo pode esperar cinco minutos, {nome}. A lista já esperou mais.",
    "Fez alguma coisa e esqueceu de marcar? Marque, você merece o crédito.",
    "Dois minutos agora economizam meia hora de peso na consciência.",
    "Se tudo parece grande, corte um pedaço e faça só ele.",
    "Olhar para a lista não conta como exercício, {nome}.",
    "Coloque uma música, abra o modo foco e veja até onde vai.",
    "Não precisa estar com vontade. Precisa só levantar, {nome}.",
    "Comece pelo que mais incomoda. O resto do dia agradece.",
    "Amanhã é um lugar muito cheio. Que tal usar o hoje?",
    "Uma coisa feita vale mais do que dez planejadas.",
  ],
  /** Já fez parte. */
  andando: [
    "Está andando, {nome}. Uma de cada vez.",
    "Bom ritmo. Aproveite o embalo.",
    "O mais difícil era começar, e isso já foi.",
    "Olha você resolvendo as coisas, {nome}.",
    "Menos uma na cabeça, menos uma na lista.",
    "Esse riscado aí dá gosto de ver.",
    "Constância ganha de pressa, {nome}.",
    "Já valeu o dia. O que vier agora é lucro.",
    "Respire, tome uma água e escolha a próxima.",
    "Você está mais perto do fim do que do começo de adiar.",
    "Continue assim e a noite vai ser leve.",
    "Seu eu de amanhã já está agradecendo, {nome}.",
    "Passo pequeno também é passo.",
    "Uma feita puxa a outra. Qual é a próxima?",
  ],
  /** Tudo feito. */
  tudo: [
    "Tudo feito, {nome}. Pode se orgulhar do dia.",
    "Lista zerada. Agora o descanso é sem culpa nenhuma.",
    "Missão cumprida, {nome}.",
    "Nada pendente. Que silêncio bom.",
    "Hoje você deu conta. Guarde essa sensação.",
    "Fechou tudo, {nome}. Vá fazer algo de que você gosta.",
    "Dia bem vivido e bem resolvido.",
    "Se alguém perguntar, diga que hoje você foi impecável.",
    "Acabou. E acabou bem, {nome}.",
    "Zerou. O sofá é seu por direito.",
  ],
  /** Quando a pessoa toca em "Depois" várias vezes. */
  adiou: [
    "\"{tarefa}\" deu a volta e apareceu de novo. Que tal só 10 minutos?",
    "Depois é um lugar cheio, {nome}. \"{tarefa}\" cabe no agora?",
    "O botão Depois está cansado, {nome}. Tente o Focar nisto.",
    "Se nenhuma agrada, comece pela mais curta.",
    "Embaralhar a lista não diminui a lista, {nome}.",
    "Olha quem voltou: \"{tarefa}\".",
    "Escolha uma sem pensar muito. Qualquer uma serve.",
    "\"{tarefa}\" e você, frente a frente outra vez.",
    "Está sem energia? Então descanse 10 minutos de verdade e volte.",
    "Faça a que você menos quer. As outras vão parecer fáceis.",
  ],
  /** Título do aviso quando chega a hora do lembrete. */
  hora: [
    "{nome}, está na hora", "Chegou a hora, {nome}", "Passando para lembrar", "Olha o horário, {nome}", "É agora, {nome}",
    "Você pediu para lembrar", "Psiu, {nome}", "Um lembrete seu",
  ],
  /** Título quando o lembrete insiste. */
  insiste: [
    "Ainda dá tempo, {nome}", "Voltei, como combinado", "E aí, {nome}, já fez?", "Só confirmando", "Não esqueci, {nome}",
    "Continua esperando você", "Se já fez, é só marcar", "Mais uma chance, {nome}", "Um empurrãozinho, {nome}", "Ainda por aqui",
  ],
  /** Resposta ao toque em "Hoje não". */
  hoje_nao: [
    "Tudo bem. Tem dia que não dá mesmo.", "Sem problema, {nome}. Fica para a próxima.", "Certo, hoje eu não insisto mais nisso.",
    "Combinado. Cuide do que é mais importante agora.", "Entendido, {nome}. Um dia não estraga o caminho.", "Tranquilo. Amanhã é outra conversa.",
  ],
};
export type Mood = keyof typeof FRASES;
