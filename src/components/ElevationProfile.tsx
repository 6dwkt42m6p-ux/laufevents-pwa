import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { heightAxis, kmTicks, linePath } from '../lib/elevation'

const [LEFT, TOP, WIDTH, HEIGHT] = [34, 24, 290, 110]
const number = (value: number, digits = 0) =>
  value.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })

interface Props { name: string; length: number; heights: number[]; marks?: { km: number; label: string }[] }

/** Höhenprofil zum Abtasten: Finger, Maus oder Pfeiltasten zeigen Kilometer und Höhe. */
export default function ElevationProfile({ name, length, heights, marks = [] }: Props) {
  const [index, setIndex] = useState<number | null>(null)
  const last = heights.length - 1
  const { low, high, ticks } = heightAxis(heights)
  const x = (km: number) => LEFT + (km / length) * WIDTH
  const y = (h: number) => TOP + HEIGHT - ((h - low) / (high - low)) * HEIGHT
  const kmAt = (i: number) => (i / last) * length
  const at = (km: number) => heights[Math.round((km / length) * last)]
  const line = linePath(heights, WIDTH, HEIGHT)
  const text = (i: number) => `km ${number(kmAt(i), 1)} · ca. ${number(heights[i])} m`
  const range = `Tiefster Punkt ca. ${number(Math.min(...heights))} m, höchster ca. ${number(Math.max(...heights))} m`

  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const position = ((event.clientX - box.left) / box.width) * (LEFT + WIDTH + 16) - LEFT
    setIndex(Math.min(last, Math.max(0, Math.round((position / WIDTH) * last))))
  }
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 20, PageDown: -20, Home: -last, End: last }[event.key]
    if (!step) return
    event.preventDefault()
    setIndex(Math.min(last, Math.max(0, (index ?? 0) + step)))
  }

  return (
    <div className="profile">
      <p className="profile-readout">{index === null ? range : text(index)}</p>
      <svg viewBox={`0 0 ${LEFT + WIDTH + 16} ${TOP + HEIGHT + 22}`} role="slider" tabIndex={0}
        aria-label={`Höhenprofil ${name}. ${range}`} aria-valuemin={0} aria-valuemax={last} aria-valuenow={index ?? 0}
        aria-valuetext={text(index ?? 0)}
        onPointerDown={onPointer} onPointerMove={onPointer} onPointerLeave={() => setIndex(null)} onKeyDown={onKey}
        onBlur={() => setIndex(null)}>
        {ticks.map((h) => (
          <g key={h}>
            <line className="profile-grid" x1={LEFT} x2={LEFT + WIDTH} y1={y(h)} y2={y(h)} />
            <text x={LEFT - 6} y={y(h) + 4} textAnchor="end">{h}</text>
          </g>
        ))}
        {kmTicks(length).map((km) => (
          <text key={km} x={x(km)} y={TOP + HEIGHT + 16} textAnchor={km ? 'middle' : 'start'}>
            {number(km, km % 1 ? 1 : 0)}{km === 0 && ' km'}
          </text>
        ))}
        <g transform={`translate(${LEFT} ${TOP})`}>
          <path className="profile-area" d={`${line}V${HEIGHT}H0Z`} />
          <path className="profile-line" d={line} />
        </g>
        {marks.map(({ km, label }) => (
          <g key={label}>
            <line className="profile-mark" x1={x(km)} x2={x(km)} y1={TOP - 6} y2={y(at(km))} />
            <text className="profile-label" x={x(km)} y={TOP - 11}
              textAnchor={km < length * 0.2 ? 'start' : km > length * 0.8 ? 'end' : 'middle'}>{label}</text>
          </g>
        ))}
        {index !== null && (
          <g>
            <line className="profile-cursor" x1={x(kmAt(index))} x2={x(kmAt(index))} y1={TOP} y2={TOP + HEIGHT} />
            <circle className="profile-dot" cx={x(kmAt(index))} cy={y(heights[index])} r="5" />
          </g>
        )}
      </svg>
    </div>
  )
}
