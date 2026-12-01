import { describe, it, expect } from 'vitest'
import { sparkPath, sparkPoints } from './spark'

describe('sparkPoints', () => {
  it('spreads values across the width, highest at the top', () => {
    const points = sparkPoints([0, 10, 5], 200, 100, 0)
    expect(points).toEqual([
      { x: 0, y: 100 },
      { x: 100, y: 0 },
      { x: 200, y: 50 },
    ])
  })

  it('draws a flat line through the middle when nothing changes', () => {
    expect(sparkPoints([4, 4], 100, 50, 5).map((p) => p.y)).toEqual([45, 45])
  })
})

describe('sparkPath', () => {
  it('moves to the first point and draws lines to the rest', () => {
    expect(
      sparkPath([
        { x: 0, y: 1 },
        { x: 2, y: 3 },
      ]),
    ).toBe('M0.0 1.0 L2.0 3.0')
  })
})
