-- 우리동네커피 공유 DB 스키마 (Supabase → SQL Editor 에 붙여넣고 Run)
-- 브라우저는 DB 에 직접 접근하지 않는다. 읽기/쓰기는 모두 서버(api/*.ts)가 service role 키로 한다.
-- 그래서 RLS 는 켜 두고 공개 정책은 만들지 않는다 (anon 키로는 아무것도 못 함).

-- ── 가격 제보 ───────────────────────────────────────────
-- 한 번 제보할 때 메뉴마다 한 줄. 화면에는 최근 180일 제보의 중앙값을 보여 준다.
create table if not exists public.price_reports (
  id          bigint generated always as identity primary key,
  cafe_key    text        not null check (char_length(cafe_key) between 1 and 200),
  cafe_name   text        not null check (char_length(cafe_name) between 1 and 80),
  menu        text        not null check (char_length(menu) between 1 and 40),
  hot         integer     check (hot between 500 and 30000),
  ice         integer     check (ice between 500 and 30000),
  ml          integer     check (ml between 100 and 2000),
  device      text        not null check (char_length(device) between 8 and 64),
  ip_hash     text        not null check (char_length(ip_hash) = 64),
  created_at  timestamptz not null default now(),
  check (hot is not null or ice is not null)
);
create index if not exists price_reports_cafe_idx   on public.price_reports (cafe_key, created_at desc);
create index if not exists price_reports_device_idx on public.price_reports (device, created_at desc);
create index if not exists price_reports_ip_idx     on public.price_reports (ip_hash, created_at desc);

-- ── 리뷰 ───────────────────────────────────────────────
create table if not exists public.cafe_reviews (
  id          bigint generated always as identity primary key,
  cafe_key    text        not null check (char_length(cafe_key) between 1 and 200),
  rating      smallint    not null check (rating between 1 and 5),
  body        text        not null check (char_length(body) between 1 and 500),
  author      text        not null default '익명' check (char_length(author) between 1 and 20),
  device      text        not null check (char_length(device) between 8 and 64),
  ip_hash     text        not null check (char_length(ip_hash) = 64),
  hidden      boolean     not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists cafe_reviews_cafe_idx   on public.cafe_reviews (cafe_key, created_at desc);
create index if not exists cafe_reviews_device_idx on public.cafe_reviews (device, created_at desc);
create index if not exists cafe_reviews_ip_idx     on public.cafe_reviews (ip_hash, created_at desc);

alter table public.price_reports enable row level security;
alter table public.cafe_reviews  enable row level security;
