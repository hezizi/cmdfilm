import type { Screen } from './screens.ts'

export interface State {
  index: number
  animating: boolean
  help: boolean
  exit: number | null
  cursor?: number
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
      if (state.animating) return { ...state, animating: false }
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
  return { ...state, index: next, cursor: undefined, animating: next > index && !!target.effect }
}
