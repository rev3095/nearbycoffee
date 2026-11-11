/// <reference types="vite/client" />

declare const __NAVER_CLIENT_ID__: string
declare const __NAVER_SEARCH_ENABLED__: boolean

interface ImportMetaEnv {
  readonly VITE_GOOGLE_MAPS_API_KEY?: string
}
