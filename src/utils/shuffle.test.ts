import { describe, it, expect } from 'vitest'
import { shuffle } from './shuffle'

describe('shuffle', () => {
  it('returns an array with the same length', () => {
    const input = [1, 2, 3, 4, 5]
    expect(shuffle(input)).toHaveLength(5)
  })

  it('returns an array with the same elements (order-independent)', () => {
    const input = ['a', 'b', 'c', 'd']
    const result = shuffle(input)
    expect([...result].sort()).toEqual([...input].sort())
  })

  it('does not mutate the input array', () => {
    const input = [1, 2, 3, 4, 5]
    const original = [...input]
    shuffle(input)
    expect(input).toEqual(original)
  })

  it('returns a new array reference, not the same one', () => {
    const input = [1, 2, 3]
    expect(shuffle(input)).not.toBe(input)
  })

  it('handles an empty array', () => {
    expect(shuffle([])).toEqual([])
  })

  it('handles a single-element array', () => {
    expect(shuffle([1])).toEqual([1])
  })
})
