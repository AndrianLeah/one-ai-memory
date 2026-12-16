/** Korean texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupKo: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "설정 · One AI Memory",
  "setup.top.duration": "설정 · 약 3분",
  "setup.top.language": "인터페이스 언어",
  "setup.newTab": "(새 탭에서 열림)",
  "setup.eyebrow": "4단계 중 {n}단계",

  // ---- the rail on the left
  "setup.rail.title": "설정",
  "setup.rail.lede": "네 단계예요. 컴퓨터에 설치할 것은 없어요.",
  "setup.rail.steps": "설정 단계",
  "setup.rail.done": "(완료)",
  "setup.rail.note": "필요한 것은 GitHub 계정뿐이에요. 중간에 멈춰도 다음에 여기서 이어서 할 수 있어요.",
  "setup.step1.name": "GitHub 연결",
  "setup.step1.sub": "GitHub에서 클릭 한 번",
  "setup.step1.subDone": "앱 “{name}”을(를) 만들었어요",
  "setup.step2.name": "메모리 만들기",
  "setup.step2.sub": "나만의 비공개 저장소",
  "setup.step2.subDone": "{repo} · 시작 파일 4개",
  "setup.step3.name": "자기소개",
  "setup.step3.sub": "나는 누구인지, 모두에게 적용할 규칙",
  "setup.step4.name": "어시스턴트 연결",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "GitHub 요청이 만료됐어요. 다시 시도하세요.",
  "setup.notice.failed": "GitHub와 통신하는 중 문제가 생겼어요. 다시 시도하세요.",
  "setup.notice.denied": "로그인한 GitHub 계정이 허용된 계정이 아니에요. GitHub에서 로그아웃한 다음 “{login}” 계정으로 로그인하세요.",
  "setup.notice.deniedAny": "로그인한 GitHub 계정은 이 메모리를 설정할 수 없어요.",
  "setup.notice.signinExpired": "로그인이 만료되었거나 다른 탭에서 시작되었어요. 다시 시도하세요.",
  "setup.notice.cancelled": "GitHub에서 로그인을 취소했어요.",
  "setup.notice.dismiss": "이 알림 닫기",

  // ---- step 1: GitHub
  "setup.github.title": "GitHub 연결",
  "setup.github.lede":
    "클릭 한 번으로 나만 쓰는 비공개 GitHub 앱을 만들어요. One AI Memory는 이 앱으로 메모리를 읽고 쓰고, 로그인할 때 나를 알아봐요.",
  "setup.github.boxTitle": "GitHub에서 클릭 한 번",
  "setup.github.boxText": "모든 내용이 채워진 GitHub 화면으로 안내해요. “Create GitHub App”을 누르면 바로 여기로 돌아와요.",
  "setup.github.nameHint": "GitHub의 앱은 저마다 이름이 달라야 해요. 이미 쓰는 이름이라고 하면 GitHub에서 그냥 바꾸세요. 어떤 이름이든 괜찮아요.",
  "setup.github.create": "GitHub에서 앱 만들기",
  "setup.github.preparing": "GitHub 양식을 준비하는 중…",
  "setup.github.canDoTitle": "앱이 할 수 있는 일",
  "setup.github.canDoText":
    "2단계에서 고른 저장소만 읽고 쓰며, 로그인할 때 내 계정을 알아봐요. 복사할 비밀번호도, 만료되는 토큰도 없어요.",
  "setup.github.owner": "배포할 때 지정한 GitHub 계정 “{login}”으로 로그인하게 돼요.",
  "setup.github.memoryLang": "메모리는 파일 이름을 포함해 한국어로 작성돼요. 다른 언어를 원하면 계속하기 전에 위쪽에서 바꾸세요.",
  "setup.owner.title": "GitHub 사용자 이름이 없어요",
  "setup.owner.text": "배포할 때 지정한 GitHub 계정만 메모리를 설정할 수 있는데, 이 Worker가 아직 그 계정을 몰라요. 추가하는 방법은 다음과 같아요:",
  "setup.owner.step1": "Cloudflare 대시보드에서 Workers & Pages를 열고, 이 Worker를 선택하세요.",
  "setup.owner.step2": "Settings → Variables and secrets로 가서 변수 {name}을(를) 추가하고 GitHub 사용자 이름을 넣으세요.",
  "setup.owner.step3": "Deploy를 눌러 변경을 적용한 다음 여기로 돌아오세요.",
  "setup.owner.recheck": "완료, 다시 확인",
  "setup.wrongAccount.title": "앱이 다른 계정에 만들어졌어요",
  "setup.wrongAccount.where": "GitHub가 “{account}” 계정에 만들었어요.",
  "setup.wrongAccount.text": "앱을 삭제하고 GitHub에서 로그아웃한 다음, “{login}” 계정으로 로그인해서 아래에서 다시 시도하세요.",
  "setup.wrongAccount.textAny": "앱을 삭제하고 GitHub에서 로그아웃한 다음, 올바른 계정으로 로그인해서 아래에서 다시 시도하세요.",
  "setup.wrongAccount.delete": "잘못 만든 앱 삭제",
  "setup.appGone.title": "GitHub의 앱이 더 이상 작동하지 않아요",
  "setup.appGone.text": "이전에 만든 앱이 삭제되었거나 키가 해제됐어요. 아래 버튼으로 다시 만드세요.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "GitHub로 로그인",
  "setup.signin.lede": "GitHub 앱이 준비됐어요. 이제 로그인하세요. 그래야 나인 줄 알고 메모리를 준비할 수 있어요.",
  "setup.signin.boxTitle": "GitHub에서 한 번 더 클릭",
  "setup.signin.boxText": "“{login}” 계정으로 로그인하고 방금 만든 앱을 승인하세요. 바로 여기로 돌아와요.",
  "setup.signin.boxTextAny": "GitHub 계정으로 로그인하고 방금 만든 앱을 승인하세요. 바로 여기로 돌아와요.",
  "setup.signin.button": "GitHub로 로그인하고 계속",

  // ---- step 2: the memory repository
  "setup.repo.title": "메모리가 있는 곳",
  "setup.repo.lede": "메모리는 비공개 GitHub 저장소에 있는 노트 폴더예요. 내 것이라서 언제든 열고, 내려받고, 삭제할 수 있어요.",
  "setup.repo.openGithub": "GitHub 열기",
  "setup.repo.doneTag": "완료",
  "setup.repo.create.title": "저장소 만들기",
  "setup.repo.create.hint":
    "이름과 공개 범위가 채워진 GitHub 화면이 열려요. “Create repository”를 누르세요. 메모리용 비공개 저장소가 이미 있다면 2번으로 넘어가세요.",
  "setup.repo.create.done": "{name} · 비공개",
  "setup.repo.install.title": "앱에 접근 권한 주기",
  "setup.repo.install.hint":
    "GitHub에서 “Only select repositories”를 고르고 메모리 저장소를 체크하세요. Deploy 버튼을 썼다면 클릭 한 번으로 업데이트할 수 있게 프로젝트 사본(one-ai-memory)도 체크한 다음 “Install”을 누르세요.",
  "setup.repo.whatTitle": "저장소에 넣을 내용",
  "setup.repo.whatText":
    "시작 파일 네 개예요. 나는 누구이고 어떤 규칙이 있는지, 어시스턴트의 제안, 배운 점, 프로젝트 템플릿이에요. 언제든 바꿀 수 있어요.",
  "setup.repo.auto": "GitHub에서 돌아오면 나머지는 제가 이어서 할게요.",
  "setup.repo.recheck": "다시 확인",
  "setup.repo.public.title": "메모리는 비공개여야 해요",
  "setup.repo.public.text.one": "앱이 저장소 {n}개를 볼 수 있는데 공개 저장소예요. 누구나 읽을 수 있는 곳에는 메모리를 둘 수 없어요.",
  "setup.repo.public.text.other": "앱이 저장소 {n}개를 볼 수 있는데 모두 공개 저장소예요. 누구나 읽을 수 있는 곳에는 메모리를 둘 수 없어요.",
  "setup.repo.public.fix":
    "GitHub에서 저장소를 비공개로 바꾸거나(Settings → General → Danger Zone → Change visibility → Private), {create} 그 저장소에만 앱 접근 권한을 주세요. 그런 다음 “다시 확인”을 누르세요.",
  "setup.repo.public.create": "새 비공개 저장소를 만들고",
  "setup.repo.noRepo.title": "선택된 저장소가 없어요",
  "setup.repo.noRepo.text":
    "앱에 저장소 접근 권한을 주지 않고 설치했어요. GitHub를 다시 열어 “Only select repositories”를 고르고 메모리 저장소를 체크하세요. Deploy 버튼을 썼다면 클릭 한 번으로 업데이트할 수 있게 프로젝트 사본(one-ai-memory)도 체크하세요.",
  "setup.repo.allRepos.title": "앱이 내 모든 저장소를 볼 수 있어요",
  "setup.repo.allRepos.text":
    "앱을 “All repositories”로 설치했어요. 안전하게 쓰려면 앱은 메모리 저장소만, Deploy 버튼을 썼다면 프로젝트 사본까지만 볼 수 있어야 해요. 방법은 다음과 같아요:",
  "setup.repo.allRepos.step1": "GitHub에서 {open}.",
  "setup.repo.allRepos.open": "앱 설정 열기",
  "setup.repo.allRepos.step2":
    "“Only select repositories”를 고르고 메모리 저장소를 체크하세요. Deploy 버튼을 썼다면 클릭 한 번으로 업데이트할 수 있게 프로젝트 사본(one-ai-memory)도 체크하세요.",
  "setup.repo.allRepos.step3": "“Save”를 누른 다음 여기로 돌아와 “다시 확인”을 누르세요.",
  "setup.repo.wrongInstall.title": "앱이 다른 계정에 설치됐어요",
  "setup.repo.wrongInstall.text": "앱이 “{login}”이(가) 아닌 다른 계정에 설치됐어요. GitHub를 다시 열어 내 개인 계정에 설치하고 메모리 저장소를 고르세요.",
  "setup.repo.wrongInstall.textAny": "앱이 내 계정이 아닌 다른 계정에 설치됐어요. GitHub를 다시 열어 내 개인 계정에 설치하고 메모리 저장소를 고르세요.",
  "setup.repo.checkFailed.title": "GitHub가 응답하지 않았어요",
  "setup.repo.checkFailed.text":
    "앱이 볼 수 있는 저장소를 모두 확인하지 못해서 메모리를 아직 고르지 않았어요. 그중 하나가 프로젝트 사본일 수 있어요. 잠시 후 “다시 확인”을 누르세요.",
  "setup.repo.tooMany.title": "앱이 볼 수 있는 저장소가 너무 많아요",
  "setup.repo.tooMany.text":
    "메모리와 프로젝트 사본을 구분하려고 저장소를 최대 8개까지만 살펴봐요. GitHub에서 앱이 메모리 저장소만, Deploy 버튼을 썼다면 프로젝트 사본까지만 보게 한 다음 “다시 확인”을 누르세요.",
  "setup.repo.choose.title": "어느 저장소가 메모리인가요?",
  "setup.repo.choose.text": "앱이 비공개 저장소를 여러 개 볼 수 있어요. 메모리를 보관할 저장소를 고르세요.",
  "setup.repo.choose.button": "이 저장소 사용",
  "setup.repo.choose.public.one": "공개 저장소 {n}개는 제외했어요. 메모리는 비공개여야 해요.",
  "setup.repo.choose.public.other": "공개 저장소 {n}개는 제외했어요. 메모리는 비공개여야 해요.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "어시스턴트에게 나를 소개하세요",
  "setup.profile.lede": "이 내용을 메모리에 적어 둘게요. 모든 어시스턴트가 대화를 시작할 때마다 읽어요. 언제든 바꿀 수 있어요.",
  "setup.profile.name": "이름",
  "setup.profile.namePlaceholder": "어떻게 부르면 될까요?",
  "setup.profile.answerLanguage": "답변 언어",
  "setup.profile.work": "하는 일",
  "setup.profile.workPlaceholder": "예: 모바일과 웹 앱을 만들어요",
  "setup.profile.rules": "모든 어시스턴트에게 적용할 규칙",
  "setup.profile.addRule": "나만의 규칙 추가",
  "setup.profile.newRule": "규칙 작성",
  "setup.profile.removeRule": "이 규칙 삭제",
  "setup.profile.later": "나중에 메모리 → {note}에서 모두 바꿀 수 있어요.",
  "setup.profile.skip": "건너뛰기",
  "setup.profile.continue": "계속",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "나에 대해",
  "setup.memory.answerIn": "{language}(으)로 답하세요.",
  "setup.memory.noSensitive": "민감한 데이터를 메모리에 저장하지 마세요.",
  "setup.memory.projectRules": "코드를 제안하기 전에 프로젝트의 규칙을 읽으세요.",
  "setup.memory.concise": "간결하게 답하세요. 답을 먼저, 자세한 설명은 그다음에.",
  "setup.memory.language.it": "이탈리아어",
  "setup.memory.language.en": "영어",
  "setup.memory.language.es": "스페인어",
  "setup.memory.language.fr": "프랑스어",
  "setup.memory.language.de": "독일어",
  "setup.memory.language.pt": "포르투갈어",
  "setup.memory.language.ja": "일본어",
  "setup.memory.language.ko": "한국어",
  "setup.memory.language.zh": "중국어",

  // ---- step 4: connect the assistants
  "setup.connect.title": "어시스턴트 연결",
  "setup.connect.lede":
    "메모리가 준비됐어요. 어시스턴트를 고르고 단계를 따라 하세요. 어시스턴트마다 한 번이면 되고, 나중에 연결 화면에서 더 추가할 수 있어요.",
  "setup.connect.finish": "완료, 내 메모리 열기",
};
