import { DEMO_CENTER } from '../data/sampleCafes'
import { pinClass, pinHtml, pinLabel, pinZ, type MapProps } from './shared'

const SPAN_LAT = 0.0052
const SPAN_LNG = 0.0064

/** API 키 없이도 화면을 확인할 수 있는 그림 지도. 실제 지형과는 무관하다. */
export default function DemoMap({ cafes, selectedId, cheapestId, onSelect }: MapProps) {
  const x = (lng: number) => ((lng - (DEMO_CENTER.lng - SPAN_LNG)) / (SPAN_LNG * 2)) * 100
  const y = (lat: number) => ((DEMO_CENTER.lat + SPAN_LAT - lat) / (SPAN_LAT * 2)) * 100

  return (
    <div className="demo-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <rect width="100" height="100" fill="#F1E9D6" />
        <path d="M-5 78 C 20 70, 38 92, 60 84 S 92 70, 105 80 L105 105 L-5 105Z" fill="#CFDDD9" />
        <rect x="58" y="10" width="26" height="22" rx="3" fill="#D5DDBE" />
        <rect x="8" y="42" width="16" height="14" rx="3" fill="#D5DDBE" />
        <g stroke="#FFFBF1" strokeLinecap="round" fill="none">
          <path d="M-5 36 L105 30" strokeWidth="3.2" />
          <path d="M34 -5 L42 105" strokeWidth="3.2" />
          <path d="M-5 62 L105 58" strokeWidth="2" />
          <path d="M70 -5 L66 105" strokeWidth="2" />
          <path d="M-5 14 L105 12" strokeWidth="1.2" />
          <path d="M14 -5 L18 105" strokeWidth="1.2" />
          <path d="M52 -5 L54 105" strokeWidth="1.2" />
          <path d="M88 -5 L86 105" strokeWidth="1.2" />
          <path d="M-5 48 L105 45" strokeWidth="1.2" />
          <path d="M-5 72 L105 69" strokeWidth="1.2" />
        </g>
      </svg>
      <span className="demo-map__label">샘플 지도 · 실제 지형 아님</span>
      {cafes.map((c) => (
        <button
          key={c.id}
          type="button"
          className="pin-anchor"
          style={{ left: `${x(c.lng)}%`, top: `${y(c.lat)}%`, zIndex: pinZ(c, selectedId, cheapestId) }}
          onClick={() => onSelect(c.id)}
          aria-label={`${c.name} 아메리카노 ${pinLabel(c)}`}
        >
          <span className={pinClass(c, selectedId, cheapestId)} dangerouslySetInnerHTML={{ __html: pinHtml(c, cheapestId) }} />
        </button>
      ))}
    </div>
  )
}
