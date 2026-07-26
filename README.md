# Summery

커밋 히스토리를 [Claude Code](https://claude.com/claude-code)로 요약해서 로컬 마크다운, Notion으로 저장하는 macOS/Windows 데스크톱 앱입니다.

## 주요 기능

- 여러 개의 git 저장소를 등록하고, 날짜별 커밋을 모아서 조회
- Claude Code로 커밋 로그 + 핵심 diff를 한국어/영어 요약으로 생성 (생성 후 직접 수정 가능)
- 요약을 마크다운 파일로 로컬 저장 (동일 이름 파일이 있으면 자동으로 `(1)`, `(2)`처럼 번호가 붙어 덮어쓰지 않음)
- Notion 데이터베이스에 페이지로 업로드 (제목이 겹치면 마찬가지로 번호가 붙음)
- 매일 지정한 시간에 등록된 저장소들을 대상으로 자동 요약 → 저장(+선택 시 Notion 업로드)까지 수행하는 자동화. 켜두면 로그인 시 자동 실행되도록 등록되고, 창을 닫아도 트레이에서 백그라운드로 계속 동작

## 사전 준비

- **Claude Code CLI 설치 필수**: 요약 생성은 로컬에 설치된 `claude` 명령어를 그대로 호출합니다. [Claude Code](https://claude.com/claude-code)를 먼저 설치하고, 터미널에서 `claude` 명령어가 실행되는지 확인하세요.
- **(선택) Notion 연동**: Notion에 업로드하려면 [Notion Integration](https://www.notion.so/my-integrations)을 만들어 Integration Token을 발급받고, 요약을 저장할 데이터베이스를 그 Integration과 공유해야 합니다.

## 설치

[GitHub Releases](https://github.com/zeroh0/summery-client/releases)에서 최신 버전의 설치 파일을 받으세요.

- **Windows**: `summery-client-{버전}-setup.exe` 실행
- **macOS**: `summery-client-{버전}.dmg` 실행 후 Applications로 드래그

> 이 앱은 아직 코드 서명이 되어 있지 않아, 브라우저로 다운로드하면 OS가 "알 수 없는 게시자"로 인식해 경고를 띄웁니다. 아래 방법으로 열어주세요.
>
> - **macOS**: "손상된 파일이므로 열 수 없습니다"라고 뜨면 → 앱 아이콘을 **우클릭 → 열기**를 선택하고, 다시 뜨는 확인창에서도 **열기**를 누르세요. (더블클릭으로 그냥 실행하면 계속 차단됩니다.)
> - **Windows**: 설치 시 "Windows에서 PC를 보호했습니다" 같은 SmartScreen 경고가 뜨면 → **추가 정보** 클릭 → **실행** 버튼을 누르세요.

## 사용법

1. **저장소 선택**: "저장소 추가"로 로컬 git 저장소를 하나 이상 등록합니다.
2. **커밋 범위**: 날짜와 요약 언어(한국어/English)를 고른 뒤 "커밋 조회"를 누르면 등록된 저장소별 커밋 개수가 표시됩니다.
3. **요약 생성**: "요약 생성"을 누르면 Claude Code가 커밋 로그와 핵심 diff를 바탕으로 마크다운 요약을 만듭니다. 생성된 내용은 미리보기 영역에서 바로 수정할 수 있습니다.
4. **저장**: 저장 폴더와 파일명을 지정하고 "마크다운으로 저장"을 누르면 로컬에 저장됩니다.
5. **Notion 업로드**: 상단 "자동화" 섹션에서 Notion Integration Token과 데이터베이스를 먼저 연결한 뒤, "Notion에 업로드"를 누르면 같은 요약이 Notion 페이지로 올라갑니다.
6. **자동화**: 상단 "자동화" 섹션에서 사용을 켜고 실행 시간을 지정하면, 매일 그 시간에 등록된 저장소들을 대상으로 당일 커밋 요약을 자동으로 생성해 저장합니다. "Notion에도 자동 업로드"를 함께 켜면 저장과 동시에 Notion에도 올라갑니다. "지금 실행" 버튼으로 즉시 한 번 실행해볼 수도 있습니다.

## 개발

### 설치

```bash
$ npm install
```

### 개발 서버 실행

```bash
$ npm run dev
```

### 빌드

```bash
# Windows
$ npm run build:win

# macOS
$ npm run build:mac
```

`v0.1.2`처럼 `v`로 시작하는 태그를 push하면 GitHub Actions가 Windows/macOS 빌드를 각각 만들어 GitHub Releases에 초안(draft)으로 올립니다. 초안을 열어 첨부 파일을 확인한 뒤 "Publish release"를 눌러야 공개됩니다.
