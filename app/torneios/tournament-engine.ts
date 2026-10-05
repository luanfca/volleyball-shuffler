export type Phase = 'group' | 'roundOf32' | 'roundOf16' | 'quarterfinal' | 'semifinal' | 'thirdPlace' | 'final'

export type BracketMode = 'ranking' | 'crossed'
export type QualificationMode = 'top-two' | 'overall-eight'
export type CrossPattern = 'ABC_FORWARD' | 'ABC_REVERSE' | 'AB_CD' | 'AC_BD' | 'AD_BC'

export interface PhaseRule {
  setsToWin: number
  pointsToWin: number
  tieBreakPoints: number
  winByTwo: boolean
  pointCap?: number
}

export interface TournamentRules {
  group: PhaseRule
  quarterfinal: PhaseRule
  semifinal: PhaseRule
  thirdPlace: PhaseRule
  final: PhaseRule
  hasThirdPlace: boolean
}

export interface TournamentTeam {
  id: string
  name: string
  groupId?: string
}

export interface SetScore {
  a: number
  b: number
}

export interface TournamentMatch {
  id: string
  phase: Phase
  label: string
  slot: number
  groupId?: string
  teamAId?: string
  teamBId?: string
  scores: SetScore[]
  completed: boolean
  winnerId?: string
  loserId?: string
}

export interface Standing {
  team: TournamentTeam
  groupId: string
  played: number
  wins: number
  losses: number
  setsFor: number
  setsAgainst: number
  pointsFor: number
  pointsAgainst: number
  setDiff: number
  pointDiff: number
}

export function groupLabels(count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    let value = index + 1
    let label = ''
    while (value > 0) {
      value -= 1
      label = String.fromCharCode(65 + (value % 26)) + label
      value = Math.floor(value / 26)
    }
    return label
  })
}

export const BEACH_PRESET: TournamentRules = {
  group: { setsToWin: 1, pointsToWin: 21, tieBreakPoints: 15, winByTwo: true },
  quarterfinal: { setsToWin: 2, pointsToWin: 15, tieBreakPoints: 12, winByTwo: true },
  semifinal: { setsToWin: 2, pointsToWin: 15, tieBreakPoints: 12, winByTwo: true },
  thirdPlace: { setsToWin: 2, pointsToWin: 15, tieBreakPoints: 12, winByTwo: true },
  final: { setsToWin: 2, pointsToWin: 21, tieBreakPoints: 15, winByTwo: true },
  hasThirdPlace: true,
}

export function defaultTieBreakPoints(pointsToWin: number): number {
  if (pointsToWin === 21) return 15
  if (pointsToWin === 15) return 12
  return Math.max(5, pointsToWin - 3)
}

export const CROSS_LABELS: Record<CrossPattern, string> = {
  ABC_FORWARD: 'A1 × B2  •  campeões × melhores 3ºs',
  ABC_REVERSE: 'A1 × C2  •  campeões × melhores 3ºs',
  AB_CD: 'A × B  •  C × D',
  AC_BD: 'A × C  •  B × D',
  AD_BC: 'A × D  •  B × C',
}

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]]
  }
  return copy
}

export function drawGroups(teams: TournamentTeam[], groupCount: number): TournamentTeam[] {
  const randomized = shuffled(teams)
  const labels = groupLabels(groupCount)
  return randomized.map((team, index) => ({
    ...team,
    groupId: labels[index % groupCount],
  }))
}

