export type Position = 'libero' | 'atacante' | 'atacante-a' | 'levantador' | 'central' | 'oposto'

export interface Player {
  id: string
  name: string
  position: Position
  isAtacanteA: boolean
  blocks: boolean
}

export interface AmbiguousHeader {
  key: string
  label: string
  positions: Position[]
}

const POSITION_ALIASES: Record<string, Position> = {
  LEVANTADOR: 'levantador', LEVANTADORES: 'levantador', LEVANTADORA: 'levantador', LEVANTADORAS: 'levantador', LEV: 'levantador', LEVS: 'levantador',
  LIBERO: 'libero', LIBEROS: 'libero', LIBERA: 'libero', LIBERAS: 'libero', LIB: 'libero', LIBS: 'libero',
  ATACANTE: 'atacante', ATACANTES: 'atacante', ATA: 'atacante', ATAS: 'atacante', PONTEIRO: 'atacante', PONTEIROS: 'atacante', PONTEIRA: 'atacante', PONTEIRAS: 'atacante',
  CENTRAL: 'central', CENTRAIS: 'central', CEN: 'central',
  OPOSTO: 'oposto', OPOSTOS: 'oposto', OPOSTA: 'oposto', OPOSTAS: 'oposto', OPO: 'oposto',
}

const HEADER_WORDS = new Set(['E', 'OU', 'POSICAO', 'POSICOES', 'A'])

function cleanText(value: string): string {
  return value.replace(/[*_~`]/g, '').trim()
}

function normalizeHeader(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()
}

/** Resolve sections without letting an unrecognized heading inherit the previous position. */
export function parsePlayerList(
  text: string,
  mode: 'quarteto' | 'sexteiro',
  headerChoices: Record<string, Position> = {}
): { players: Player[]; combinedHeaders: AmbiguousHeader[]; ambiguousHeaders: AmbiguousHeader[]; notes: string[]; skippedSections: string[] } {
  const players: Player[] = []
  const combinedHeaders = new Map<string, AmbiguousHeader>()
  const ambiguousHeaders = new Map<string, AmbiguousHeader>()
  const notes = new Set<string>()
  const skippedSections = new Set<string>()
  const availablePositions: Position[] = mode === 'quarteto'
    ? ['levantador', 'libero', 'atacante', 'atacante-a']
    : ['levantador', 'libero', 'atacante', 'atacante-a', 'central', 'oposto']
  let currentPosition: Position | null = null

  const lines = text.split(/\r?\n/)
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = cleanText(lines[lineIndex])
    if (!line || /^[\s\-–—=./\\]+$/.test(line)) continue
    const normalized = normalizeHeader(line)

    // Reserves never enter the draw, even when their names are numbered.
    if (/^(SUPLENTE[S]?|RESERVA[S]?|ESPERA|LISTA DE ESPERA)(?:\s|$)/.test(normalized)) break
    if (/^(RACHA|LOCAL|HORARIO|DATA|MASCULINO|FEMININO|MISTO|CATEGORIA|VALOR|PIX|OBS|OBSERVACAO|OBSERVACOES)(?:\s|$)/.test(normalized)) {
      currentPosition = null
      continue
    }
    if (/^\d{1,2}[/:]\d{1,2}(?:\s|$)/.test(line) || /^\d{1,2}:\d{2}(?:\s|$)/.test(line)) continue

    const words = normalized.split(/\s+/)
    const positions = Array.from(new Set(words.map((word) => POSITION_ALIASES[word]).filter(Boolean)))
      .map((position) => position === 'atacante' && words.includes('A') ? 'atacante-a' as const : position)
    const isPositionHeader = positions.length > 0 && words.every((word) => POSITION_ALIASES[word] || HEADER_WORDS.has(word))
    if (isPositionHeader) {
      const compatiblePositions = positions.filter((position) => availablePositions.includes(position))
      currentPosition = null
      if (compatiblePositions.length === 1) {
        currentPosition = compatiblePositions[0]
        if (positions.length > 1) notes.add(`“${line}” será importado como ${currentPosition === 'libero' ? 'líbero' : currentPosition}, conforme o modo escolhido.`)
      } else if (compatiblePositions.length > 1) {
        combinedHeaders.set(normalized, { key: normalized, label: line, positions: compatiblePositions })
        const choice = headerChoices[normalized]
        if (choice && compatiblePositions.includes(choice)) currentPosition = choice
        else ambiguousHeaders.set(normalized, { key: normalized, label: line, positions: compatiblePositions })
      } else {
        skippedSections.add(line)
      }
      continue
    }

    const numbered = line.match(/^\d+\s*[:.)\-–—]\s*(.*)$/)
    const bullet = line.match(/^[-–—•●]\s+(.+)$/)
    if (!numbered && !bullet && /[:：]$/.test(line)) {
      currentPosition = null
      skippedSections.add(line)
      continue
    }
    if (!currentPosition) continue
    const name = cleanText(numbered ? numbered[1] : bullet ? bullet[1] : line)
    if (!name || /^[\s\-–—=./\\]+$/.test(name)) continue
    players.push({
      id: `import-${Date.now()}-${lineIndex}-${Math.random().toString(36).slice(2, 11)}`,
      name,
      position: currentPosition,
      isAtacanteA: currentPosition === 'atacante-a',
      blocks: false,
    })
  }

  return { players, combinedHeaders: Array.from(combinedHeaders.values()), ambiguousHeaders: Array.from(ambiguousHeaders.values()), notes: Array.from(notes), skippedSections: Array.from(skippedSections) }
}
