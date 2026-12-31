export const SIZES = [
  { cols: 2, rows: 2 }, { cols: 3, rows: 2 }, { cols: 3, rows: 3 }, { cols: 4, rows: 3 }, { cols: 4, rows: 4 },
]

export function SizePicker({ value, onChange }: { value: { cols: number; rows: number }; onChange: (s: { cols: number; rows: number }) => void }) {
  return (
    <fieldset className="sizes">
      <legend>How many squares?</legend>
      {SIZES.map(s => {
        const n = s.cols * s.rows
        return (
          <label key={n} className="size">
            <input type="radio" name="size" checked={value.cols === s.cols && value.rows === s.rows} onChange={() => onChange(s)} />
            <svg viewBox={`0 0 ${s.cols * 10} ${s.rows * 10}`} width={s.cols * 10} height={s.rows * 10} aria-hidden="true">
              {Array.from({ length: n }, (_, i) => <rect key={i} x={(i % s.cols) * 10 + 0.75} y={Math.floor(i / s.cols) * 10 + 0.75} width="8.5" height="8.5" rx="1" fill="currentColor" />)}
            </svg>
            {n} squares
          </label>
        )
      })}
    </fieldset>
  )
}
