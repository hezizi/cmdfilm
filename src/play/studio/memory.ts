import type { Shot } from '../../stats/aggregate.ts'
import { coral, gold, ink, iris, jade, muted, sky } from '../../render/visual.ts'
import { confirm, move, missing, shuffle, type Activity } from './ui.ts'

function adjacent(a: Shot | undefined, b: Shot | undefined) {
  return (
    a &&
    b &&
    a.command &&
    b.command &&
    a.source === b.source &&
    a.date === b.date &&
    a.order + 1 === b.order &&
    a.seconds <= b.seconds
  )
}

function favourite(counts: Map<string, number>) {
  let top = ''
  for (const [name, n] of counts) if (n > (counts.get(top) ?? 0)) top = name
  return top
}

type Puzzle = {
  clues: string[]
  date: string
  time: string
  answer: string
  guess: string
  options: string[]
}

// Respect file adjacency even when several files cover the same dates. Train
// chronologically, never letting a later record influence the rival's guess.
export function memoryDeck(reel: readonly Shot[], names: string[]) {
  const deck: Puzzle[] = []
  if (names.length < 2) return deck
  const candidates: number[] = []
  for (let i = 3; i < reel.length; i++) {
    if (
      adjacent(reel[i - 3], reel[i - 2]) &&
      adjacent(reel[i - 2], reel[i - 1]) &&
      adjacent(reel[i - 1], reel[i])
    )
      candidates.push(i)
  }
  const picks = new Set(shuffle(candidates).slice(0, 10))
  if (!picks.size) return deck
  const past = new Map<string, number>()
  const transitions = new Map<string, Map<string, number>>()
  const order = Array.from(reel.keys()).sort((i, j) => reel[i]!.seconds - reel[j]!.seconds)
  for (const i of order) {
    const shot = reel[i]!
    const name = shot.command
    if (!name) continue
    const prev = reel[i - 1]
    if (prev?.command && adjacent(prev, shot)) {
      const counts = transitions.get(prev.command) ?? new Map<string, number>()
      if (picks.has(i)) {
        const guess = favourite(counts) || favourite(past)
        const options = shuffle([...new Set([name, guess, ...shuffle(names)])].slice(0, 4))
        const clues = reel.slice(i - 3, i).map((s) => s.command!)
        deck.push({ date: prev.date, time: prev.time, clues, answer: name, guess, options })
        if (deck.length === picks.size) break
      }
      counts.set(name, (counts.get(name) ?? 0) + 1)
      transitions.set(prev.command, counts)
    }
    past.set(name, (past.get(name) ?? 0) + 1)
  }
  return shuffle(deck)
}

export function memory(
  reel: readonly Shot[],
  names: string[],
  color: boolean,
  onStreak: () => void
): Activity {
  let deck = memoryDeck(reel, names)
  let index = 0,
    cursor = 0,
    lives = 3,
    hits = 0,
    rival = 0,
    streak = 0,
    record = 0
  let revealed = false
  function press(key: string) {
    const card = deck[index]
    if (!card) {
      if (key === 'r') {
        deck = memoryDeck(reel, names)
        index = cursor = hits = rival = streak = record = 0
        lives = 3
      }
      return
    }
    if (revealed) {
      if (confirm(key) || key === 'space') {
        revealed = false
        cursor = 0
        index = lives ? index + 1 : deck.length
      }
      return
    }
    if (/^[1-4]$/.test(key)) {
      if (Number(key) > card.options.length) return
      cursor = Number(key) - 1
    } else if (!confirm(key)) {
      cursor = move(key, cursor, card.options.length)
      return
    }
    revealed = true
    if (card.options[cursor] === card.answer) {
      hits++
      streak++
      record = Math.max(record, streak)
      if (streak >= 3) onStreak()
    } else {
      lives--
      streak = 0
    }
    if (card.guess === card.answer) rival++
  }

  function page(_width: number, height: number) {
    const label = '↯  肌肉记忆'
    if (!deck.length) return missing(label, '猜下一条', '需同日连续 4 条及至少两种主命令', color)
    const card = deck[index]
    const scores = ink('你 ' + hits, gold, color) + '   VS   ' + ink('习惯 ' + rival, iris, color)
    if (!card)
      return {
        label,
        page: '本局结束',
        accent: iris,
        content: [
          ink(
            hits > rival ? '★  你赢了！' : hits === rival ? '◇  平局' : '◆  习惯胜出',
            gold,
            color
          ),
          '',
          scores,
          '',
          '猜对 ' + hits + ' / ' + (hits + 3 - lives) + '   最长连胜 ' + record
        ],
        prompt: 'r 再战  Esc 返回'
      }
    const correct = card.answer === card.options[cursor]
    const choices = card.options.map((name, i) =>
      ink((cursor === i ? '› ' : '  ') + (i + 1) + '  ' + name, gold, color && cursor === i)
    )
    const outcome = [
      ink(correct ? '✓  猜中了' : '×  失去一颗心', correct ? jade : coral, color),
      '你的选择   ' + card.options[cursor],
      '习惯预测   ' + card.guess,
      ink('下一条     ' + card.answer, jade, color)
    ]
    return {
      label,
      page:
        index +
        1 +
        '/' +
        deck.length +
        '   ' +
        ink('♥'.repeat(lives) + '♡'.repeat(3 - lives), coral, color),
      accent: iris,
      progress: (index + Number(revealed)) / deck.length,
      content: [
        scores + '    连胜 ' + streak,
        ink(card.date + '   ' + card.time, sky, color),
        ...(height >= 13 ? [''] : []),
        ...card.clues.map((s) => ink('$  ', muted, color) + s),
        ink('$  ' + (revealed ? card.answer : '▊'), gold, color),
        ...(height >= 13 ? ['', ink(revealed ? '本回合' : '下一条主命令是？', sky, color)] : []),
        ...(revealed ? outcome : choices)
      ],
      prompt: revealed ? 'Enter 继续   Esc 返回' : '↑↓ 选择  Enter 确认  数字抢答  Esc'
    }
  }
  return { press, page }
}