export function createGroupMatches(teams: TournamentTeam[]): TournamentMatch[] {
  const matches: TournamentMatch[] = []
  const groups = Array.from(new Set(teams.map((team) => team.groupId).filter((group): group is string => Boolean(group))))
  for (const groupId of groups) {
    const groupTeams = teams.filter((team) => team.groupId === groupId)
    const rotation: Array<TournamentTeam | null> = [...groupTeams]
    if (rotation.length % 2 !== 0) rotation.push(null)
    const rounds: Array<Array<[TournamentTeam, TournamentTeam]>> = []

    for (let roundIndex = 0; roundIndex < rotation.length - 1; roundIndex += 1) {
      const round: Array<[TournamentTeam, TournamentTeam]> = []
      for (let pairIndex = 0; pairIndex < rotation.length / 2; pairIndex += 1) {
        const first = rotation[pairIndex]
        const second = rotation[rotation.length - 1 - pairIndex]
        if (first && second) {
          round.push(roundIndex % 2 === 0 ? [first, second] : [second, first])
        }
      }
      rounds.push(round)
      rotation.splice(1, 0, rotation.pop()!)
    }

    let slot = 0
    for (const round of rounds) {
      for (const [first, second] of round) {
        matches.push({
          id: makeId(`grupo-${groupId}`),
          phase: 'group',
          label: `Chave ${groupId} · Jogo ${slot + 1}`,
          slot,
          groupId,
          teamAId: first.id,
          teamBId: second.id,
          scores: [],
          completed: false,
        })
        slot += 1
      }
    }
  }
  return matches
}

export function getMatchOutcome(
  scores: SetScore[],
  rule: PhaseRule
): { valid: boolean; error?: string; winner: 'a' | 'b' | null; setsA: number; setsB: number } {
  let setsA = 0
  let setsB = 0
  let decidedAt = -1

  for (let index = 0; index < scores.length; index += 1) {
    const score = scores[index]
    if (!Number.isFinite(score.a) || !Number.isFinite(score.b) || score.a < 0 || score.b < 0) {
      return { valid: false, error: 'Preencha os dois placares com números válidos.', winner: null, setsA, setsB }
    }
    if (score.a === score.b) {
      return { valid: false, error: 'Um set não pode terminar empatado.', winner: null, setsA, setsB }
    }

    const winnerScore = Math.max(score.a, score.b)
    const loserScore = Math.min(score.a, score.b)
    const isTieBreak = rule.setsToWin > 1 && index === rule.setsToWin * 2 - 2
    const targetPoints = isTieBreak
      ? rule.tieBreakPoints ?? defaultTieBreakPoints(rule.pointsToWin)
      : rule.pointsToWin
    const reachedCap = rule.pointCap !== undefined && winnerScore === rule.pointCap
    const reachedTarget = winnerScore >= targetPoints
    const validMargin = !rule.winByTwo || winnerScore - loserScore >= 2 || reachedCap

    if (!reachedTarget || !validMargin) {
      return {
        valid: false,
        error: `${isTieBreak ? 'O tie-break' : 'O set'} precisa chegar a ${targetPoints}${rule.winByTwo ? ' com 2 pontos de diferença' : ''}.`,
        winner: null,
        setsA,
        setsB,
      }
    }
    if (rule.pointCap !== undefined && winnerScore > rule.pointCap) {
      return { valid: false, error: `O limite deste set é ${rule.pointCap} pontos.`, winner: null, setsA, setsB }
    }

    if (score.a > score.b) setsA += 1
    else setsB += 1

    if (setsA === rule.setsToWin || setsB === rule.setsToWin) {
      decidedAt = index
      break
    }
  }

  if (decidedAt < 0) {
    return {
      valid: false,
      error: `Informe os sets até um time vencer ${rule.setsToWin}.`,
      winner: null,
      setsA,
      setsB,
    }
  }
  if (decidedAt !== scores.length - 1) {
    return { valid: false, error: 'Há sets preenchidos depois da partida já estar decidida.', winner: null, setsA, setsB }
  }

  return { valid: true, winner: setsA > setsB ? 'a' : 'b', setsA, setsB }
}

