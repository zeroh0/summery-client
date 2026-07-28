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

// 월간 요약은 매월 1일에 실행되어 지난달치를 정리 대상으로 삼는다.
export function previousMonth(): string {
  const d = new Date()
  d.setDate(1) // 말일 기준 월 계산 시 다음 달로 넘어가 버리는 것을 방지
  d.setMonth(d.getMonth() - 1)
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${d.getFullYear()}-${month}`
}

export function msUntilNextMonthStart(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  const now = new Date()
  let next = new Date(now.getFullYear(), now.getMonth(), 1, hours, minutes, 0, 0)
  if (next.getTime() <= now.getTime()) {
    next = new Date(now.getFullYear(), now.getMonth() + 1, 1, hours, minutes, 0, 0)
  }
  return next.getTime() - now.getTime()
}

// 기간 지정 일괄 생성 시, start~end(둘 다 포함) 사이의 날짜를 하루 단위로 나열한다.
export function enumerateDates(start: string, end: string): string[] {
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const cursor = new Date(sy, sm - 1, sd)
  const last = new Date(ey, em - 1, ed)

  const dates: string[] = []
  while (cursor.getTime() <= last.getTime()) {
    const month = String(cursor.getMonth() + 1).padStart(2, '0')
    const day = String(cursor.getDate()).padStart(2, '0')
    dates.push(`${cursor.getFullYear()}-${month}-${day}`)
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}
