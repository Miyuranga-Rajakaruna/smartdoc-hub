import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatSavingsPercent,
  hexToRgbNormalized,
  parsePageRangeGroups,
  parsePageRanges,
} from '../format'

describe('formatBytes', () => {
  it('formats zero and multi-unit byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})

describe('formatSavingsPercent', () => {
  it('computes positive savings and size increases cleanly', () => {
    expect(formatSavingsPercent(1000, 400)).toBe('-60.0%')
    expect(formatSavingsPercent(1000, 1200)).toBe('+20.0%')
  })
})

describe('parsePageRanges', () => {
  it('parses single pages and ranges into sorted unique numbers', () => {
    expect(parsePageRanges('5, 1-3, 3, 7-8', 10)).toEqual([1, 2, 3, 5, 7, 8])
  })

  it('rejects out-of-bounds or reversed ranges', () => {
    expect(() => parsePageRanges('0-2', 5)).toThrow()
    expect(() => parsePageRanges('4-2', 5)).toThrow()
    expect(() => parsePageRanges('1-9', 5)).toThrow()
    expect(() => parsePageRanges('abc', 5)).toThrow()
  })
})

describe('parsePageRangeGroups', () => {
  it('splits comma-separated groups preserving each group', () => {
    expect(parsePageRangeGroups('1-2, 4-5, 7', 8)).toEqual([
      [1, 2],
      [4, 5],
      [7],
    ])
  })
})

describe('hexToRgbNormalized', () => {
  it('converts 6-digit and 3-digit hex strings', () => {
    expect(hexToRgbNormalized('#ff0000')).toEqual({ r: 1, g: 0, b: 0 })
    expect(hexToRgbNormalized('#0f0')).toEqual({ r: 0, g: 1, b: 0 })
  })
})