export function calculateStandings(
  teams: TournamentTeam[],
  matches: TournamentMatch[],
  groupId: string
): Standing[] {
  const rows = teams
    .filter((team) => team.groupId === groupId)
    .map<Standing>((team) => ({
      team,
      groupId,
      played: 0,
      wins: 0,
      losses: 0,
      setsFor: 0,
      setsAgainst: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      setDiff: 0,
      pointDiff: 0,
    }))

  const byTeam = new Map(rows.map((row) => [row.team.id, row]))
  const groupMatches = matches.filter((match) => match.groupId === groupId && match.completed)

  for (const match of groupMatches) {
    const rowA = match.teamAId ? byTeam.get(match.teamAId) : undefined
    const rowB = match.teamBId ? byTeam.get(match.teamBId) : undefined
    if (!rowA || !rowB) continue

    rowA.played += 1
    rowB.played += 1
    if (match.winnerId === rowA.team.id) {
      rowA.wins += 1
      rowB.losses += 1
    } else {
      rowB.wins += 1
      rowA.losses += 1
    }

    for (const score of match.scores) {
      rowA.pointsFor += score.a
      rowA.pointsAgainst += score.b
      rowB.pointsFor += score.b
      rowB.pointsAgainst += score.a
      if (score.a > score.b) {
        rowA.setsFor += 1
        rowB.setsAgainst += 1
      } else {
        rowB.setsFor += 1
        rowA.setsAgainst += 1
      }
    }
  }

  for (const row of rows) {
    row.setDiff = row.setsFor - row.setsAgainst
    row.pointDiff = row.pointsFor - row.pointsAgainst
  }

  return rows.sort((left, right) => {
    if (right.wins !== left.wins) return right.wins - left.wins
    if (right.setDiff !== left.setDiff) return right.setDiff - left.setDiff
    if (right.pointDiff !== left.pointDiff) return right.pointDiff - left.pointDiff
    if (left.pointsAgainst !== right.pointsAgainst) return left.pointsAgainst - right.pointsAgainst
    if (right.pointsFor !== left.pointsFor) return right.pointsFor - left.pointsFor

    const direct = groupMatches.find(
      (match) =>
        (match.teamAId === left.team.id && match.teamBId === right.team.id) ||
        (match.teamAId === right.team.id && match.teamBId === left.team.id)
    )
    if (direct?.winnerId === left.team.id) return -1
    if (direct?.winnerId === right.team.id) return 1
    return left.team.name.localeCompare(right.team.name, 'pt-BR')
  })
}

export function hasUnequalGroupSizes(standings: Record<string, Standing[]>, groups: string[]): boolean {
  return new Set(groups.map((group) => standings[group]?.length ?? 0)).size > 1
}

export function rankOverall(rows: Standing[], normalizeByMatches = false): Standing[] {
  return [...rows].sort((left, right) => {
    if (normalizeByMatches) {
      // Compare exact ratios, not rounded percentages. A team without games has no campaign yet.
      if (!left.played || !right.played) {
        if (left.played !== right.played) return left.played ? -1 : 1
        return left.team.name.localeCompare(right.team.name, 'pt-BR')
      }
      const compareAverage = (field: 'wins' | 'setDiff' | 'pointDiff' | 'pointsAgainst' | 'pointsFor') =>
        right[field] * left.played - left[field] * right.played
      return compareAverage('wins')
        || compareAverage('setDiff')
        || compareAverage('pointDiff')
        || -compareAverage('pointsAgainst')
        || compareAverage('pointsFor')
        || left.team.name.localeCompare(right.team.name, 'pt-BR')
    }
    if (right.wins !== left.wins) return right.wins - left.wins
    if (right.setDiff !== left.setDiff) return right.setDiff - left.setDiff
    if (right.pointDiff !== left.pointDiff) return right.pointDiff - left.pointDiff
    if (left.pointsAgainst !== right.pointsAgainst) return left.pointsAgainst - right.pointsAgainst
    if (right.pointsFor !== left.pointsFor) return right.pointsFor - left.pointsFor
    return left.team.name.localeCompare(right.team.name, 'pt-BR')
  })
}

