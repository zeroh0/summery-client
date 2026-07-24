import type { CommitInfo, GenerateSummaryPayload } from '../shared/types'

type BuildPromptOptions = GenerateSummaryPayload

function formatCommits(commits: CommitInfo[]): string {
  return commits
    .map((c) => {
      const indentedMessage = c.message.split('\n').join('\n  ')
      return `- ${c.date} | ${c.hash.slice(0, 7)} | ${c.author}\n  ${indentedMessage}`
    })
    .join('\n')
}

export function buildSummaryPrompt({ projectName, commits, language }: BuildPromptOptions): string {
  const commitLines = formatCommits(commits)

  if (language === 'en') {
    return `You are an assistant that organizes a software project's commit history.
Below is the git commit list for the "${projectName}" project. Analyze these commits and write a well-organized markdown changelog for humans to read.

Requirements:
- Start with the title "# ${projectName} Changelog"
- Group commits into meaningful sections (Features, Fixes, Refactoring, Docs, etc.)
- Summarize what changed and why in concise sentences, appending each entry's commit hash as \`(hash)\`
- Write natural sentences instead of just listing raw commit messages
- Output markdown only, with no extra commentary or surrounding code block

Commit list:
${commitLines}`
  }

  return `너는 소프트웨어 프로젝트의 커밋 히스토리를 정리하는 어시스턴트야.
아래는 "${projectName}" 프로젝트의 git 커밋 목록이야. 이 커밋들을 분석해서 사람이 읽기 좋은 마크다운 변경 이력 문서를 작성해줘.

요구사항:
- 최상단에 "# ${projectName} 변경 이력" 제목을 넣어줘
- 커밋들을 의미 있는 단위(기능 추가, 버그 수정, 리팩터링, 문서 등)로 그룹핑해줘
- 각 항목은 무엇이 왜 바뀌었는지 간결한 문장으로 서술하고, 항목 끝에 커밋 해시를 \`(hash)\` 형태로 표기해줘
- 커밋 메시지를 그대로 나열하지 말고 자연스러운 문장으로 요약해줘
- 마크다운 본문만 출력하고, 다른 설명이나 코드블록으로 감싸지 마

커밋 목록:
${commitLines}`
}
