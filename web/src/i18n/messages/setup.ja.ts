/** Japanese texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupJa: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "セットアップ · One AI Memory",
  "setup.top.duration": "セットアップ · 約3分",
  "setup.top.language": "表示言語",
  "setup.newTab": "（新しいタブで開きます）",
  "setup.eyebrow": "ステップ {n} / 4",

  // ---- the rail on the left
  "setup.rail.title": "セットアップ",
  "setup.rail.lede": "4つのステップ。お使いのコンピューターには何もインストールしません。",
  "setup.rail.steps": "セットアップの手順",
  "setup.rail.done": "（完了）",
  "setup.rail.note": "必要なのは GitHub アカウントだけです。途中でやめても、次回はここから再開できます。",
  "setup.step1.name": "GitHub を接続",
  "setup.step1.sub": "GitHub でワンクリック",
  "setup.step1.subDone": "アプリ「{name}」を作成しました",
  "setup.step2.name": "メモリを作成",
  "setup.step2.sub": "あなた専用の非公開リポジトリ",
  "setup.step2.subDone": "{repo} · 初期ファイル4つ",
  "setup.step3.name": "自己紹介",
  "setup.step3.sub": "あなたについて、全員へのルール",
  "setup.step4.name": "アシスタントを接続",
  "setup.step4.sub": "Claude、ChatGPT、Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "GitHub へのリクエストの有効期限が切れました。もう一度お試しください。",
  "setup.notice.failed": "GitHub とのやり取り中に問題が起きました。もう一度お試しください。",
  "setup.notice.denied": "サインインした GitHub アカウントは許可されたものではありません。GitHub からサインアウトし、「{login}」でサインインしてください。",
  "setup.notice.deniedAny": "サインインした GitHub アカウントには、このメモリをセットアップする権限がありません。",
  "setup.notice.signinExpired": "サインインの有効期限が切れたか、別のタブで開始されました。もう一度お試しください。",
  "setup.notice.cancelled": "GitHub でのサインインをキャンセルしました。",
  "setup.notice.dismiss": "このお知らせを閉じる",

  // ---- step 1: GitHub
  "setup.github.title": "GitHub を接続",
  "setup.github.lede":
    "ワンクリックで、あなただけの非公開 GitHub アプリを作成します。One AI Memory はこれを使って、メモリの読み書きと、サインイン時の本人確認を行います。",
  "setup.github.boxTitle": "GitHub でワンクリック",
  "setup.github.boxText": "必要事項を入力済みの GitHub にご案内します。「Create GitHub App」を押すと、すぐここに戻ります。",
  "setup.github.nameHint": "GitHub のアプリにはそれぞれ固有の名前が必要です。すでに使われていると表示されたら、GitHub 上で名前を変えるだけで大丈夫です。名前は何でもかまいません。",
  "setup.github.create": "GitHub でアプリを作成",
  "setup.github.preparing": "GitHub のフォームを準備中…",
  "setup.github.canDoTitle": "このアプリにできること",
  "setup.github.canDoText":
    "ステップ2で選ぶリポジトリの読み書きと、サインイン時のアカウント確認だけです。コピーするパスワードも、期限切れになるトークンもありません。",
  "setup.github.owner": "GitHub アカウント「{login}」でサインインします。デプロイ時に指定したアカウントです。",
  "setup.github.memoryLang": "メモリは日本語で書かれます（ファイル名も含みます）。別の言語にしたい場合は、続ける前に上部で切り替えてください。",
  "setup.owner.title": "GitHub のユーザー名がありません",
  "setup.owner.text": "メモリをセットアップできるのは、デプロイ時に指定した GitHub アカウントだけですが、この Worker はまだそれを知りません。追加の手順は次のとおりです：",
  "setup.owner.step1": "Cloudflare のダッシュボードで Workers & Pages を開き、この Worker を選びます。",
  "setup.owner.step2": "Settings → Variables and secrets に進み、変数 {name} に GitHub のユーザー名を追加します。",
  "setup.owner.step3": "Deploy を押して反映し、ここに戻ります。",
  "setup.owner.recheck": "完了、もう一度確認",
  "setup.wrongAccount.title": "アプリが別のアカウントに作成されました",
  "setup.wrongAccount.where": "GitHub は、アカウント「{account}」の下に作成しました。",
  "setup.wrongAccount.text": "アプリを削除し、GitHub からサインアウトして「{login}」でサインインし、下からもう一度試してください。",
  "setup.wrongAccount.textAny": "アプリを削除し、GitHub からサインアウトして正しいアカウントでサインインし、下からもう一度試してください。",
  "setup.wrongAccount.delete": "誤って作成したアプリを削除",
  "setup.appGone.title": "GitHub のアプリが使えなくなりました",
  "setup.appGone.text": "以前作成したアプリが削除されたか、鍵が無効になりました。下のボタンでもう一度作成してください。",

  // ---- step 1 bis: sign in
  "setup.signin.title": "GitHub でサインイン",
  "setup.signin.lede": "GitHub アプリの準備ができました。次はサインインして、あなた本人であることを確認し、メモリの準備を進めます。",
  "setup.signin.boxTitle": "GitHub でもう一度クリック",
  "setup.signin.boxText": "「{login}」でサインインし、いま作成したアプリを許可してください。すぐここに戻ります。",
  "setup.signin.boxTextAny": "ご自分の GitHub アカウントでサインインし、いま作成したアプリを許可してください。すぐここに戻ります。",
  "setup.signin.button": "GitHub でサインインして続ける",

  // ---- step 2: the memory repository
  "setup.repo.title": "メモリの保存場所",
  "setup.repo.lede": "メモリは、非公開の GitHub リポジトリにあるノートのフォルダです。あなた自身のもので、いつでも開いたり、ダウンロードしたり、削除したりできます。",
  "setup.repo.openGithub": "GitHub を開く",
  "setup.repo.doneTag": "完了",
  "setup.repo.create.title": "リポジトリを作成",
  "setup.repo.create.hint":
    "名前と公開設定を入力済みの GitHub が開きます。「Create repository」を押してください。メモリ用の非公開リポジトリがすでにある場合は、ステップ2へ進んでください。",
  "setup.repo.create.done": "{name} · 非公開",
  "setup.repo.install.title": "アプリにアクセスを許可",
  "setup.repo.install.hint":
    "GitHub で「Only select repositories」を選び、メモリのリポジトリにチェックを入れます。Deploy ボタンを使った場合は、ワンクリックでアップデートできるよう、プロジェクトのコピー（one-ai-memory）にもチェックを入れ、「Install」を押してください。",
  "setup.repo.whatTitle": "作成するもの",
  "setup.repo.whatText":
    "初期ファイルが4つ：あなたについてとルール、アシスタントからの提案、学んだこと、プロジェクトのテンプレートです。いつでも変更できます。",
  "setup.repo.auto": "GitHub から戻ったら、あとはこちらで進めます。",
  "setup.repo.recheck": "もう一度確認",
  "setup.repo.public.title": "メモリは非公開である必要があります",
  "setup.repo.public.text.one": "アプリが見えるリポジトリは{n}件ですが、公開されています。メモリを誰でも読める場所に置くことはできません。",
  "setup.repo.public.text.other": "アプリが見えるリポジトリは{n}件ですが、すべて公開されています。メモリを誰でも読める場所に置くことはできません。",
  "setup.repo.public.fix":
    "GitHub でリポジトリを非公開にする（Settings → General → Danger Zone → Change visibility → Private）か、{create}して、アプリにはそのリポジトリだけへのアクセスを許可してください。そのあと「もう一度確認」を押します。",
  "setup.repo.public.create": "新しい非公開リポジトリを作成",
  "setup.repo.noRepo.title": "リポジトリが選ばれていません",
  "setup.repo.noRepo.text":
    "リポジトリへのアクセスを許可せずにアプリをインストールしました。GitHub をもう一度開き、「Only select repositories」を選んで、メモリのリポジトリにチェックを入れてください。Deploy ボタンを使った場合は、ワンクリックでアップデートできるよう、プロジェクトのコピー（one-ai-memory）にもチェックを入れます。",
  "setup.repo.allRepos.title": "アプリがすべてのリポジトリを見られる状態です",
  "setup.repo.allRepos.text":
    "「All repositories」でアプリをインストールしています。安全のため、見えるのはメモリのリポジトリと、Deploy ボタンを使った場合はプロジェクトのコピーだけにしてください。手順は次のとおりです：",
  "setup.repo.allRepos.step1": "GitHub で{open}。",
  "setup.repo.allRepos.open": "アプリの設定を開きます",
  "setup.repo.allRepos.step2":
    "「Only select repositories」を選び、メモリのリポジトリにチェックを入れます。Deploy ボタンを使った場合は、ワンクリックでアップデートできるよう、プロジェクトのコピー（one-ai-memory）にもチェックを入れます。",
  "setup.repo.allRepos.step3": "「Save」を押し、ここに戻って「もう一度確認」を押します。",
  "setup.repo.wrongInstall.title": "アプリが別のアカウントにインストールされています",
  "setup.repo.wrongInstall.text": "アプリが「{login}」以外のアカウントにインストールされました。GitHub をもう一度開き、ご自分の個人アカウントにメモリのリポジトリを選んでインストールしてください。",
  "setup.repo.wrongInstall.textAny": "アプリがあなた以外のアカウントにインストールされました。GitHub をもう一度開き、ご自分の個人アカウントにメモリのリポジトリを選んでインストールしてください。",
  "setup.repo.checkFailed.title": "GitHub から応答がありません",
  "setup.repo.checkFailed.text":
    "アプリが見えるすべてのリポジトリを確認できなかったため、まだメモリを選んでいません。そのうち1つがプロジェクトのコピーかもしれないからです。少ししてから「もう一度確認」を押してください。",
  "setup.repo.tooMany.title": "アプリが見えるリポジトリが多すぎます",
  "setup.repo.tooMany.text":
    "メモリとプロジェクトのコピーを区別するために調べるのは、8件までです。GitHub で、アプリに見せるのをメモリのリポジトリと（Deploy ボタンを使った場合は）プロジェクトのコピーだけにして、「もう一度確認」を押してください。",
  "setup.repo.choose.title": "どのリポジトリがメモリですか？",
  "setup.repo.choose.text": "アプリが見える非公開リポジトリが複数あります。メモリを置くものを選んでください。",
  "setup.repo.choose.button": "このリポジトリを使う",
  "setup.repo.choose.public.one": "公開リポジトリ{n}件は除外しました。メモリは非公開である必要があります。",
  "setup.repo.choose.public.other": "公開リポジトリ{n}件は除外しました。メモリは非公開である必要があります。",

  // ---- step 3: introduce yourself
  "setup.profile.title": "アシスタントに自己紹介",
  "setup.profile.lede": "これをあなたのメモリに書き込みます。すべてのアシスタントが、毎回の会話の始めに読みます。いつでも変更できます。",
  "setup.profile.name": "お名前",
  "setup.profile.namePlaceholder": "何と呼んでほしいですか？",
  "setup.profile.answerLanguage": "返答に使う言語",
  "setup.profile.work": "お仕事",
  "setup.profile.workPlaceholder": "例：モバイルアプリとウェブアプリを作っています",
  "setup.profile.rules": "すべてのアシスタントへのルール",
  "setup.profile.addRule": "自分のルールを追加",
  "setup.profile.newRule": "ルールを書く",
  "setup.profile.removeRule": "このルールを削除",
  "setup.profile.later": "これらはすべて、あとから「メモリ → {note}」で変更できます。",
  "setup.profile.skip": "スキップ",
  "setup.profile.continue": "続ける",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "私について",
  "setup.memory.answerIn": "{language}で答えてください。",
  "setup.memory.noSensitive": "機密データをメモリに保存しないでください。",
  "setup.memory.projectRules": "コードを提案する前に、プロジェクトのルールを読んでください。",
  "setup.memory.concise": "簡潔に：まず答え、そのあとに詳細を。",
  "setup.memory.language.it": "イタリア語",
  "setup.memory.language.en": "英語",
  "setup.memory.language.es": "スペイン語",
  "setup.memory.language.fr": "フランス語",
  "setup.memory.language.de": "ドイツ語",
  "setup.memory.language.pt": "ポルトガル語",
  "setup.memory.language.ja": "日本語",
  "setup.memory.language.ko": "韓国語",
  "setup.memory.language.zh": "中国語",

  // ---- step 4: connect the assistants
  "setup.connect.title": "アシスタントを接続",
  "setup.connect.lede":
    "メモリの準備ができました。アシスタントを選んで手順に従ってください。接続はアシスタントごとに1回で済み、あとから「接続」でいくつでも追加できます。",
  "setup.connect.finish": "完了、メモリを開く",
};
