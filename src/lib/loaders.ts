export const NAVER_MAP_CLIENT_ID: string = __NAVER_CLIENT_ID__
export const GOOGLE_MAPS_API_KEY: string = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''
export const NAVER_SEARCH_ENABLED: boolean = __NAVER_SEARCH_ENABLED__

type AuthWindow = Window & {
  navermap_authFailure?: () => void
  gm_authFailure?: () => void
  __wdcGoogleReady?: () => void
}
const w = window as AuthWindow

function injectScript(src: string, failMessage: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error(failMessage))
    document.head.append(s)
  })
}

let naverPromise: Promise<void> | null = null

/** 네이버 SDK 가 콘솔에 남기는 인증 오류 문구("Error Code / Error Message: 500 / …")를 잡아 둔다 */
let naverAuthDetail = ''
export const naverAuthError = () => naverAuthDetail

function captureNaverConsole() {
  for (const level of ['info', 'warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      const text = args.map(String).join(' ')
      const m = text.match(/Error Code \/ Error Message:\s*([^,*]+)/)
      if (m) naverAuthDetail = m[1].trim()
      original(...args)
    }
  }
}

/** 네이버 지도 SDK 로드. 인증 실패 시 onAuthFail 이 호출된다. */
export function loadNaver(onAuthFail: () => void): Promise<void> {
  w.navermap_authFailure = onAuthFail
  if (!naverPromise) {
    captureNaverConsole()
    naverPromise = injectScript(
      `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(NAVER_MAP_CLIENT_ID)}&submodules=geocoder`,
      '네이버 지도 스크립트를 불러오지 못했어요.',
    )
  }
  return naverPromise
}

/**
 * 네이버 인증 서버가 가끔 일시적 500 을 돌려준다. 그럴 땐 페이지를 한 번 자동으로 다시 연다.
 * 무한 새로고침을 막으려고 10분 안에 2번까지만.
 */
export function shouldAutoRetryNaver(): boolean {
  const KEY = 'wdc:naver-retry'
  try {
    const now = Date.now()
    const tries = (JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as number[]).filter((t) => now - t < 600_000)
    if (tries.length >= 2) return false
    sessionStorage.setItem(KEY, JSON.stringify([...tries, now]))
    return true
  } catch {
    return false
  }
}

let googlePromise: Promise<void> | null = null

/** 구글 지도 SDK 로드 (maps / marker / places 라이브러리까지 준비). */
export function loadGoogle(onAuthFail?: () => void): Promise<void> {
  if (onAuthFail) w.gm_authFailure = onAuthFail
  googlePromise ??= new Promise<void>((resolve, reject) => {
    w.__wdcGoogleReady = () => resolve()
    injectScript(
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&v=weekly&language=ko&region=KR&loading=async&callback=__wdcGoogleReady`,
      '구글 지도 스크립트를 불러오지 못했어요.',
    ).catch(reject)
  }).then(async () => {
    await Promise.all([
      google.maps.importLibrary('maps'),
      google.maps.importLibrary('marker'),
      google.maps.importLibrary('places'),
    ])
  })
  return googlePromise
}
