// NAVER API HUB 공통 호출 (파일명이 _ 로 시작해 Vercel 라우트로 노출되지 않는다)
// 키는 서버 환경변수에서만 읽는다: NAVER_SEARCH_CLIENT_ID / NAVER_SEARCH_CLIENT_SECRET (API HUB 전용 키)

const HUB = 'https://naverapihub.apigw.ntruss.com'

export class HubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function hub<T>(path: string, params: Record<string, string>): Promise<T> {
  const id = process.env.NAVER_SEARCH_CLIENT_ID
  const secret = process.env.NAVER_SEARCH_CLIENT_SECRET
  if (!id || !secret) throw new HubError(500, '서버에 네이버 검색(API HUB) 키가 설정되지 않았습니다.')

  const res = await fetch(`${HUB}${path}?${new URLSearchParams(params)}`, {
    headers: { 'X-NCP-APIGW-API-KEY-ID': id, 'X-NCP-APIGW-API-KEY': secret },
  })
  if (!res.ok) {
    const body = await res.text()
    const hint = body.includes('subscription')
      ? '네이버 클라우드 NAVER API HUB 에서 "NAVER 검색" 이용 신청이 필요합니다.'
      : `네이버 API 오류 (${res.status})`
    throw new HubError(res.status, hint)
  }
  return (await res.json()) as T
}

export const json = (data: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  })

export const fail = (e: unknown) =>
  e instanceof HubError ? json({ error: e.message }, e.status) : json({ error: '서버 오류가 발생했습니다.' }, 500)
