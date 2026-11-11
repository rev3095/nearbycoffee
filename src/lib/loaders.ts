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

/** 네이버 지도 SDK 로드. 인증 실패 시 onAuthFail 이 호출된다. */
export function loadNaver(onAuthFail: () => void): Promise<void> {
  w.navermap_authFailure = onAuthFail
  naverPromise ??= injectScript(
    `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(NAVER_MAP_CLIENT_ID)}&submodules=geocoder`,
    '네이버 지도 스크립트를 불러오지 못했어요.',
  )
  return naverPromise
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
