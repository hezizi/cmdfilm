export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))

// The area inside the margins. Two bars and one prompt surround the content.
// Margins only grow once the full three-column layout fits.
export function viewport(cols: number, rows: number) {
  const side = Math.max(2, Math.min(Math.floor((cols - 76) / 2), Math.round(cols * 0.06)))
  const top = rows >= 48 ? 3 : rows >= 34 ? 2 : 1
  return { width: Math.min(160, cols - side * 2), height: rows - 4 - top * 2, top }
}

// Give a scene its natural width, then let it grow with the window.
export function stage(width: number, natural: number, share = 0.8) {
  return Math.min(width, Math.max(natural, Math.round(width * share)))
}

// Keep a picture's proportions while the window has room for it.
export function pictureHeight(width: number, natural: number, room: number) {
  return Math.min(room, Math.max(natural, Math.round(width * 0.2)))
}
