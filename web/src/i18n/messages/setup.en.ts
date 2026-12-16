/** English texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupEn: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "Setup · One AI Memory",
  "setup.top.duration": "Setup · about 3 minutes",
  "setup.top.language": "Interface language",
  "setup.newTab": "(opens in a new tab)",
  "setup.eyebrow": "Step {n} of 4",

  // ---- the rail on the left
  "setup.rail.title": "Setup",
  "setup.rail.lede": "Four steps, nothing to install on your computer.",
  "setup.rail.steps": "Setup steps",
  "setup.rail.done": "(done)",
  "setup.rail.note": "All you need is a GitHub account. If you stop halfway, you'll pick up from here next time.",
  "setup.step1.name": "Connect GitHub",
  "setup.step1.sub": "One click, on GitHub",
  "setup.step1.subDone": "App “{name}” created",
  "setup.step2.name": "Create the memory",
  "setup.step2.sub": "A private repository of your own",
  "setup.step2.subDone": "{repo} · 4 starter files",
  "setup.step3.name": "Introduce yourself",
  "setup.step3.sub": "Who you are, rules for everyone",
  "setup.step4.name": "Connect your assistants",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "The request to GitHub expired: please try again.",
  "setup.notice.failed": "Something went wrong while talking to GitHub: please try again.",
  "setup.notice.denied": "The GitHub account you signed in with isn't the allowed one: sign out of GitHub and sign in as “{login}”.",
  "setup.notice.deniedAny": "The GitHub account you signed in with isn't allowed to set up this memory.",
  "setup.notice.signinExpired": "Sign-in expired or was started in another tab: please try again.",
  "setup.notice.cancelled": "You cancelled the sign-in on GitHub.",
  "setup.notice.dismiss": "Dismiss this notice",

  // ---- step 1: GitHub
  "setup.github.title": "Connect GitHub",
  "setup.github.lede":
    "With one click, I'll create a private GitHub app that's yours alone. One AI Memory uses it to read and write your memory and to recognize you when you sign in.",
  "setup.github.boxTitle": "One click on GitHub",
  "setup.github.boxText": "I'll take you to GitHub with everything filled in: press “Create GitHub App” and you'll come straight back here.",
  "setup.github.nameHint": "Every app on GitHub needs its own name: if GitHub says the name is already taken, just change it there. Any name will do.",
  "setup.github.create": "Create the app on GitHub",
  "setup.github.preparing": "Preparing the GitHub form…",
  "setup.github.canDoTitle": "What the app will be able to do",
  "setup.github.canDoText":
    "Read and write only the repository you choose in step 2, and recognize your account when you sign in. No passwords to copy, no tokens that expire.",
  "setup.github.owner": "You'll sign in with the GitHub account “{login}”, the one you named when deploying.",
  "setup.github.memoryLang": "Your memory will be written in English, file names included. For another language, switch it at the top before you continue.",
  "setup.owner.title": "Your GitHub username is missing",
  "setup.owner.text": "Only the GitHub account named during the deploy can set up the memory, but this Worker doesn't know it yet. Here's how to add it:",
  "setup.owner.step1": "In the Cloudflare dashboard, open Workers & Pages, then this Worker.",
  "setup.owner.step2": "Go to Settings → Variables and secrets and add the variable {name} with your GitHub username.",
  "setup.owner.step3": "Press Deploy to apply the change, then come back here.",
  "setup.owner.recheck": "Done, check again",
  "setup.wrongAccount.title": "The app ended up on the wrong account",
  "setup.wrongAccount.where": "GitHub created it under the account “{account}”.",
  "setup.wrongAccount.text": "Delete it, sign out of GitHub, sign in as “{login}” and try again below.",
  "setup.wrongAccount.textAny": "Delete it, sign out of GitHub, sign in with the right account and try again below.",
  "setup.wrongAccount.delete": "Delete the app created by mistake",
  "setup.appGone.title": "The app on GitHub no longer works",
  "setup.appGone.text": "The app you created earlier was deleted, or its key was revoked. Create it again with the button below.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Sign in with GitHub",
  "setup.signin.lede": "Your GitHub app is ready. Now sign in, so I know it's you and can prepare your memory.",
  "setup.signin.boxTitle": "One more click on GitHub",
  "setup.signin.boxText": "Sign in as “{login}” and authorize the app you just created: you'll come straight back here.",
  "setup.signin.boxTextAny": "Sign in with your GitHub account and authorize the app you just created: you'll come straight back here.",
  "setup.signin.button": "Sign in with GitHub to continue",

  // ---- step 2: the memory repository
  "setup.repo.title": "Where your memory lives",
  "setup.repo.lede": "Your memory is a folder of notes in a private GitHub repository. It's yours: open it, download it or delete it whenever you like.",
  "setup.repo.openGithub": "Open GitHub",
  "setup.repo.doneTag": "Done",
  "setup.repo.create.title": "Create the repository",
  "setup.repo.create.hint":
    "GitHub opens with the name and visibility already filled in: press “Create repository”. Already have a private repository for the memory? Skip to step 2.",
  "setup.repo.create.done": "{name} · private",
  "setup.repo.install.title": "Give the app access",
  "setup.repo.install.hint":
    "On GitHub, choose “Only select repositories”, tick the memory repository and, if you used the Deploy button, your copy of the project (one-ai-memory) so you can update with one click; then press “Install”.",
  "setup.repo.whatTitle": "What I'll put in it",
  "setup.repo.whatText":
    "Four starter files: who you are and your rules, the assistants' proposals, lessons learned and a template for projects. Change them whenever you like.",
  "setup.repo.auto": "As soon as you're back from GitHub, I'll take it from there.",
  "setup.repo.recheck": "Check again",
  "setup.repo.public.title": "The memory must be private",
  "setup.repo.public.text.one": "The app can see {n} repository, but it's public: your memory can't live where anyone can read it.",
  "setup.repo.public.text.other": "The app can see {n} repositories, but they're all public: your memory can't live where anyone can read it.",
  "setup.repo.public.fix":
    "Make the repository private on GitHub (Settings → General → Danger Zone → Change visibility → Private), or {create} and give the app access to that one only. Then press “Check again”.",
  "setup.repo.public.create": "create a new private one",
  "setup.repo.noRepo.title": "No repository selected",
  "setup.repo.noRepo.text":
    "You installed the app without giving it access to a repository. Open GitHub again, choose “Only select repositories” and tick the memory repository and, if you used the Deploy button, your copy of the project (one-ai-memory), to update with one click.",
  "setup.repo.allRepos.title": "The app can see all your repositories",
  "setup.repo.allRepos.text":
    "You installed the app with “All repositories”. To be safe, it should only see the memory repository and, if you used the Deploy button, your copy of the project. Here's how:",
  "setup.repo.allRepos.step1": "{open} on GitHub.",
  "setup.repo.allRepos.open": "Open the app's settings",
  "setup.repo.allRepos.step2":
    "Choose “Only select repositories” and tick the memory repository and, if you used the Deploy button, your copy of the project (one-ai-memory), to update with one click.",
  "setup.repo.allRepos.step3": "Press “Save”, then come back here and press “Check again”.",
  "setup.repo.wrongInstall.title": "App installed on the wrong account",
  "setup.repo.wrongInstall.text": "The app was installed on an account other than “{login}”. Open GitHub again and install it on your personal account, choosing the memory repository.",
  "setup.repo.wrongInstall.textAny": "The app was installed on an account other than yours. Open GitHub again and install it on your personal account, choosing the memory repository.",
  "setup.repo.checkFailed.title": "GitHub didn't answer",
  "setup.repo.checkFailed.text":
    "I couldn't check every repository the app can see, so I haven't picked the memory yet: one of them could be your copy of the project. Press “Check again” in a moment.",
  "setup.repo.tooMany.title": "The app can see too many repositories",
  "setup.repo.tooMany.text":
    "I look at no more than 8 to tell the memory apart from your copy of the project. On GitHub, leave the app only the memory repository and, if you used the Deploy button, your copy of the project, then press “Check again”.",
  "setup.repo.choose.title": "Which repository is the memory?",
  "setup.repo.choose.text": "The app can see more than one private repository: pick the one to keep your memory in.",
  "setup.repo.choose.button": "Use this repository",
  "setup.repo.choose.public.one": "I left out {n} public repository: the memory must be private.",
  "setup.repo.choose.public.other": "I left out {n} public repositories: the memory must be private.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Introduce yourself to your assistants",
  "setup.profile.lede": "I'll write this into your memory: every assistant reads it at the start of each conversation. You can change it whenever you like.",
  "setup.profile.name": "Your name",
  "setup.profile.namePlaceholder": "What should they call you?",
  "setup.profile.answerLanguage": "Language they reply in",
  "setup.profile.work": "What you do",
  "setup.profile.workPlaceholder": "For example: I build mobile and web apps",
  "setup.profile.rules": "Rules for every assistant",
  "setup.profile.addRule": "Add a rule of your own",
  "setup.profile.newRule": "Write the rule",
  "setup.profile.removeRule": "Remove this rule",
  "setup.profile.later": "You can change all of it later in Memory → {note}.",
  "setup.profile.skip": "Skip",
  "setup.profile.continue": "Continue",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "About me",
  "setup.memory.answerIn": "Answer in {language}.",
  "setup.memory.noSensitive": "Do not store sensitive data in the memory.",
  "setup.memory.projectRules": "Before proposing code, read the project's rules.",
  "setup.memory.concise": "Be concise: the answer first, then the details.",
  "setup.memory.language.it": "Italian",
  "setup.memory.language.en": "English",
  "setup.memory.language.es": "Spanish",
  "setup.memory.language.fr": "French",
  "setup.memory.language.de": "German",
  "setup.memory.language.pt": "Portuguese",
  "setup.memory.language.ja": "Japanese",
  "setup.memory.language.ko": "Korean",
  "setup.memory.language.zh": "Chinese",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Connect your assistants",
  "setup.connect.lede":
    "Your memory is ready. Pick an assistant and follow the steps: once per assistant is enough, and you can add more later from Connections.",
  "setup.connect.finish": "Done, open my memory",
};
