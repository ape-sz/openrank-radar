export const DESCRIPTION_LIMIT = 50

export function summarizeDescription(
  value: string | null | undefined,
  maxLength = DESCRIPTION_LIMIT,
): string | null {
  if (!value) return null
  const normalized = value.replace(/\s+/gu, ' ').trim()
  if (!normalized) return null

  const characters = Array.from(normalized)
  if (characters.length <= maxLength) return normalized

  const excerpt = characters.slice(0, maxLength).join('')
  const sentenceEnds = ['。', '！', '？', '；', '.', '!', '?', ';']
  const boundary = Math.max(...sentenceEnds.map((mark) => excerpt.lastIndexOf(mark)))
  if (boundary >= Math.floor(maxLength * 0.4)) return excerpt.slice(0, boundary + 1).trim()

  return `${characters.slice(0, maxLength - 1).join('').trimEnd()}…`
}
