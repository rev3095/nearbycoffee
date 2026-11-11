import { useEffect, useRef, useState } from 'react'
import { loadGoogle } from '../lib/loaders'
import { pinClass, pinHtml, pinZ, type MapProps } from './shared'

export default function GoogleMap(props: MapProps) {
  const { center, me, cafes, selectedId, cheapestId } = props
  const el = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const latest = useRef(props)
  latest.current = props
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let dead = false
    loadGoogle(() =>
      latest.current.onError(
        '구글 지도 인증에 실패했어요. API 키, 결제 계정 연결, Maps JavaScript API 사용 설정을 확인해 주세요.',
      ),
    )
      .then(() => {
        if (dead || !el.current) return
        const map = new google.maps.Map(el.current, {
          center: latest.current.center,
          zoom: 16,
          // AdvancedMarker 사용에 mapId 가 필요하다. DEMO_MAP_ID 는 구글이 제공하는 개발용 ID.
          mapId: 'DEMO_MAP_ID',
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        })
        mapRef.current = map
        map.addListener('idle', () => {
          const p = map.getCenter()
          if (p) latest.current.onMove({ lat: p.lat(), lng: p.lng() })
        })
        setReady(true)
      })
      .catch((e: Error) => latest.current.onError(e.message))
    return () => {
      dead = true
      meMarker.current = null
      mapRef.current = null
      setReady(false)
    }
  }, [])

  useEffect(() => {
    if (ready) mapRef.current?.panTo(center)
  }, [ready, center])

  const meMarker = useRef<google.maps.marker.AdvancedMarkerElement | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    if (!me) {
      if (meMarker.current) meMarker.current.map = null
      meMarker.current = null
      return
    }
    if (meMarker.current) meMarker.current.position = me
    else {
      const dot = document.createElement('span')
      dot.className = 'me-dot'
      meMarker.current = new google.maps.marker.AdvancedMarkerElement({ map, position: me, content: dot, zIndex: 1000 })
    }
  }, [ready, me])

  // 가게를 고르면 지도가 그 가게로 이동한다
  useEffect(() => {
    const c = latest.current.cafes.find((x) => x.id === selectedId)
    if (ready && c) mapRef.current?.panTo({ lat: c.lat, lng: c.lng })
  }, [ready, selectedId])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const markers = cafes.map((c) => {
      const content = document.createElement('span')
      content.className = pinClass(c, selectedId, cheapestId)
      content.innerHTML = pinHtml(c, cheapestId)
      const marker = new google.maps.marker.AdvancedMarkerElement({
        map,
        position: { lat: c.lat, lng: c.lng },
        content,
        title: c.name,
        zIndex: pinZ(c, selectedId, cheapestId),
        gmpClickable: true,
      })
      marker.addListener('click', () => latest.current.onSelect(c.id))
      return marker
    })
    return () => markers.forEach((m) => (m.map = null))
  }, [ready, cafes, selectedId, cheapestId])

  return (
    <div className="live-map">
      <div ref={el} className="live-map__canvas" />
    </div>
  )
}