/** Use the same qualifying teams in the ranking display and in the actual bracket. */
export function rankQualifiedTeams(
  standings: Record<string, Standing[]>, groups: string[], qualificationMode: QualificationMode,
  qualifiersPerGroup: number, qualifierCount: number
): Standing[] {
  const normalizeByMatches = hasUnequalGroupSizes(standings, groups)
  const allRows = groups.flatMap((group) => standings[group] ?? [])
  if (qualificationMode !== 'top-two') return rankOverall(allRows, normalizeByMatches).slice(0, qualifierCount)
  const guaranteed = groups.flatMap((group) => (standings[group] ?? []).slice(0, qualifiersPerGroup))
  const guaranteedIds = new Set(guaranteed.map((row) => row.team.id))
  const remaining = groups.length === 3 && qualifiersPerGroup === 2 && qualifierCount === 8
    ? groups.flatMap((group) => standings[group]?.[2] ? [standings[group][2]] : [])
    : allRows.filter((row) => !guaranteedIds.has(row.team.id))
  const additional = rankOverall(remaining, normalizeByMatches).slice(0, Math.max(0, qualifierCount - guaranteed.length))
  return rankOverall([...guaranteed, ...additional], normalizeByMatches)
}

function knockoutLabel(phase: Phase, slot: number): string {
  if (phase === 'roundOf32') return `Primeira eliminatória · Jogo ${slot + 1}`
  if (phase === 'roundOf16') return `Oitavas · Jogo ${slot + 1}`
  if (phase === 'quarterfinal') return `Quartas · Jogo ${slot + 1}`
  if (phase === 'semifinal') return `Semifinal ${slot + 1}`
  return phase === 'final' ? 'Grande final' : 'Disputa de 3º lugar'
}

function initialPhase(size: number): 'roundOf32' | 'roundOf16' | 'quarterfinal' | 'semifinal' | 'final' {
  if (size >= 32) return 'roundOf32'
  if (size >= 16) return 'roundOf16'
  if (size >= 8) return 'quarterfinal'
  if (size >= 4) return 'semifinal'
  return 'final'
}

function seedOrder(size: number): number[] {
  let order = [1, 2]
  while (order.length < size) {
    const nextSize = order.length * 2
    order = order.flatMap((seed) => [seed, nextSize + 1 - seed])
  }
  return order
}

function matchFromRows(first: Standing, second: Standing, slot: number, phase: Phase): TournamentMatch {
  return {
    id: makeId(phase),
    phase,
    label: knockoutLabel(phase, slot),
    slot,
    teamAId: first.team.id,
    teamBId: second.team.id,
    scores: [],
    completed: false,
  }
}

