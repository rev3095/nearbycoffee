import { useEffect, useRef, useState } from 'react'
import { loadNaver, naverAuthError, shouldAutoRetryNaver } from '../lib/loaders'
import { pinClass, pinHtml, pinZ, type MapProps } from './shared'

/**
 * 네이버 지도.
 * 인증이 실패하면(키·URL 오류, 또는 네이버 인증 서버의 일시적 500) SDK 가 스스로 기능을 꺼 버려
 * naver.maps.LatLng 등이 null 이 된다. 그때 지도를 계속 만지면 앱 전체가 멈추므로
 * broken 상태로 전환해 모든 지도 작업을 멈추고 안내 화면을 보여 준다.
 */
export default function NaverMap(props: MapProps) {
  const { center, me, cafes, selectedId, cheapestId } = props
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<naver.maps.Map | null>(null)
  const meMarker = useRef<naver.maps.Marker | null>(null)
  const latest = useRef(props)
  latest.current = props
  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  // 멀리서 볼 때(줌 15 이하)는 이름표를 접어 가격만 보여 준다
  const [far, setFar] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const live = ready && !broken

  /** 지도 작업을 안전하게 실행: SDK 가 꺼져 있으면 예외 대신 broken 으로 전환 */
  const safely = (job: () => void) => {
    try {
      job()
    } catch {
      setBroken(true)
    }
  }

  useEffect(() => {
    let dead = false
    loadNaver(() => {
      setBroken(true)
      // 일시적 서버 오류(5xx)면 잠시 뒤 자동으로 한 번 더 시도
      const detail = naverAuthError()
      const transient = !detail || /^5\d\d/.test(detail)
      if (transient && shouldAutoRetryNaver()) {
        setRetrying(true)
        setTimeout(() => location.reload(), 1500)
        return
      }
      latest.current.onError(
        transient
          ? '네이버 지도 서버가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요.'
          : `네이버 지도 인증에 실패했어요 (${detail}). 콘솔의 Client ID 와 "Web 서비스 URL"(${location.origin})을 확인해 주세요.`,
      )
    })
      .then(() => {
        if (dead || !el.current) return
        safely(() => {
          const c = latest.current.center
          const map = new naver.maps.Map(el.current!, {
            center: new naver.maps.LatLng(c.lat, c.lng),
            zoom: 16,
            scaleControl: false,
            mapDataControl: false,
            zoomControl: true,
            // 모바일에서 상단 검색 바와 겹치지 않도록 오른쪽 가운데
            zoomControlOptions: { position: naver.maps.Position.RIGHT_CENTER },
          })
          mapRef.current = map
          naver.maps.Event.addListener(map, 'idle', () => {
            const p = map.getCenter() as naver.maps.LatLng
            latest.current.onMove({ lat: p.lat(), lng: p.lng() })
          })
          naver.maps.Event.addListener(map, 'zoom_changed', (z: number) => setFar(z < 16))
          setReady(true)
        })
      })
      .catch((e: Error) => {
        setBroken(true)
        latest.current.onError(e.message)
      })
    return () => {
      dead = true
      meMarker.current = null
      try {
        mapRef.current?.destroy()
      } catch {
        /* 인증 실패로 이미 꺼진 지도 */
      }
      mapRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    if (live) safely(() => mapRef.current?.panTo(new naver.maps.LatLng(center.lat, center.lng)))
  }, [live, center])

  // 내 위치 점: 위치가 바뀔 때마다 새로 만들지 않고 좌표만 옮긴다
  useEffect(() => {
    const map = mapRef.current
    if (!live || !map) return
    safely(() => {
      if (!me) {
        meMarker.current?.setMap(null)
        meMarker.current = null
        return
      }
      const pos = new naver.maps.LatLng(me.lat, me.lng)
      if (meMarker.current) meMarker.current.setPosition(pos)
      else
        meMarker.current = new naver.maps.Marker({
          map,
          position: pos,
          zIndex: 1000,
          clickable: false,
          icon: { content: '<span class="me-dot" aria-label="내 위치"></span>', anchor: new naver.maps.Point(0, 0) },
        })
    })
  }, [live, me])

  // 가게를 고르면 지도가 그 가게로 이동한다
  useEffect(() => {
    const c = latest.current.cafes.find((x) => x.id === selectedId)
    if (live && c) mapRef.current?.panTo(new naver.maps.LatLng(c.lat, c.lng))
  }, [live, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!live || !map) return
    const markers: naver.maps.Marker[] = []
    safely(() => {
      for (const c of cafes) {
        const marker = new naver.maps.Marker({
          map,
          position: new naver.maps.LatLng(c.lat, c.lng),
          zIndex: pinZ(c, selectedId, cheapestId),
          icon: {
            content: `<div class="pin-anchor"><span class="${pinClass(c, selectedId, cheapestId)}">${pinHtml(c, cheapestId)}</span></div>`,
            anchor: new naver.maps.Point(0, 0),
          },
        })
        naver.maps.Event.addListener(marker, 'click', () => latest.current.onSelect(c.id))
        markers.push(marker)
      }
    })
    return () => markers.forEach((m) => safely(() => m.setMap(null)))
  }, [live, cafes, selectedId, cheapestId])

  // 네이버 SDK 가 컨테이너에 position: relative 를 덮어써서 높이가 0 이 되므로, 안쪽 div 에 지도를 붙인다
  return (
    <div className={far ? 'live-map is-far' : 'live-map'}>
      <div ref={el} className="live-map__canvas" />
      {broken && (
        <div className="map-fallback" role="alert">
          <p>{retrying ? '네이버 지도를 다시 불러오는 중…' : '네이버 지도를 불러오지 못했어요.'}</p>
          <p className="map-fallback__sub">
            {retrying ? '네이버 서버가 잠시 응답하지 않아 한 번 더 시도해요.' : '목록과 가격 분석은 그대로 볼 수 있어요.'}
            {!retrying && naverAuthError() && <small> (오류: {naverAuthError()})</small>}
          </p>
          <button type="button" className="btn" onClick={() => location.reload()}>
            다시 시도
          </button>
        </div>
      )}
    </div>
  )
}
