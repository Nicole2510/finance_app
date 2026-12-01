// A tiny line chart as an SVG path: values spread across the width, the
// lowest at the bottom and the highest at the top (with room for the dot)
export function sparkPoints(values: number[], width: number, height: number, pad = 6) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = max - min || 1
  return values.map((v, i) => ({
    x: values.length === 1 ? width / 2 : (i / (values.length - 1)) * width,
    y: pad + (1 - (v - min) / range) * (height - pad * 2),
  }))
}

export function sparkPath(points: { x: number; y: number }[]) {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
}
