# 우리동네커피

우리 동네 커피숍의 아메리카노 가격·평점·리뷰를 지도에서 한눈에 보는 웹 앱.
프랜차이즈 / 로컬 커피숍으로 나눠 최저가를 비교한다.

## 실행

```bash
npm install
npm run dev      # http://localhost:5173
```

API 키가 없으면 가상의 샘플 데이터로 동작하는 **데모 모드**로 열린다.

## API 키 연결

`.env.example` 을 `.env.local` 로 복사해 값을 채운 뒤 개발 서버를 다시 시작한다.

| 변수 | 발급처 | 쓰임 |
| --- | --- | --- |
| `NAVER_MAP_CLIENT_ID` | 네이버 클라우드 > Maps > Application | 네이버 지도 표시, 좌표→동 이름 (브라우저에 포함) |
| `NAVER_MAP_CLIENT_SECRET` | 〃 | 서버 전용, 현재 미사용 (REST 지오코딩용 예약) |
| `NAVER_SEARCH_CLIENT_ID` / `NAVER_SEARCH_CLIENT_SECRET` | 네이버 클라우드 > NAVER API HUB > Application | 지역·뉴스·블로그·카페·이미지 검색 (서버 전용) |

배포(Vercel)에서는 같은 두 값을 프로젝트 환경변수로 등록한다.

## 데이터 출처

- **가게 위치**: 네이버 검색(지역) API 또는 Google Places API
- **평점·리뷰**: 구글 모드에서는 Google Places, 그 외에는 앱에 직접 남긴 리뷰
- **가격**: 지도 API 는 메뉴 가격을 제공하지 않는다.
  프랜차이즈는 `src/data/franchises.ts` 의 참고가 표, 로컬 커피숍은 앱에서 직접 등록한 가격을 쓴다.
  직접 등록한 가격·리뷰는 브라우저(localStorage)에 저장된다.

## 구조

```
src/
  data/        프랜차이즈 가격표, 데모용 샘플 가게
  lib/         타입, 가격 분석, 검색(네이버·구글), 저장
  maps/        지도 3종 (Naver / Google / Demo) — 같은 props 를 받는다
  components/  최저가 분석, 목록, 상세(가격 등록·리뷰)
```

네이버 검색 API 는 개발 서버 프록시(`vite.config.ts`)를 거친다. 정적 호스팅으로 배포하려면 같은 역할의 서버리스 함수가 필요하다.
