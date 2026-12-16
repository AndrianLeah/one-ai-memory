/** Brazilian Portuguese texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupPt: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "Configuração · One AI Memory",
  "setup.top.duration": "Configuração · cerca de 3 minutos",
  "setup.top.language": "Idioma da interface",
  "setup.newTab": "(abre em uma nova aba)",
  "setup.eyebrow": "Passo {n} de 4",

  // ---- the rail on the left
  "setup.rail.title": "Configuração",
  "setup.rail.lede": "Quatro passos, nada para instalar no seu computador.",
  "setup.rail.steps": "Passos da configuração",
  "setup.rail.done": "(concluído)",
  "setup.rail.note": "Você só precisa de uma conta do GitHub. Se parar no meio, da próxima vez continua daqui.",
  "setup.step1.name": "Conectar o GitHub",
  "setup.step1.sub": "Um clique, no GitHub",
  "setup.step1.subDone": "App “{name}” criado",
  "setup.step2.name": "Criar a memória",
  "setup.step2.sub": "Um repositório privado seu",
  "setup.step2.subDone": "{repo} · 4 arquivos iniciais",
  "setup.step3.name": "Apresente-se",
  "setup.step3.sub": "Quem você é, regras para todos",
  "setup.step4.name": "Conectar seus assistentes",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "O pedido ao GitHub expirou: tente de novo.",
  "setup.notice.failed": "Algo deu errado na conversa com o GitHub: tente de novo.",
  "setup.notice.denied": "A conta do GitHub com a qual você entrou não é a permitida: saia do GitHub e entre como “{login}”.",
  "setup.notice.deniedAny": "A conta do GitHub com a qual você entrou não tem permissão para configurar esta memória.",
  "setup.notice.signinExpired": "O login expirou ou foi iniciado em outra aba: tente de novo.",
  "setup.notice.cancelled": "Você cancelou o login no GitHub.",
  "setup.notice.dismiss": "Fechar este aviso",

  // ---- step 1: GitHub
  "setup.github.title": "Conectar o GitHub",
  "setup.github.lede":
    "Com um clique, vou criar um app privado do GitHub que é só seu. O One AI Memory o usa para ler e escrever sua memória e para reconhecer você quando entra.",
  "setup.github.boxTitle": "Um clique no GitHub",
  "setup.github.boxText": "Levo você ao GitHub com tudo preenchido: aperte “Create GitHub App” e você volta direto para cá.",
  "setup.github.nameHint": "Todo app do GitHub precisa de um nome próprio: se o GitHub disser que o nome já está em uso, é só mudá-lo lá. Qualquer nome serve.",
  "setup.github.create": "Criar o app no GitHub",
  "setup.github.preparing": "Preparando o formulário do GitHub…",
  "setup.github.canDoTitle": "O que o app poderá fazer",
  "setup.github.canDoText":
    "Ler e escrever só o repositório que você escolher no passo 2, e reconhecer sua conta quando você entra. Sem senhas para copiar, sem tokens que expiram.",
  "setup.github.owner": "Você vai entrar com a conta do GitHub “{login}”, a que você indicou ao fazer o deploy.",
  "setup.github.memoryLang": "Sua memória será escrita em português, nomes de arquivo incluídos. Para outro idioma, troque lá em cima antes de continuar.",
  "setup.owner.title": "Falta seu nome de usuário do GitHub",
  "setup.owner.text": "Só a conta do GitHub indicada no deploy pode configurar a memória, mas este Worker ainda não a conhece. Veja como adicioná-la:",
  "setup.owner.step1": "No painel da Cloudflare, abra Workers & Pages e depois este Worker.",
  "setup.owner.step2": "Vá em Settings → Variables and secrets e adicione a variável {name} com seu nome de usuário do GitHub.",
  "setup.owner.step3": "Aperte Deploy para aplicar a mudança e volte para cá.",
  "setup.owner.recheck": "Pronto, verificar de novo",
  "setup.wrongAccount.title": "O app foi parar na conta errada",
  "setup.wrongAccount.where": "O GitHub o criou na conta “{account}”.",
  "setup.wrongAccount.text": "Exclua-o, saia do GitHub, entre como “{login}” e tente de novo abaixo.",
  "setup.wrongAccount.textAny": "Exclua-o, saia do GitHub, entre com a conta certa e tente de novo abaixo.",
  "setup.wrongAccount.delete": "Excluir o app criado por engano",
  "setup.appGone.title": "O app do GitHub não funciona mais",
  "setup.appGone.text": "O app que você criou antes foi excluído ou sua chave foi revogada. Crie-o de novo com o botão abaixo.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Entrar com o GitHub",
  "setup.signin.lede": "Seu app do GitHub está pronto. Agora entre, para eu saber que é você e poder preparar sua memória.",
  "setup.signin.boxTitle": "Mais um clique no GitHub",
  "setup.signin.boxText": "Entre como “{login}” e autorize o app que você acabou de criar: você volta direto para cá.",
  "setup.signin.boxTextAny": "Entre com sua conta do GitHub e autorize o app que você acabou de criar: você volta direto para cá.",
  "setup.signin.button": "Entrar com o GitHub para continuar",

  // ---- step 2: the memory repository
  "setup.repo.title": "Onde sua memória fica",
  "setup.repo.lede": "Sua memória é uma pasta de notas em um repositório privado do GitHub. É sua: abra, baixe ou exclua quando quiser.",
  "setup.repo.openGithub": "Abrir o GitHub",
  "setup.repo.doneTag": "Pronto",
  "setup.repo.create.title": "Criar o repositório",
  "setup.repo.create.hint":
    "O GitHub abre com o nome e a visibilidade já preenchidos: aperte “Create repository”. Já tem um repositório privado para a memória? Pule para o passo 2.",
  "setup.repo.create.done": "{name} · privado",
  "setup.repo.install.title": "Dar acesso ao app",
  "setup.repo.install.hint":
    "No GitHub, escolha “Only select repositories”, marque o repositório da memória e, se você usou o botão Deploy, a sua cópia do projeto (one-ai-memory) para poder atualizar com um clique; depois aperte “Install”.",
  "setup.repo.whatTitle": "O que vou colocar nele",
  "setup.repo.whatText":
    "Quatro arquivos iniciais: quem você é e suas regras, as propostas dos assistentes, as lições aprendidas e um modelo para projetos. Altere-os quando quiser.",
  "setup.repo.auto": "Assim que você voltar do GitHub, eu continuo.",
  "setup.repo.recheck": "Verificar de novo",
  "setup.repo.public.title": "A memória precisa ser privada",
  "setup.repo.public.text.one": "O app vê {n} repositório, mas ele é público: sua memória não pode ficar onde qualquer pessoa possa lê-la.",
  "setup.repo.public.text.other": "O app vê {n} repositórios, mas todos são públicos: sua memória não pode ficar onde qualquer pessoa possa lê-la.",
  "setup.repo.public.fix":
    "Torne o repositório privado no GitHub (Settings → General → Danger Zone → Change visibility → Private), ou {create} e dê ao app acesso só a esse. Depois aperte “Verificar de novo”.",
  "setup.repo.public.create": "crie um novo privado",
  "setup.repo.noRepo.title": "Nenhum repositório selecionado",
  "setup.repo.noRepo.text":
    "Você instalou o app sem dar acesso a nenhum repositório. Abra o GitHub de novo, escolha “Only select repositories” e marque o repositório da memória e, se você usou o botão Deploy, a sua cópia do projeto (one-ai-memory), para atualizar com um clique.",
  "setup.repo.allRepos.title": "O app vê todos os seus repositórios",
  "setup.repo.allRepos.text":
    "Você instalou o app com “All repositories”. Por segurança, ele deveria ver só o repositório da memória e, se você usou o botão Deploy, a sua cópia do projeto. Veja como:",
  "setup.repo.allRepos.step1": "{open} no GitHub.",
  "setup.repo.allRepos.open": "Abra as configurações do app",
  "setup.repo.allRepos.step2":
    "Escolha “Only select repositories” e marque o repositório da memória e, se você usou o botão Deploy, a sua cópia do projeto (one-ai-memory), para atualizar com um clique.",
  "setup.repo.allRepos.step3": "Aperte “Save”, volte para cá e aperte “Verificar de novo”.",
  "setup.repo.wrongInstall.title": "App instalado na conta errada",
  "setup.repo.wrongInstall.text": "O app foi instalado em uma conta que não é “{login}”. Abra o GitHub de novo e instale-o na sua conta pessoal, escolhendo o repositório da memória.",
  "setup.repo.wrongInstall.textAny": "O app foi instalado em uma conta que não é a sua. Abra o GitHub de novo e instale-o na sua conta pessoal, escolhendo o repositório da memória.",
  "setup.repo.checkFailed.title": "O GitHub não respondeu",
  "setup.repo.checkFailed.text":
    "Não consegui verificar todos os repositórios que o app vê, então ainda não escolhi a memória: um deles pode ser a sua cópia do projeto. Aperte “Verificar de novo” daqui a pouco.",
  "setup.repo.tooMany.title": "O app vê repositórios demais",
  "setup.repo.tooMany.text":
    "Olho no máximo 8 para distinguir a memória da sua cópia do projeto. No GitHub, deixe para o app só o repositório da memória e, se você usou o botão Deploy, a sua cópia do projeto, e aperte “Verificar de novo”.",
  "setup.repo.choose.title": "Qual repositório é a memória?",
  "setup.repo.choose.text": "O app vê mais de um repositório privado: escolha aquele em que guardar sua memória.",
  "setup.repo.choose.button": "Usar este repositório",
  "setup.repo.choose.public.one": "Deixei de fora {n} repositório público: a memória precisa ser privada.",
  "setup.repo.choose.public.other": "Deixei de fora {n} repositórios públicos: a memória precisa ser privada.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Apresente-se aos seus assistentes",
  "setup.profile.lede": "Vou escrever isto na sua memória: todo assistente o lê no começo de cada conversa. Você pode mudar quando quiser.",
  "setup.profile.name": "Seu nome",
  "setup.profile.namePlaceholder": "Como eles devem chamar você?",
  "setup.profile.answerLanguage": "Idioma em que eles respondem",
  "setup.profile.work": "O que você faz",
  "setup.profile.workPlaceholder": "Por exemplo: desenvolvo apps para celular e web",
  "setup.profile.rules": "Regras para todos os assistentes",
  "setup.profile.addRule": "Adicionar uma regra sua",
  "setup.profile.newRule": "Escreva a regra",
  "setup.profile.removeRule": "Remover esta regra",
  "setup.profile.later": "Você pode mudar tudo depois em Memória → {note}.",
  "setup.profile.skip": "Pular",
  "setup.profile.continue": "Continuar",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "Sobre mim",
  "setup.memory.answerIn": "Responda em {language}.",
  "setup.memory.noSensitive": "Não guarde dados sensíveis na memória.",
  "setup.memory.projectRules": "Antes de propor código, leia as regras do projeto.",
  "setup.memory.concise": "Seja conciso: primeiro a resposta, depois os detalhes.",
  "setup.memory.language.it": "italiano",
  "setup.memory.language.en": "inglês",
  "setup.memory.language.es": "espanhol",
  "setup.memory.language.fr": "francês",
  "setup.memory.language.de": "alemão",
  "setup.memory.language.pt": "português",
  "setup.memory.language.ja": "japonês",
  "setup.memory.language.ko": "coreano",
  "setup.memory.language.zh": "chinês",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Conecte seus assistentes",
  "setup.connect.lede":
    "Sua memória está pronta. Escolha um assistente e siga os passos: basta uma vez por assistente, e você pode adicionar mais depois em Conexões.",
  "setup.connect.finish": "Pronto, abrir minha memória",
};
