/**
 * Barras horizontais empilhadas, usadas no celular no lugar das colunas
 * (12 colunas ficam estreitas demais numa tela pequena).
 * Cada linha: rótulo à esquerda, barra no meio, valor à direita e o detalhe por série embaixo.
 */

export type HBarSegment = { value: number; color: string; label: string; text: string }
export type HBarRow = { key: string; label: string; total: string; segments: HBarSegment[] }

export default function HBarChart({ rows, max }: { rows: HBarRow[]; max: number }) {
  const top = max > 0 ? max : 1
  return (
    <ul className="mt-5 flex flex-col gap-3">
      {rows.map((r) => {
        const sum = r.segments.reduce((s, x) => s + x.value, 0)
        return (
          <li key={r.key}>
            <div className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-xs text-stone">{r.label}</span>
              <div className="flex h-4 flex-1 items-center">
                {sum > 0 ? (
                  <div className="flex h-full gap-[2px]" style={{ width: `${(sum / top) * 100}%`, minWidth: 4 }}>
                    {r.segments
                      .filter((s) => s.value > 0)
                      .map((s, i, arr) => (
                        <div
                          key={s.label}
                          className={`h-full ${i === arr.length - 1 ? 'rounded-r-[4px]' : ''}`}
                          style={{ flexGrow: s.value, background: s.color }}
                        />
                      ))}
                  </div>
                ) : (
                  <div className="h-px w-full bg-ink-line" />
                )}
              </div>
              <span className="w-20 shrink-0 text-right text-xs font-semibold">{r.total}</span>
            </div>
            {sum > 0 && (
              <p className="mt-0.5 pl-15 text-[0.65rem] text-stone">
                {r.segments.map((s) => `${s.label} ${s.text}`).join(' · ')}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
