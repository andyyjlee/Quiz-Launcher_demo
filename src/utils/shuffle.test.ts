import { describe, it, expect } from 'vitest'
import { shuffleArray } from './shuffle'

describe('shuffleArray', () => {
  it('returns an array with the same length', () => {
    const input = [1, 2, 3, 4, 5]
    expect(shuffleArray(input)).toHaveLength(5)
  })

  it('returns an array with the same elements (order-independent)', () => {
    const input = ['a', 'b', 'c', 'd']
    const result = shuffleArray(input)
    expect([...result].sort()).toEqual([...input].sort())
  })

  it('does not mutate the input array', () => {
    const input = [1, 2, 3, 4, 5]
    const original = [...input]
    shuffleArray(input)
    expect(input).toEqual(original)
  })

  it('returns a new array reference, not the same one', () => {
    const input = [1, 2, 3]
    expect(shuffleArray(input)).not.toBe(input)
  })

  it('handles an empty array', () => {
    expect(shuffleArray([])).toEqual([])
  })

  it('handles a single-element array', () => {
    expect(shuffleArray([1])).toEqual([1])
  })
})
