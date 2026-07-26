// 자동화는 보통 아침에 실행되므로, 당일 커밋이 아니라 전날 하루치를 요약 대상으로 삼는다.
export function yesterday(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export function msUntil(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0)
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1)
  }
  return next.getTime() - now.getTime()
}
