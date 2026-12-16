/** French texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupFr: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "Installation · One AI Memory",
  "setup.top.duration": "Installation · environ 3 minutes",
  "setup.top.language": "Langue de l'interface",
  "setup.newTab": "(s'ouvre dans un nouvel onglet)",
  "setup.eyebrow": "Étape {n} sur 4",

  // ---- the rail on the left
  "setup.rail.title": "Installation",
  "setup.rail.lede": "Quatre étapes, rien à installer sur votre ordinateur.",
  "setup.rail.steps": "Étapes de l'installation",
  "setup.rail.done": "(terminée)",
  "setup.rail.note": "Il suffit d'un compte GitHub. Si vous vous arrêtez en route, vous reprendrez ici la prochaine fois.",
  "setup.step1.name": "Connecter GitHub",
  "setup.step1.sub": "Un clic, sur GitHub",
  "setup.step1.subDone": "App « {name} » créée",
  "setup.step2.name": "Créer la mémoire",
  "setup.step2.sub": "Un dépôt privé à vous",
  "setup.step2.subDone": "{repo} · 4 fichiers de départ",
  "setup.step3.name": "Présentez-vous",
  "setup.step3.sub": "Qui vous êtes, règles pour tous",
  "setup.step4.name": "Connecter vos assistants",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "La demande à GitHub a expiré : réessayez.",
  "setup.notice.failed": "Un problème est survenu en parlant à GitHub : réessayez.",
  "setup.notice.denied": "Le compte GitHub avec lequel vous vous êtes connecté n'est pas celui autorisé : déconnectez-vous de GitHub et reconnectez-vous en tant que « {login} ».",
  "setup.notice.deniedAny": "Le compte GitHub avec lequel vous vous êtes connecté n'a pas le droit d'installer cette mémoire.",
  "setup.notice.signinExpired": "La connexion a expiré ou a été lancée dans un autre onglet : réessayez.",
  "setup.notice.cancelled": "Vous avez annulé la connexion sur GitHub.",
  "setup.notice.dismiss": "Fermer cet avis",

  // ---- step 1: GitHub
  "setup.github.title": "Connecter GitHub",
  "setup.github.lede":
    "En un clic, je crée une app GitHub privée qui n'est qu'à vous. One AI Memory s'en sert pour lire et écrire votre mémoire et pour vous reconnaître quand vous vous connectez.",
  "setup.github.boxTitle": "Un clic sur GitHub",
  "setup.github.boxText": "Je vous emmène sur GitHub avec tout déjà rempli : appuyez sur « Create GitHub App » et vous revenez directement ici.",
  "setup.github.nameHint": "Chaque app sur GitHub a besoin de son propre nom : si GitHub dit que le nom est déjà pris, changez-le simplement là-bas. N'importe quel nom convient.",
  "setup.github.create": "Créer l'app sur GitHub",
  "setup.github.preparing": "Préparation du formulaire GitHub…",
  "setup.github.canDoTitle": "Ce que l'app pourra faire",
  "setup.github.canDoText":
    "Lire et écrire uniquement le dépôt que vous choisirez à l'étape 2, et reconnaître votre compte quand vous vous connectez. Pas de mots de passe à copier, pas de jetons qui expirent.",
  "setup.github.owner": "Vous vous connecterez avec le compte GitHub « {login} », celui que vous avez indiqué lors du déploiement.",
  "setup.github.memoryLang": "Votre mémoire sera écrite en français, noms de fichiers compris. Pour une autre langue, changez-la en haut avant de continuer.",
  "setup.owner.title": "Votre nom d'utilisateur GitHub manque",
  "setup.owner.text": "Seul le compte GitHub indiqué lors du déploiement peut installer la mémoire, mais ce Worker ne le connaît pas encore. Voici comment l'ajouter :",
  "setup.owner.step1": "Dans le tableau de bord Cloudflare, ouvrez Workers & Pages, puis ce Worker.",
  "setup.owner.step2": "Allez dans Settings → Variables and secrets et ajoutez la variable {name} avec votre nom d'utilisateur GitHub.",
  "setup.owner.step3": "Appuyez sur Deploy pour appliquer le changement, puis revenez ici.",
  "setup.owner.recheck": "C'est fait, vérifier de nouveau",
  "setup.wrongAccount.title": "L'app s'est retrouvée sur le mauvais compte",
  "setup.wrongAccount.where": "GitHub l'a créée sous le compte « {account} ».",
  "setup.wrongAccount.text": "Supprimez-la, déconnectez-vous de GitHub, reconnectez-vous en tant que « {login} » et réessayez ci-dessous.",
  "setup.wrongAccount.textAny": "Supprimez-la, déconnectez-vous de GitHub, reconnectez-vous avec le bon compte et réessayez ci-dessous.",
  "setup.wrongAccount.delete": "Supprimer l'app créée par erreur",
  "setup.appGone.title": "L'app sur GitHub ne fonctionne plus",
  "setup.appGone.text": "L'app que vous aviez créée a été supprimée, ou sa clé a été révoquée. Recréez-la avec le bouton ci-dessous.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Se connecter avec GitHub",
  "setup.signin.lede": "Votre app GitHub est prête. Connectez-vous maintenant, pour que je sache que c'est vous et que je puisse préparer votre mémoire.",
  "setup.signin.boxTitle": "Encore un clic sur GitHub",
  "setup.signin.boxText": "Connectez-vous en tant que « {login} » et autorisez l'app que vous venez de créer : vous revenez directement ici.",
  "setup.signin.boxTextAny": "Connectez-vous avec votre compte GitHub et autorisez l'app que vous venez de créer : vous revenez directement ici.",
  "setup.signin.button": "Se connecter avec GitHub pour continuer",

  // ---- step 2: the memory repository
  "setup.repo.title": "Où vit votre mémoire",
  "setup.repo.lede": "Votre mémoire est un dossier de notes dans un dépôt GitHub privé. Elle est à vous : ouvrez-la, téléchargez-la ou supprimez-la quand vous voulez.",
  "setup.repo.openGithub": "Ouvrir GitHub",
  "setup.repo.doneTag": "Terminé",
  "setup.repo.create.title": "Créer le dépôt",
  "setup.repo.create.hint":
    "GitHub s'ouvre avec le nom et la visibilité déjà remplis : appuyez sur « Create repository ». Vous avez déjà un dépôt privé pour la mémoire ? Passez à l'étape 2.",
  "setup.repo.create.done": "{name} · privé",
  "setup.repo.install.title": "Donner l'accès à l'app",
  "setup.repo.install.hint":
    "Sur GitHub, choisissez « Only select repositories », cochez le dépôt de la mémoire et, si vous avez utilisé le bouton Deploy, votre copie du projet (one-ai-memory) pour pouvoir mettre à jour en un clic ; puis appuyez sur « Install ».",
  "setup.repo.whatTitle": "Ce que j'y mettrai",
  "setup.repo.whatText":
    "Quatre fichiers de départ : qui vous êtes et vos règles, les propositions des assistants, les leçons apprises et un modèle de projet. Modifiez-les quand vous voulez.",
  "setup.repo.auto": "Dès que vous revenez de GitHub, je prends le relais.",
  "setup.repo.recheck": "Vérifier de nouveau",
  "setup.repo.public.title": "La mémoire doit être privée",
  "setup.repo.public.text.one": "L'app voit {n} dépôt, mais il est public : votre mémoire ne peut pas vivre là où tout le monde peut la lire.",
  "setup.repo.public.text.other": "L'app voit {n} dépôts, mais ils sont tous publics : votre mémoire ne peut pas vivre là où tout le monde peut la lire.",
  "setup.repo.public.fix":
    "Rendez le dépôt privé sur GitHub (Settings → General → Danger Zone → Change visibility → Private), ou {create} et donnez l'accès à l'app à celui-là seulement. Puis appuyez sur « Vérifier de nouveau ».",
  "setup.repo.public.create": "créez-en un nouveau, privé",
  "setup.repo.noRepo.title": "Aucun dépôt sélectionné",
  "setup.repo.noRepo.text":
    "Vous avez installé l'app sans lui donner accès à un dépôt. Rouvrez GitHub, choisissez « Only select repositories » et cochez le dépôt de la mémoire et, si vous avez utilisé le bouton Deploy, votre copie du projet (one-ai-memory), pour mettre à jour en un clic.",
  "setup.repo.allRepos.title": "L'app voit tous vos dépôts",
  "setup.repo.allRepos.text":
    "Vous avez installé l'app avec « All repositories ». Par sécurité, elle ne devrait voir que le dépôt de la mémoire et, si vous avez utilisé le bouton Deploy, votre copie du projet. Voici comment faire :",
  "setup.repo.allRepos.step1": "{open} sur GitHub.",
  "setup.repo.allRepos.open": "Ouvrez les réglages de l'app",
  "setup.repo.allRepos.step2":
    "Choisissez « Only select repositories » et cochez le dépôt de la mémoire et, si vous avez utilisé le bouton Deploy, votre copie du projet (one-ai-memory), pour mettre à jour en un clic.",
  "setup.repo.allRepos.step3": "Appuyez sur « Save », puis revenez ici et appuyez sur « Vérifier de nouveau ».",
  "setup.repo.wrongInstall.title": "App installée sur le mauvais compte",
  "setup.repo.wrongInstall.text": "L'app a été installée sur un compte autre que « {login} ». Rouvrez GitHub et installez-la sur votre compte personnel, en choisissant le dépôt de la mémoire.",
  "setup.repo.wrongInstall.textAny": "L'app a été installée sur un compte autre que le vôtre. Rouvrez GitHub et installez-la sur votre compte personnel, en choisissant le dépôt de la mémoire.",
  "setup.repo.checkFailed.title": "GitHub n'a pas répondu",
  "setup.repo.checkFailed.text":
    "Je n'ai pas pu vérifier tous les dépôts que voit l'app, je n'ai donc pas encore choisi la mémoire : l'un d'eux pourrait être votre copie du projet. Appuyez sur « Vérifier de nouveau » dans un instant.",
  "setup.repo.tooMany.title": "L'app voit trop de dépôts",
  "setup.repo.tooMany.text":
    "Je n'en regarde pas plus de 8 pour distinguer la mémoire de votre copie du projet. Sur GitHub, ne laissez à l'app que le dépôt de la mémoire et, si vous avez utilisé le bouton Deploy, votre copie du projet, puis appuyez sur « Vérifier de nouveau ».",
  "setup.repo.choose.title": "Quel dépôt est la mémoire ?",
  "setup.repo.choose.text": "L'app voit plus d'un dépôt privé : choisissez celui qui gardera votre mémoire.",
  "setup.repo.choose.button": "Utiliser ce dépôt",
  "setup.repo.choose.public.one": "J'ai écarté {n} dépôt public : la mémoire doit être privée.",
  "setup.repo.choose.public.other": "J'ai écarté {n} dépôts publics : la mémoire doit être privée.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Présentez-vous à vos assistants",
  "setup.profile.lede": "J'écrirai ceci dans votre mémoire : chaque assistant le lit au début de chaque conversation. Vous pouvez le modifier quand vous voulez.",
  "setup.profile.name": "Votre nom",
  "setup.profile.namePlaceholder": "Comment doivent-ils vous appeler ?",
  "setup.profile.answerLanguage": "Langue de leurs réponses",
  "setup.profile.work": "Ce que vous faites",
  "setup.profile.workPlaceholder": "Par exemple : je crée des apps mobiles et web",
  "setup.profile.rules": "Règles pour tous les assistants",
  "setup.profile.addRule": "Ajouter une règle à vous",
  "setup.profile.newRule": "Écrivez la règle",
  "setup.profile.removeRule": "Supprimer cette règle",
  "setup.profile.later": "Vous pourrez tout modifier plus tard dans Mémoire → {note}.",
  "setup.profile.skip": "Passer",
  "setup.profile.continue": "Continuer",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "À propos de moi",
  "setup.memory.answerIn": "Réponds en {language}.",
  "setup.memory.noSensitive": "Ne stocke pas de données sensibles dans la mémoire.",
  "setup.memory.projectRules": "Avant de proposer du code, lis les règles du projet.",
  "setup.memory.concise": "Sois concis : la réponse d'abord, puis les détails.",
  "setup.memory.language.it": "italien",
  "setup.memory.language.en": "anglais",
  "setup.memory.language.es": "espagnol",
  "setup.memory.language.fr": "français",
  "setup.memory.language.de": "allemand",
  "setup.memory.language.pt": "portugais",
  "setup.memory.language.ja": "japonais",
  "setup.memory.language.ko": "coréen",
  "setup.memory.language.zh": "chinois",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Connectez vos assistants",
  "setup.connect.lede":
    "Votre mémoire est prête. Choisissez un assistant et suivez les étapes : une fois par assistant suffit, et vous pourrez en ajouter d'autres plus tard depuis Connexions.",
  "setup.connect.finish": "Terminé, ouvrir ma mémoire",
};
