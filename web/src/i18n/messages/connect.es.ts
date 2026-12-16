/** Spanish texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectEs: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "Conectar un asistente",
  "connect.lede": "Elige la app que usas y preparo la conexión. A ti solo te queda permitir el acceso e iniciar sesión con GitHub.",
  "connect.back": "Conexiones",
  "connect.backLabel": "Volver a Conexiones",

  // ---- picker ----
  "connect.listLabel": "Apps que conectar",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Otras apps",
  "connect.effort.click": "Un clic",
  "connect.effort.command": "Un comando",
  "connect.effort.steps": "Unos pasos",
  "connect.placesLabel": "Dónde usas {app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copiar",
  "connect.copied": "Copiado",
  "connect.copyFailed": "No se pudo copiar: el texto está seleccionado, así que puedes copiarlo tú.",
  "connect.newTab": "(se abre en una pestaña nueva)",
  "connect.manual": "¿Prefieres hacerlo a mano?",
  "connect.open": "Abrir {app} con todo ya rellenado",
  "connect.openText": "El nombre y la dirección de la memoria ya están escritos: pulsa “{button}”.",
  "connect.addTo": "Añadir a {app}",
  "connect.signIn": "Iniciar sesión con GitHub",
  "connect.signInText": "Con la cuenta de GitHub propietaria de la memoria.",
  "connect.allowStep": "Permite el acceso e inicia sesión con GitHub",
  "connect.consent": "Dale un nombre a la conexión, por ejemplo “{example}”, y pulsa “Permitir”.",
  "connect.browserSignIn": "{app} abre tu navegador: dale un nombre a la conexión, por ejemplo “{example}”, pulsa “Permitir” e inicia sesión con GitHub.",
  "connect.delegateTitle": "Que lo haga {app}",
  "connect.delegateText": "Pega este mensaje en {app}: añade la memoria y te avisa cuándo iniciar sesión con GitHub.",
  "connect.orCommand": "O ejecuta tú el comando en el terminal",
  "connect.orCommands": "O ejecuta tú los dos comandos en el terminal",
  "connect.orFile": "O añádelo al archivo {path}",
  "connect.address": "La dirección de la memoria",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "¿Ya conectado? Pega esto en un chat nuevo",
  "connect.onboard.step": "Pega esto en un chat nuevo",
  "connect.onboard.text": "El asistente carga tu memoria, la deja activa en cada chat y te cuenta lo que sabe de ti.",
  "connect.onboard.message":
    "Acabo de conectarte a One AI Memory, mi memoria compartida entre asistentes.\n1. Llama ahora a memory_context y sigue las reglas que te devuelva.\n2. Hazlo permanente: si puedes editar tu archivo de instrucciones (CLAUDE.md, AGENTS.md, GEMINI.md…), añade esta línea si aún no está: “{instruction}” Si no puedes, dime exactamente dónde pegarla en tus ajustes.\n3. Luego dime en una frase lo que ahora sabes de mí, para ver que funciona.",
  "connect.prefs.titleIn": "Opcional: una línea en {file}",
  "connect.prefs.instruction":
    "Al empezar cada conversación, llama a la herramienta memory_context de mi memoria y sigue las reglas que te devuelva.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "Esperando la conexión…",
  "connect.check.waitingText": "Esta página se da cuenta sola cuando {app} se conecta.",
  "connect.check.waitingCall": "Esperando la primera llamada",
  "connect.check.waitingCallText": "Empieza una tarea con {app}: esta página se da cuenta sola.",
  "connect.check.connected": "Conectado: {name}",
  "connect.check.called": "Conectado: {name} llamó a la memoria",
  "connect.check.connectedText": "Está en {connections}.",
  "connect.check.connections": "Conexiones",
  "connect.check.stopped": "Aún no veo la conexión",
  "connect.check.stoppedText": "Dejé de comprobar tras 10 minutos. Si ya terminaste los pasos, comprueba de nuevo.",
  "connect.check.again": "Comprobar de nuevo",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Crear un token",
  "connect.token.text": "Su nombre ya está rellenado: lo verás en Conexiones y en los cambios que guarde.",
  "connect.token.nameLabel": "Nombre del token",
  "connect.token.create": "Crear el token",
  "connect.token.created": "Token “{name}” creado: está en Conexiones.",
  "connect.token.failed": "No se creó el token: {error}",
  "connect.token.onlyNow": "El token solo lo ves ahora: cópialo.",
  "connect.token.noteLead": "El token abre tu memoria a quien lo lea.",
  "connect.token.note":
    "En el agente, el propio agente y todo lo que ejecuta pueden leerlo: dale solo el acceso que necesita (Acceso, en Conexiones) y revócalo si dudas.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Añadir la memoria a AGENTS.md",
  "connect.agents.text":
    "En la raíz del repositorio en el que trabaja el agente, y luego haz commit y push: un agente en la nube lee el repositorio, no tu ordenador.",
  "connect.agents.message": "Añade esta sección a AGENTS.md en la raíz de este repositorio, y luego haz commit y push:",
  "connect.agents.messageShown":
    "O pídeselo al asistente de tu ordenador: “Añade la sección de arriba a AGENTS.md en la raíz de este repositorio, y luego haz commit y push.”",

  // ---- Claude ----
  "connect.claude.sub": "App y web",
  "connect.claude.desc": "Una conexión por cuenta: funciona en la web, en la app de escritorio y en el móvil.",
  "connect.claude.add": "Añadir",
  "connect.claude.step2": "Ponle nombre a la conexión y pulsa “Permitir”",
  "connect.claude.step2Text": "Por ejemplo “Claude trabajo”: verás ese nombre junto a cada cambio que haga.",
  "connect.claude.noteAccounts": "¿Dos cuentas de Claude? Repite con la otra: cada cuenta es una conexión aparte, con su propio nombre.",
  "connect.claude.noteCode": "Claude Code encuentra la conexión solo si lo usas con la misma cuenta.",
  "connect.claude.noteNoForm":
    "Si Claude se abre sin el formulario, tu cuenta no puede añadir un conector personalizado: el plan Free permite solo uno, y en los planes Team y Enterprise lo añade un propietario de la organización.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "En el terminal",
  "connect.claudeCode.desc": "Un comando, y la conexión funciona en todos tus proyectos.",
  "connect.claudeCode.delegate":
    "Añade el servidor MCP remoto “memory” en {url} a mi configuración de usuario: ejecuta {command}. Luego instala el plugin de One AI Memory: ejecuta {marketplace} y {install}. Por último, recuérdame que escriba /mcp y elija memory para iniciar sesión con GitHub, y que vuelva a abrir Claude Code.",
  "connect.claudeCode.mcp": "Escribe {cmd} y elige memory",
  "connect.claudeCode.mcpText": "Se abre tu navegador: dale un nombre a la conexión, por ejemplo “Claude Code”, pulsa “Permitir” e inicia sesión con GitHub.",
  "connect.claudeCode.reopen": "Vuelve a abrir Claude Code",
  "connect.claudeCode.reopenText":
    "Para que el plugin arranque: en cada sesión lee tus reglas y el proyecto de la carpeta en la que estás, y tras un commit guarda lo que aprendió.",
  "connect.claudeCode.then":
    "Luego escribe {cmd} en Claude Code y elige memory. Se abre tu navegador: dale un nombre a la conexión, por ejemplo “Claude Code”, pulsa “Permitir” e inicia sesión con GitHub.",
  "connect.claudeCode.plugin": "Luego añade el plugin, para que Claude Code lea la memoria solo",
  "connect.claudeCode.note": "¿Ya conectaste Claude con la cuenta que usas en Claude Code? Entonces Claude Code encuentra la conexión solo.",
  "connect.claudeCode.node": "El plugin necesita Node.js.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "Claude Code en la web",
  "connect.claudeCodeWeb.sub": "En la nube",
  "connect.claudeCodeWeb.desc": "Las sesiones de Claude Code en la web usan la conexión de Claude: si la hiciste con la misma cuenta, solo hay que activarla.",
  "connect.claudeCodeWeb.step1": "Conecta Claude, si aún no lo hiciste",
  "connect.claudeCodeWeb.step1Text": "Con la cuenta que usas en claude.ai/code: Claude Code en la web usa esa conexión.",
  "connect.claudeCodeWeb.step2": "Activa la memoria en la sesión",
  "connect.claudeCodeWeb.step2Text": "En Claude Code en la web, activa One AI Memory entre los conectores de la sesión.",
  "connect.claudeCodeWeb.prefs": "En la raíz del repositorio, y luego haz commit y push: la sesión en la nube lee el repositorio, no tu ordenador.",
  "connect.claudeCodeWeb.note": "No hace falta token: usa la conexión de Claude hecha con la misma cuenta.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "En el sitio web",
  "connect.chatgpt.desc": "Se conecta desde el sitio web de ChatGPT, con algunos pasos más.",
  "connect.chatgpt.action": "Abrir ChatGPT",
  "connect.chatgpt.step1": "Abre la página de plugins",
  "connect.chatgpt.step1Text": "En la web, con una cuenta Business, Enterprise o Edu.",
  "connect.chatgpt.step2": "Pulsa + y elige “Add custom MCP server”",
  "connect.chatgpt.step2Text": "Rellena el formulario: nombre “One AI Memory”, autenticación OAuth y esta dirección.",
  "connect.chatgpt.step3": "Pulsa “Create” e instala el plugin",
  "connect.chatgpt.step3Text": "Acepta la advertencia. Luego dale un nombre a la conexión, por ejemplo “ChatGPT”, pulsa “Permitir” e inicia sesión con GitHub.",
  "connect.chatgpt.notePlans": "El acceso completo de lectura y escritura requiere un plan Business, Enterprise o Edu: con Pro, ChatGPT solo puede leer.",
  "connect.chatgpt.noteWeb": "Funciona solo en la web, no en la app móvil.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal y app",
  "connect.codex.desc": "El terminal, la extensión del editor y la app de ChatGPT comparten una configuración: basta hacerla una vez.",
  "connect.codex.delegate":
    "Añade el servidor MCP remoto “memory” en {url} a mi configuración de usuario: ejecuta {command} y luego {login}. Avísame cuándo tengo que iniciar sesión con GitHub.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "En la nube",
  "connect.codexCloud.desc": "Los agentes de Codex en la nube usan un token: lo creas aquí, lo pones en el entorno y añades la memoria a AGENTS.md.",
  "connect.codexCloud.step2": "Añade el secreto al entorno",
  "connect.codexCloud.step2Text":
    "En el entorno de Codex en la nube, añade un “HTTP secret”: {variable} como Key, el token como valor, y {host} en “Allowed domains”.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "En tu ordenador",
  "connect.gemini.desc": "Gemini CLI se conecta con un comando, Antigravity con una entrada en su archivo de configuración.",
  "connect.gemini.agent": "Gemini CLI o Antigravity",
  "connect.gemini.delegate":
    "Añade el servidor MCP remoto “memory” en {url} a mi configuración de usuario: en Gemini CLI ejecuta {command}; en Antigravity añádelo a {file} bajo la clave serverUrl. Luego dime cómo iniciar sesión con GitHub.",
  "connect.gemini.signIn": "En Gemini CLI escribe {cmd}, en Antigravity sigue lo que te pida: dale un nombre a la conexión, pulsa “Permitir” e inicia sesión con GitHub.",
  "connect.gemini.then": "Luego, dentro de Gemini CLI, escribe {cmd} e inicia sesión con GitHub.",
  "connect.gemini.file": "Para Antigravity, en el archivo {path}",
  "connect.gemini.note": "Google ha pasado los planes personales de Gemini CLI a Antigravity.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Agentes remotos de Antigravity",
  "connect.antigravityCloud.sub": "En la nube",
  "connect.antigravityCloud.desc":
    "Los agentes remotos de Antigravity usan un token: lo creas aquí, lo pones en los secretos de red del proyecto y añades la memoria a AGENTS.md.",
  "connect.antigravityCloud.step2": "Añade el secreto de red",
  "connect.antigravityCloud.step2Text":
    "En Antigravity: Project Settings › Environment › Network secrets › Add secret. Tipo “Bearer token”, host {host}, el token como valor.",

  // ---- VS Code ----
  "connect.vscode.sub": "En el editor",
  "connect.vscode.desc": "Un clic añade la memoria a GitHub Copilot en VS Code.",
  "connect.vscode.note": "Con Copilot Business o Enterprise, puede que un administrador tenga que permitir antes los servidores MCP.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "En el terminal",
  "connect.copilotCli.desc": "Copilot en el terminal: un comando, y la conexión funciona en todos tus proyectos.",
  "connect.copilotCli.delegate":
    "Añade el servidor MCP remoto “memory” en {url} a mi configuración de usuario: ejecuta {command}. Avísame cuándo tengo que iniciar sesión con GitHub.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "En la nube",
  "connect.copilotCloud.desc": "El agente de Copilot en GitHub usa un token: lo creas aquí, lo guardas entre los secretos del repositorio y añades el servidor MCP.",
  "connect.copilotCloud.step2": "Guárdalo entre los secretos del repositorio",
  "connect.copilotCloud.step2Text":
    "En GitHub, en el repositorio: Settings › Secrets and variables › Agents › New repository secret. Nombre {secret}, el token como valor.",
  "connect.copilotCloud.step3": "Añade el servidor MCP",
  "connect.copilotCloud.step3Text": "Aún en el repositorio: Settings › Copilot › MCP servers. Pega esta configuración y guarda.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Editor de código",
  "connect.cursor.desc": "Un clic en el editor, o un comando en el terminal con Grok Build.",
  "connect.cursor.editor": "el editor",
  "connect.cursor.action": "Añadir a tu editor",
  "connect.cursor.grok": "Con Grok Build, un comando en el terminal",
  "connect.cursor.note": "Cursor ahora se llama Grok Build: estos pasos valen con cualquiera de los dos nombres.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Modelos locales",
  "connect.lmstudio.desc": "Los modelos que ejecutas en tu propio ordenador también leen y escriben la misma memoria.",
  "connect.lmstudio.note": "Elige un modelo que sepa usar herramientas: los demás no ven la memoria.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Otro agente en la nube",
  "connect.cloud.sub": "Cursor y otros",
  "connect.cloud.desc": "Para agentes que funcionan sin navegador, como los agentes en la nube de Cursor: se conectan con un token que creas aquí.",
  "connect.cloud.agent": "el agente",
  "connect.cloud.tokenName": "Agente en la nube",
  "connect.cloud.tokenText": "Ponle el nombre del agente o del proyecto: verás el nombre en Conexiones y en los cambios que guarde.",
  "connect.cloud.step2": "Dale el token al agente",
  "connect.cloud.step2Text":
    "Si la app tiene secretos de red, añade uno Bearer para {host}; si no, crea la variable {variable}. Deja que el agente llegue a tu servidor, también con peticiones POST.",
  "connect.cloud.agentsText":
    "En la raíz del repositorio en el que trabaja el agente, y luego haz commit y push. Si la app carga servidores MCP con una cabecera, puedes usar la dirección con {header} y el token en su lugar.",
  "connect.cloud.md.title": "Memoria compartida (One AI Memory)",
  "connect.cloud.md.when":
    "Si las herramientas de la memoria (memory_context…) no están disponibles en esta sesión, llámalas con curl como se indica abajo; si la llamada falla, sigue sin la memoria y avísalo una sola vez.",
  "connect.cloud.md.start": "Al empezar cada tarea, llama a memory_context (con \"project\" si lo conoces) y sigue las reglas que te devuelva.",
  "connect.cloud.md.during": "Cuando necesites contexto pasado, usa memory_search y memory_read.",
  "connect.cloud.md.end": "Antes de terminar, guarda lo que aprendiste, como dicen esas reglas.",
  "connect.cloud.md.tools": "tools/list muestra todas las herramientas.",
  "connect.cloud.md.call": "Cada llamada es un comando; cambia el nombre y los argumentos:",

  // ---- another app ----
  "connect.other.name": "Otra app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Vale cualquier app que pueda conectar un servidor MCP remoto con inicio de sesión OAuth.",
  "connect.other.app": "la app",
  "connect.other.step1": "Copia la dirección de la memoria",
  "connect.other.step1Text": "Pégala donde la app pida la dirección de un servidor MCP remoto.",
  "connect.other.step2Text": "La primera vez que la app se conecte, dale un nombre a la conexión y pulsa “Permitir”.",
  "connect.other.json": "Si la app usa un archivo JSON",
  "connect.other.devin": "Devin, en el terminal",
  "connect.other.zed": "Zed, en el archivo {path}",
  "connect.other.noteOauth":
    "El servidor admite OAuth con registro dinámico de clientes, así que sirve cualquier app con MCP remoto e inicio de sesión OAuth.",
};
