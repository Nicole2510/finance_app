// Nayad's look for every chart, in one place

export const chartColors = {
  violet: '#6d3fd0',
  violetSoft: '#9b7be3',
  violetPale: '#c4b2f0',
  ink: '#1e1b2e',
  slate: '#6b6880',
  line: '#ece9f3',
  budget: '#cfcbd8',
  green: '#2f8a5b',
  red: '#b84653',
  amber: '#e0a54b',
  peach: '#f2c3a0',
  blue: '#3f78b5',
}

// One colour per share of spending, used by every Overview chart:
// soft lavender, blue and pink
export const shareColors = {
  needs: '#a58adb',
  wants: '#91b5e5',
  savings: '#d8a5c0',
}

export const chartFont = "'Geist Variable', system-ui, sans-serif"

// The small labels along a chart's axes
export const axisLabel = { color: chartColors.slate, fontSize: 12, fontFamily: chartFont }

// The white tooltip card shown on hover
export const tooltip = {
  backgroundColor: '#ffffff',
  borderColor: '#e7e4f0',
  borderWidth: 1,
  padding: [8, 12],
  textStyle: { color: chartColors.ink, fontFamily: chartFont, fontSize: 13 },
  extraCssText: 'border-radius: 12px; box-shadow: 0 12px 32px -16px rgba(30, 27, 46, 0.25);',
}

// Short money for axes: $950, $1.8k
export function shortMoney(value: number) {
  if (Math.abs(value) < 1000) return `$${value}`
  const thousands = (value / 1000).toFixed(1)
  return `$${thousands.endsWith('.0') ? thousands.slice(0, -2) : thousands}k`
}
