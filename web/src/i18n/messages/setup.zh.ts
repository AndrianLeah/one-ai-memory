/** Simplified Chinese texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupZh: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "设置 · One AI Memory",
  "setup.top.duration": "设置 · 约3分钟",
  "setup.top.language": "界面语言",
  "setup.newTab": "（在新标签页中打开）",
  "setup.eyebrow": "第 {n} 步，共 4 步",

  // ---- the rail on the left
  "setup.rail.title": "设置",
  "setup.rail.lede": "四个步骤，无需在你的电脑上安装任何东西。",
  "setup.rail.steps": "设置步骤",
  "setup.rail.done": "（已完成）",
  "setup.rail.note": "你只需要一个 GitHub 账户。如果中途停下，下次会从这里继续。",
  "setup.step1.name": "连接 GitHub",
  "setup.step1.sub": "在 GitHub 上点一下",
  "setup.step1.subDone": "已创建应用“{name}”",
  "setup.step2.name": "创建记忆",
  "setup.step2.sub": "你自己的私有仓库",
  "setup.step2.subDone": "{repo} · 4个初始文件",
  "setup.step3.name": "自我介绍",
  "setup.step3.sub": "你是谁，给所有助手的规则",
  "setup.step4.name": "连接你的助手",
  "setup.step4.sub": "Claude、ChatGPT、Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "发给 GitHub 的请求已过期：请重试。",
  "setup.notice.failed": "与 GitHub 通信时出了问题：请重试。",
  "setup.notice.denied": "你登录的 GitHub 账户不是指定的账户：请退出 GitHub，并以“{login}”登录。",
  "setup.notice.deniedAny": "你登录的 GitHub 账户无权设置此记忆。",
  "setup.notice.signinExpired": "登录已过期，或是在另一个标签页中发起的：请重试。",
  "setup.notice.cancelled": "你在 GitHub 上取消了登录。",
  "setup.notice.dismiss": "关闭此通知",

  // ---- step 1: GitHub
  "setup.github.title": "连接 GitHub",
  "setup.github.lede":
    "点一下，我就会创建一个只属于你的私有 GitHub 应用。One AI Memory 用它来读写你的记忆，并在你登录时确认是你本人。",
  "setup.github.boxTitle": "在 GitHub 上点一下",
  "setup.github.boxText": "我会带你到已填好所有内容的 GitHub：点“Create GitHub App”，就会直接回到这里。",
  "setup.github.nameHint": "GitHub 上的每个应用都需要自己的名称：如果 GitHub 提示名称已被占用，在那里改一下即可。任何名称都行。",
  "setup.github.create": "在 GitHub 上创建应用",
  "setup.github.preparing": "正在准备 GitHub 表单…",
  "setup.github.canDoTitle": "这个应用能做什么",
  "setup.github.canDoText":
    "只能读写你在第2步中选择的仓库，并在你登录时确认你的账户。不用复制密码，也没有会过期的令牌。",
  "setup.github.owner": "你将用 GitHub 账户“{login}”登录，也就是你部署时填写的那个账户。",
  "setup.github.memoryLang": "你的记忆将用中文书写，文件名也是。如需其他语言，请在继续之前在顶部切换。",
  "setup.owner.title": "缺少你的 GitHub 用户名",
  "setup.owner.text": "只有部署时指定的 GitHub 账户才能设置记忆，但这个 Worker 还不知道它。添加方法如下：",
  "setup.owner.step1": "在 Cloudflare 控制台中打开 Workers & Pages，然后打开这个 Worker。",
  "setup.owner.step2": "进入 Settings → Variables and secrets，添加变量 {name}，值为你的 GitHub 用户名。",
  "setup.owner.step3": "点 Deploy 使更改生效，然后回到这里。",
  "setup.owner.recheck": "已完成，再检查一次",
  "setup.wrongAccount.title": "应用创建到了错误的账户下",
  "setup.wrongAccount.where": "GitHub 把它创建在了账户“{account}”下。",
  "setup.wrongAccount.text": "请删除它，退出 GitHub，以“{login}”登录，然后在下方重试。",
  "setup.wrongAccount.textAny": "请删除它，退出 GitHub，用正确的账户登录，然后在下方重试。",
  "setup.wrongAccount.delete": "删除误建的应用",
  "setup.appGone.title": "GitHub 上的应用已无法使用",
  "setup.appGone.text": "你之前创建的应用已被删除，或其密钥已被撤销。请用下方按钮重新创建。",

  // ---- step 1 bis: sign in
  "setup.signin.title": "使用 GitHub 登录",
  "setup.signin.lede": "你的 GitHub 应用已就绪。现在请登录，让我确认是你本人，并准备好你的记忆。",
  "setup.signin.boxTitle": "在 GitHub 上再点一下",
  "setup.signin.boxText": "以“{login}”登录，并授权你刚创建的应用：你会直接回到这里。",
  "setup.signin.boxTextAny": "用你的 GitHub 账户登录，并授权你刚创建的应用：你会直接回到这里。",
  "setup.signin.button": "使用 GitHub 登录并继续",

  // ---- step 2: the memory repository
  "setup.repo.title": "你的记忆存放在哪里",
  "setup.repo.lede": "你的记忆是一个私有 GitHub 仓库中的笔记文件夹。它属于你：随时可以打开、下载或删除。",
  "setup.repo.openGithub": "打开 GitHub",
  "setup.repo.doneTag": "已完成",
  "setup.repo.create.title": "创建仓库",
  "setup.repo.create.hint":
    "GitHub 会打开，名称和可见性已填好：点“Create repository”。已经有用于记忆的私有仓库？直接跳到第2步。",
  "setup.repo.create.done": "{name} · 私有",
  "setup.repo.install.title": "授予应用访问权限",
  "setup.repo.install.hint":
    "在 GitHub 上选择“Only select repositories”，勾选记忆仓库；如果你用了 Deploy 按钮，也勾选你的项目副本（one-ai-memory），这样就能一键更新；然后点“Install”。",
  "setup.repo.whatTitle": "我会放进去什么",
  "setup.repo.whatText":
    "四个初始文件：你是谁和你的规则、助手的提案、经验教训，以及项目模板。你随时可以修改。",
  "setup.repo.auto": "你从 GitHub 一回来，我就接着处理。",
  "setup.repo.recheck": "再检查一次",
  "setup.repo.public.title": "记忆必须是私有的",
  "setup.repo.public.text.one": "应用能看到{n}个仓库，但它是公开的：你的记忆不能放在任何人都能读到的地方。",
  "setup.repo.public.text.other": "应用能看到{n}个仓库，但它们都是公开的：你的记忆不能放在任何人都能读到的地方。",
  "setup.repo.public.fix":
    "请在 GitHub 上把仓库设为私有（Settings → General → Danger Zone → Change visibility → Private），或者{create}，并只授予应用访问它的权限。然后点“再检查一次”。",
  "setup.repo.public.create": "新建一个私有仓库",
  "setup.repo.noRepo.title": "没有选择仓库",
  "setup.repo.noRepo.text":
    "你安装应用时没有授予它任何仓库的访问权限。请再次打开 GitHub，选择“Only select repositories”，勾选记忆仓库；如果你用了 Deploy 按钮，也勾选你的项目副本（one-ai-memory），以便一键更新。",
  "setup.repo.allRepos.title": "应用能看到你所有的仓库",
  "setup.repo.allRepos.text":
    "你安装应用时选了“All repositories”。为安全起见，它应该只能看到记忆仓库；如果你用了 Deploy 按钮，还有你的项目副本。方法如下：",
  "setup.repo.allRepos.step1": "在 GitHub 上{open}。",
  "setup.repo.allRepos.open": "打开应用的设置",
  "setup.repo.allRepos.step2":
    "选择“Only select repositories”，勾选记忆仓库；如果你用了 Deploy 按钮，也勾选你的项目副本（one-ai-memory），以便一键更新。",
  "setup.repo.allRepos.step3": "点“Save”，然后回到这里点“再检查一次”。",
  "setup.repo.wrongInstall.title": "应用安装到了错误的账户",
  "setup.repo.wrongInstall.text": "应用被安装到了“{login}”之外的账户。请再次打开 GitHub，把它安装到你的个人账户，并选择记忆仓库。",
  "setup.repo.wrongInstall.textAny": "应用被安装到了你本人之外的账户。请再次打开 GitHub，把它安装到你的个人账户，并选择记忆仓库。",
  "setup.repo.checkFailed.title": "GitHub 没有响应",
  "setup.repo.checkFailed.text":
    "我无法检查应用能看到的所有仓库，所以还没有选定记忆仓库：其中一个可能是你的项目副本。请稍后点“再检查一次”。",
  "setup.repo.tooMany.title": "应用能看到的仓库太多",
  "setup.repo.tooMany.text":
    "为了区分记忆仓库和你的项目副本，我最多只查看8个。请在 GitHub 上只留给应用记忆仓库；如果你用了 Deploy 按钮，再加上你的项目副本，然后点“再检查一次”。",
  "setup.repo.choose.title": "哪个仓库是记忆？",
  "setup.repo.choose.text": "应用能看到不止一个私有仓库：请选一个用来存放你的记忆。",
  "setup.repo.choose.button": "使用这个仓库",
  "setup.repo.choose.public.one": "我排除了{n}个公开仓库：记忆必须是私有的。",
  "setup.repo.choose.public.other": "我排除了{n}个公开仓库：记忆必须是私有的。",

  // ---- step 3: introduce yourself
  "setup.profile.title": "向你的助手介绍自己",
  "setup.profile.lede": "我会把这些写进你的记忆：每个助手在每次对话开始时都会读到。你随时可以修改。",
  "setup.profile.name": "你的名字",
  "setup.profile.namePlaceholder": "希望他们怎么称呼你？",
  "setup.profile.answerLanguage": "回答所用的语言",
  "setup.profile.work": "你的工作",
  "setup.profile.workPlaceholder": "例如：我开发移动应用和网页应用",
  "setup.profile.rules": "给所有助手的规则",
  "setup.profile.addRule": "添加你自己的规则",
  "setup.profile.newRule": "写下规则",
  "setup.profile.removeRule": "删除此规则",
  "setup.profile.later": "以上内容之后都可以在“记忆 → {note}”中修改。",
  "setup.profile.skip": "跳过",
  "setup.profile.continue": "继续",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "关于我",
  "setup.memory.answerIn": "请用{language}回答。",
  "setup.memory.noSensitive": "不要把敏感数据存入记忆。",
  "setup.memory.projectRules": "在建议代码之前，先阅读项目的规则。",
  "setup.memory.concise": "回答简洁：先给结论，再说细节。",
  "setup.memory.language.it": "意大利语",
  "setup.memory.language.en": "英语",
  "setup.memory.language.es": "西班牙语",
  "setup.memory.language.fr": "法语",
  "setup.memory.language.de": "德语",
  "setup.memory.language.pt": "葡萄牙语",
  "setup.memory.language.ja": "日语",
  "setup.memory.language.ko": "韩语",
  "setup.memory.language.zh": "中文",

  // ---- step 4: connect the assistants
  "setup.connect.title": "连接你的助手",
  "setup.connect.lede":
    "你的记忆已就绪。选一个助手并按步骤操作：每个助手只需做一次，之后你还可以在“连接”中添加更多。",
  "setup.connect.finish": "完成，打开我的记忆",
};
