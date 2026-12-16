/** Spanish texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupEs: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "Configuración · One AI Memory",
  "setup.top.duration": "Configuración · unos 3 minutos",
  "setup.top.language": "Idioma de la interfaz",
  "setup.newTab": "(se abre en una pestaña nueva)",
  "setup.eyebrow": "Paso {n} de 4",

  // ---- the rail on the left
  "setup.rail.title": "Configuración",
  "setup.rail.lede": "Cuatro pasos, nada que instalar en tu ordenador.",
  "setup.rail.steps": "Pasos de la configuración",
  "setup.rail.done": "(hecho)",
  "setup.rail.note": "Solo necesitas una cuenta de GitHub. Si lo dejas a medias, la próxima vez seguirás desde aquí.",
  "setup.step1.name": "Conectar GitHub",
  "setup.step1.sub": "Un clic, en GitHub",
  "setup.step1.subDone": "App “{name}” creada",
  "setup.step2.name": "Crear la memoria",
  "setup.step2.sub": "Un repositorio privado tuyo",
  "setup.step2.subDone": "{repo} · 4 archivos iniciales",
  "setup.step3.name": "Preséntate",
  "setup.step3.sub": "Quién eres, reglas para todos",
  "setup.step4.name": "Conectar tus asistentes",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "La solicitud a GitHub caducó: inténtalo de nuevo.",
  "setup.notice.failed": "Algo salió mal al hablar con GitHub: inténtalo de nuevo.",
  "setup.notice.denied": "La cuenta de GitHub con la que iniciaste sesión no es la permitida: cierra sesión en GitHub e inicia sesión como “{login}”.",
  "setup.notice.deniedAny": "La cuenta de GitHub con la que iniciaste sesión no tiene permiso para configurar esta memoria.",
  "setup.notice.signinExpired": "El inicio de sesión caducó o se empezó en otra pestaña: inténtalo de nuevo.",
  "setup.notice.cancelled": "Cancelaste el inicio de sesión en GitHub.",
  "setup.notice.dismiss": "Cerrar este aviso",

  // ---- step 1: GitHub
  "setup.github.title": "Conectar GitHub",
  "setup.github.lede":
    "Con un clic, crearé una app privada de GitHub que es solo tuya. One AI Memory la usa para leer y escribir tu memoria y para reconocerte cuando inicias sesión.",
  "setup.github.boxTitle": "Un clic en GitHub",
  "setup.github.boxText": "Te llevo a GitHub con todo rellenado: pulsa “Create GitHub App” y volverás directo aquí.",
  "setup.github.nameHint": "Cada app de GitHub necesita su propio nombre: si GitHub dice que el nombre ya está en uso, cámbialo allí. Vale cualquiera.",
  "setup.github.create": "Crear la app en GitHub",
  "setup.github.preparing": "Preparando el formulario de GitHub…",
  "setup.github.canDoTitle": "Lo que podrá hacer la app",
  "setup.github.canDoText":
    "Leer y escribir solo el repositorio que elijas en el paso 2, y reconocer tu cuenta cuando inicias sesión. Sin contraseñas que copiar, sin tokens que caduquen.",
  "setup.github.owner": "Iniciarás sesión con la cuenta de GitHub “{login}”, la que indicaste al desplegar.",
  "setup.github.memoryLang": "Tu memoria se escribirá en español, nombres de archivo incluidos. Para otro idioma, cámbialo arriba antes de continuar.",
  "setup.owner.title": "Falta tu nombre de usuario de GitHub",
  "setup.owner.text": "Solo la cuenta de GitHub indicada durante el despliegue puede configurar la memoria, pero este Worker aún no la conoce. Así se añade:",
  "setup.owner.step1": "En el panel de Cloudflare, abre Workers & Pages y luego este Worker.",
  "setup.owner.step2": "Ve a Settings → Variables and secrets y añade la variable {name} con tu nombre de usuario de GitHub.",
  "setup.owner.step3": "Pulsa Deploy para aplicar el cambio y vuelve aquí.",
  "setup.owner.recheck": "Hecho, comprobar de nuevo",
  "setup.wrongAccount.title": "La app quedó en la cuenta equivocada",
  "setup.wrongAccount.where": "GitHub la creó en la cuenta “{account}”.",
  "setup.wrongAccount.text": "Elimínala, cierra sesión en GitHub, inicia sesión como “{login}” e inténtalo de nuevo abajo.",
  "setup.wrongAccount.textAny": "Elimínala, cierra sesión en GitHub, inicia sesión con la cuenta correcta e inténtalo de nuevo abajo.",
  "setup.wrongAccount.delete": "Eliminar la app creada por error",
  "setup.appGone.title": "La app de GitHub ya no funciona",
  "setup.appGone.text": "La app que creaste antes se eliminó o su clave se revocó. Créala de nuevo con el botón de abajo.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Iniciar sesión con GitHub",
  "setup.signin.lede": "Tu app de GitHub está lista. Ahora inicia sesión, para que sepa que eres tú y pueda preparar tu memoria.",
  "setup.signin.boxTitle": "Un clic más en GitHub",
  "setup.signin.boxText": "Inicia sesión como “{login}” y autoriza la app que acabas de crear: volverás directo aquí.",
  "setup.signin.boxTextAny": "Inicia sesión con tu cuenta de GitHub y autoriza la app que acabas de crear: volverás directo aquí.",
  "setup.signin.button": "Iniciar sesión con GitHub para continuar",

  // ---- step 2: the memory repository
  "setup.repo.title": "Dónde vive tu memoria",
  "setup.repo.lede": "Tu memoria es una carpeta de notas en un repositorio privado de GitHub. Es tuya: ábrela, descárgala o elimínala cuando quieras.",
  "setup.repo.openGithub": "Abrir GitHub",
  "setup.repo.doneTag": "Hecho",
  "setup.repo.create.title": "Crear el repositorio",
  "setup.repo.create.hint":
    "GitHub se abre con el nombre y la visibilidad ya rellenados: pulsa “Create repository”. ¿Ya tienes un repositorio privado para la memoria? Salta al paso 2.",
  "setup.repo.create.done": "{name} · privado",
  "setup.repo.install.title": "Dar acceso a la app",
  "setup.repo.install.hint":
    "En GitHub, elige “Only select repositories”, marca el repositorio de la memoria y, si usaste el botón Deploy, tu copia del proyecto (one-ai-memory) para poder actualizar con un clic; luego pulsa “Install”.",
  "setup.repo.whatTitle": "Lo que pondré dentro",
  "setup.repo.whatText":
    "Cuatro archivos iniciales: quién eres y tus reglas, las propuestas de los asistentes, las lecciones aprendidas y una plantilla para proyectos. Cámbialos cuando quieras.",
  "setup.repo.auto": "En cuanto vuelvas de GitHub, sigo yo.",
  "setup.repo.recheck": "Comprobar de nuevo",
  "setup.repo.public.title": "La memoria debe ser privada",
  "setup.repo.public.text.one": "La app ve {n} repositorio, pero es público: tu memoria no puede vivir donde cualquiera pueda leerla.",
  "setup.repo.public.text.other": "La app ve {n} repositorios, pero todos son públicos: tu memoria no puede vivir donde cualquiera pueda leerla.",
  "setup.repo.public.fix":
    "Haz privado el repositorio en GitHub (Settings → General → Danger Zone → Change visibility → Private), o {create} y da acceso a la app solo a ese. Luego pulsa “Comprobar de nuevo”.",
  "setup.repo.public.create": "crea uno privado nuevo",
  "setup.repo.noRepo.title": "Ningún repositorio seleccionado",
  "setup.repo.noRepo.text":
    "Instalaste la app sin darle acceso a ningún repositorio. Abre GitHub de nuevo, elige “Only select repositories” y marca el repositorio de la memoria y, si usaste el botón Deploy, tu copia del proyecto (one-ai-memory), para actualizar con un clic.",
  "setup.repo.allRepos.title": "La app ve todos tus repositorios",
  "setup.repo.allRepos.text":
    "Instalaste la app con “All repositories”. Por seguridad, solo debería ver el repositorio de la memoria y, si usaste el botón Deploy, tu copia del proyecto. Así se hace:",
  "setup.repo.allRepos.step1": "{open} en GitHub.",
  "setup.repo.allRepos.open": "Abre los ajustes de la app",
  "setup.repo.allRepos.step2":
    "Elige “Only select repositories” y marca el repositorio de la memoria y, si usaste el botón Deploy, tu copia del proyecto (one-ai-memory), para actualizar con un clic.",
  "setup.repo.allRepos.step3": "Pulsa “Save”, vuelve aquí y pulsa “Comprobar de nuevo”.",
  "setup.repo.wrongInstall.title": "App instalada en la cuenta equivocada",
  "setup.repo.wrongInstall.text": "La app se instaló en una cuenta distinta de “{login}”. Abre GitHub de nuevo e instálala en tu cuenta personal, eligiendo el repositorio de la memoria.",
  "setup.repo.wrongInstall.textAny": "La app se instaló en una cuenta que no es la tuya. Abre GitHub de nuevo e instálala en tu cuenta personal, eligiendo el repositorio de la memoria.",
  "setup.repo.checkFailed.title": "GitHub no respondió",
  "setup.repo.checkFailed.text":
    "No pude comprobar todos los repositorios que ve la app, así que aún no he elegido la memoria: uno de ellos podría ser tu copia del proyecto. Pulsa “Comprobar de nuevo” en un momento.",
  "setup.repo.tooMany.title": "La app ve demasiados repositorios",
  "setup.repo.tooMany.text":
    "Miro como máximo 8 para distinguir la memoria de tu copia del proyecto. En GitHub, deja a la app solo el repositorio de la memoria y, si usaste el botón Deploy, tu copia del proyecto, y pulsa “Comprobar de nuevo”.",
  "setup.repo.choose.title": "¿Cuál es el repositorio de la memoria?",
  "setup.repo.choose.text": "La app ve más de un repositorio privado: elige en el que guardar tu memoria.",
  "setup.repo.choose.button": "Usar este repositorio",
  "setup.repo.choose.public.one": "Dejé fuera {n} repositorio público: la memoria debe ser privada.",
  "setup.repo.choose.public.other": "Dejé fuera {n} repositorios públicos: la memoria debe ser privada.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Preséntate a tus asistentes",
  "setup.profile.lede": "Lo escribiré en tu memoria: cada asistente lo lee al empezar cada conversación. Puedes cambiarlo cuando quieras.",
  "setup.profile.name": "Tu nombre",
  "setup.profile.namePlaceholder": "¿Cómo quieres que te llamen?",
  "setup.profile.answerLanguage": "Idioma en que te responden",
  "setup.profile.work": "A qué te dedicas",
  "setup.profile.workPlaceholder": "Por ejemplo: desarrollo apps móviles y web",
  "setup.profile.rules": "Reglas para todos los asistentes",
  "setup.profile.addRule": "Añadir una regla propia",
  "setup.profile.newRule": "Escribe la regla",
  "setup.profile.removeRule": "Quitar esta regla",
  "setup.profile.later": "Puedes cambiarlo todo después en Memoria → {note}.",
  "setup.profile.skip": "Omitir",
  "setup.profile.continue": "Continuar",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "Sobre mí",
  "setup.memory.answerIn": "Responde en {language}.",
  "setup.memory.noSensitive": "No guardes datos sensibles en la memoria.",
  "setup.memory.projectRules": "Antes de proponer código, lee las reglas del proyecto.",
  "setup.memory.concise": "Sé conciso: primero la respuesta, luego los detalles.",
  "setup.memory.language.it": "italiano",
  "setup.memory.language.en": "inglés",
  "setup.memory.language.es": "español",
  "setup.memory.language.fr": "francés",
  "setup.memory.language.de": "alemán",
  "setup.memory.language.pt": "portugués",
  "setup.memory.language.ja": "japonés",
  "setup.memory.language.ko": "coreano",
  "setup.memory.language.zh": "chino",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Conecta tus asistentes",
  "setup.connect.lede":
    "Tu memoria está lista. Elige un asistente y sigue los pasos: basta una vez por asistente, y puedes añadir más después desde Conexiones.",
  "setup.connect.finish": "Hecho, abrir mi memoria",
};