export function createKnockout(
  standings: Record<string, Standing[]>,
  groups: string[],
  qualificationMode: QualificationMode,
  bracketMode: BracketMode,
  crossPattern: CrossPattern,
  qualifiersPerGroup: number,
  qualifierCount: number
): { matches: TournamentMatch[]; seeded: Standing[] } {
  // Choose once from all groups, retaining this policy for every qualification subset.
  const normalizeByMatches = hasUnequalGroupSizes(standings, groups)
  const seeded = rankQualifiedTeams(standings, groups, qualificationMode, qualifiersPerGroup, qualifierCount)

  const crossedAvailable = bracketMode === 'crossed' && qualificationMode === 'top-two' && (groups.length === 3 || groups.length === 4) && qualifiersPerGroup === 2 && qualifierCount === 8
  if (!crossedAvailable) {
    const phase = initialPhase(qualifierCount)
    const order = seedOrder(qualifierCount)
    const pairs = Array.from({ length: qualifierCount / 2 }, (_, index) => [order[index * 2] - 1, order[index * 2 + 1] - 1])
    return {
      seeded,
      matches: pairs.map(([first, second], slot) => matchFromRows(seeded[first], seeded[second], slot, phase)),
    }
  }

  if (groups.length === 3) {
    const selectedPattern = crossPattern === 'ABC_FORWARD' ? 'ABC_FORWARD' : 'ABC_REVERSE'
    const bestThirds = rankOverall(groups.map((group) => standings[group][2]).filter(Boolean), normalizeByMatches).slice(0, 2)
    const fixedRunnerGroup = selectedPattern === 'ABC_REVERSE' ? 'C' : 'B'
    const otherRunnerGroup = selectedPattern === 'ABC_REVERSE' ? 'B' : 'C'
    const winnerGroups = ['B', 'C']
    const assignments = [[bestThirds[0], bestThirds[1]], [bestThirds[1], bestThirds[0]]]
    const assignedThirds = assignments.find((items) => items.every((row, index) => row.groupId !== winnerGroups[index])) ?? assignments[0]
    return {
      seeded,
      matches: [
        matchFromRows(standings.A[0], standings[fixedRunnerGroup][1], 0, 'quarterfinal'),
        matchFromRows(standings.B[0], assignedThirds[0], 1, 'quarterfinal'),
        matchFromRows(standings.C[0], assignedThirds[1], 2, 'quarterfinal'),
        matchFromRows(standings.A[1], standings[otherRunnerGroup][1], 3, 'quarterfinal'),
      ],
    }
  }

  const groupPairs: Record<'AB_CD' | 'AC_BD' | 'AD_BC', Array<[string, string]>> = {
    AB_CD: [['A', 'B'], ['B', 'A'], ['C', 'D'], ['D', 'C']],
    AC_BD: [['A', 'C'], ['C', 'A'], ['B', 'D'], ['D', 'B']],
    AD_BC: [['A', 'D'], ['D', 'A'], ['B', 'C'], ['C', 'B']],
  }
  return {
    seeded,
    matches: groupPairs[crossPattern === 'AB_CD' || crossPattern === 'AD_BC' ? crossPattern : 'AC_BD'].map(([winnerGroup, runnerGroup], slot) =>
      matchFromRows(standings[winnerGroup][0], standings[runnerGroup][1], slot, 'quarterfinal')
    ),
  }
}

export function createNextRound(
  previous: TournamentMatch[],
  phase: 'roundOf16' | 'quarterfinal' | 'semifinal' | 'final' | 'thirdPlace'
): TournamentMatch[] {
  if (phase === 'roundOf16' || phase === 'quarterfinal' || phase === 'semifinal') {
    return Array.from({ length: previous.length / 2 }, (_, slot) => ({
      id: makeId(phase),
      phase,
      label: knockoutLabel(phase, slot),
      slot,
      teamAId: previous[slot * 2].winnerId,
      teamBId: previous[slot * 2 + 1].winnerId,
      scores: [],
      completed: false,
    }))
  }

  const useLosers = phase === 'thirdPlace'
  return [{
    id: makeId(phase),
    phase,
    label: phase === 'final' ? 'Grande final' : 'Disputa de 3º lugar',
    slot: 0,
    teamAId: useLosers ? previous[0].loserId : previous[0].winnerId,
    teamBId: useLosers ? previous[1].loserId : previous[1].winnerId,
    scores: [],
    completed: false,
  }]
}

export function phaseRule(rules: TournamentRules, phase: Phase): PhaseRule {
  return phase === 'roundOf32' || phase === 'roundOf16' ? rules.quarterfinal : rules[phase]
}

export function ruleSummary(rule: PhaseRule): string {
  const maxSets = rule.setsToWin * 2 - 1
  return rule.setsToWin === 1
    ? `Set único de ${rule.pointsToWin}`
    : `Melhor de ${maxSets} · sets de ${rule.pointsToWin} · tie-break de ${rule.tieBreakPoints ?? defaultTieBreakPoints(rule.pointsToWin)}`
}
