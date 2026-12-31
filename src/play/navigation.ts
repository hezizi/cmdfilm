import type { Screen } from './screens.ts'

export interface State {
  index: number
  animating: boolean
  help: boolean
  exit: number | null
  cursor?: number
  variant?: number
}

export function initial(): State {
  return { index: 0, animating: false, help: false, exit: null }
}

export function navigate(list: Screen[], state: State, key: string): State {
  const { index, help } = state
  if (key === 'ctrl-c') return { ...state, exit: 130 }
  if (key === 'q' || (key === 'escape' && !help)) return { ...state, exit: 0 }
  if (key === '?' || key === 'escape') return { ...state, help: !help, animating: false }
  if (help) return state

  const current = list[index]!
  if (key === 'p' && current.scene === 'credits') return initial()
  if (key === 't' || (key === 'd' && current.scene !== 'duel')) {
    const scene = key === 't' ? 'rewind' : 'duel'
    const target = list.findIndex((s) => s.scene === scene)
    if (target < 0) return state
    if (index === target) {
      const moments = current.moments ?? []
      return {
        ...state,
        cursor: moments.find((i) => i > (state.cursor ?? 0)) ?? 0,
        animating: false
      }
    }
    return { ...initial(), index: target }
  }
  if (current.variants && key === 'd') {
    return { ...state, variant: ((state.variant ?? 0) + 1) % current.variants, animating: true }
  }
  if (current.steps && (key === '[' || key === ']')) {
    return {
      ...state,
      cursor: ((state.cursor ?? 0) + (key === '[' ? -1 : 1) + current.steps) % current.steps,
      animating: false
    }
  }
  if (current.plot && (key === '[' || key === ']')) {
    const { size, peak } = current.plot
    const cursor = ((state.cursor ?? peak) + (key === '[' ? -1 : 1) + size) % size
    return { ...state, cursor, animating: false }
  }
  let next = index
  switch (key) {
    case 'r':
      return { ...state, animating: !!current.effect }
    case 'enter':
    case 'return':
    case 'space':
      if (index !== 0 && state.animating) return { ...state, animating: false }
      next++
      break
    case 'right':
      next++
      break
    case 'left':
      next--
      break
    case 'home':
      next = 1
      break
    case 'end':
      next = list.length - 1
      break
    case 'up':
      next = list.findIndex((s) => s.chapter === current.chapter - 1)
      break
    case 'down':
      next = list.findIndex((s) => s.chapter === current.chapter + 1)
      break
  }
  const target = list[next]
  if (next === index || !target) return state
  return {
    ...state,
    index: next,
    cursor: undefined,
    variant: undefined,
    animating: next > index && !!target.effect
  }
}
