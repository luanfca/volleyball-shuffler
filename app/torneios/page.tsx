'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  BEACH_PRESET, BracketMode, CROSS_LABELS, CrossPattern, Phase,
  PhaseRule, QualificationMode, SetScore, Standing, TournamentMatch,
  TournamentRules, TournamentTeam, calculateStandings, createGroupMatches,
  createKnockout, createNextRound, defaultTieBreakPoints, drawGroups, getMatchOutcome, groupLabels,
  hasUnequalGroupSizes, makeId, phaseRule, rankOverall, rankQualifiedTeams, ruleSummary,
} from './tournament-engine'

type ActiveTab = 'groups' | 'matches' | 'standings' | 'bracket' | 'rules'
type DraftScore = { a: string; b: string }
const STORAGE_KEY = 'volleyshuffle-tournament-v1'
const GROUP_SCHEDULE_VERSION = 2

const SAMPLE_TEAMS = [
  'Areia Brava', 'Bola no Alto', 'Dupla Dinâmica', 'Vento Sul',
  'Rede Quente', 'Maré Alta', 'Os Cascudos', 'Pé na Areia',
  'Bloqueio Duplo', 'Sol Nascente', 'Resenha Vôlei', 'Saque Forte',
  'Litoral 21', 'Sem Bloqueio', 'Alta Pressão', 'Última Bola',
]

const PHASE_META: Record<Exclude<Phase, 'group'>, { title: string; eyebrow: string; accent: string }> = {
  roundOf32: { title: 'Primeira eliminatória', eyebrow: '32 classificados', accent: 'from-lime-500/25 to-court-card' },
  roundOf16: { title: 'Oitavas de final', eyebrow: '16 classificados', accent: 'from-lime-500/25 to-court-card' },
  quarterfinal: { title: 'Quartas de final', eyebrow: '8 melhores', accent: 'from-lime-500/25 to-court-card' },
  semifinal: { title: 'Semifinais', eyebrow: '4 na disputa', accent: 'from-lime-500/25 to-court-card' },
  thirdPlace: { title: 'Disputa de 3º lugar', eyebrow: 'Lugar no pódio', accent: 'from-amber-600 to-orange-700' },
  final: { title: 'Grande final', eyebrow: 'Vale o título', accent: 'from-amber-400 via-yellow-500 to-orange-600' },
}

function clonePreset(): TournamentRules {
  return JSON.parse(JSON.stringify(BEACH_PRESET)) as TournamentRules
}

function normalizeRules(savedRules?: Partial<TournamentRules>): TournamentRules {
  const preset = clonePreset()
  const normalizeRule = (savedRule: Partial<PhaseRule> | undefined, fallback: PhaseRule): PhaseRule => {
    const pointsToWin = savedRule?.pointsToWin ?? fallback.pointsToWin
    return {
      ...fallback,
      ...savedRule,
      pointsToWin,
      tieBreakPoints: savedRule?.tieBreakPoints ?? defaultTieBreakPoints(pointsToWin),
    }
  }
  return {
    group: normalizeRule(savedRules?.group, preset.group),
    quarterfinal: normalizeRule(savedRules?.quarterfinal, preset.quarterfinal),
    semifinal: normalizeRule(savedRules?.semifinal, preset.semifinal),
    thirdPlace: normalizeRule(savedRules?.thirdPlace, preset.thirdPlace),
    final: normalizeRule(savedRules?.final, preset.final),
    hasThirdPlace: savedRules?.hasThirdPlace ?? preset.hasThirdPlace,
  }
}

function scoreText(match: TournamentMatch): string {
  return match.completed ? match.scores.map((score) => `${score.a}–${score.b}`).join(' · ') : '×'
}

function phaseTitle(phase: Phase): string {
  return phase === 'group' ? 'Fase de chaves' : PHASE_META[phase].title
}

function RuleCard({ title, subtitle, rule, onChange, accent = 'emerald', disabled = false }: {
  title: string
  subtitle: string
  rule: PhaseRule
  onChange: (rule: PhaseRule) => void
  accent?: 'emerald' | 'blue' | 'violet' | 'amber'
  disabled?: boolean
}) {
  const accents = {
    emerald: 'from-lime-400/15 to-lime-500/[0.025] border-lime-400/20 text-lime-300',
    blue: 'from-lime-400/15 to-lime-500/[0.025] border-lime-400/20 text-lime-300',
    violet: 'from-lime-400/15 to-lime-500/[0.025] border-lime-400/20 text-lime-300',
    amber: 'from-amber-400/20 to-orange-500/5 border-amber-400/20 text-amber-300',
  }
  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 sm:p-5 ${accents[accent]} ${disabled ? 'opacity-40' : ''}`}>
      <div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-70">{subtitle}</p><h3 className="mt-1 font-display text-lg font-bold text-white">{title}</h3></div>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="mb-1.5 block text-[11px] font-medium text-gray-400">Sets para vencer</span><select value={rule.setsToWin} disabled={disabled} onChange={(event) => onChange({ ...rule, setsToWin: Number(event.target.value) })} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm font-semibold text-white outline-none">{[1, 2, 3].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label><span className="mb-1.5 block text-[11px] font-medium text-gray-400">Pontos por set</span><input type="number" min={5} max={50} value={rule.pointsToWin} disabled={disabled} onChange={(event) => { const pointsToWin = Math.max(5, Number(event.target.value)); const followsDefault = rule.tieBreakPoints === defaultTieBreakPoints(rule.pointsToWin); onChange({ ...rule, pointsToWin, tieBreakPoints: followsDefault ? defaultTieBreakPoints(pointsToWin) : rule.tieBreakPoints }) }} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm font-semibold text-white outline-none" /></label>
      </div>
      {rule.setsToWin > 1 && <label className="mt-3 block"><span className="mb-1.5 block text-[11px] font-medium text-gray-400">Pontos no tie-break <span className="text-gray-600">· set decisivo</span></span><input type="number" min={5} max={50} value={rule.tieBreakPoints} disabled={disabled} onChange={(event) => onChange({ ...rule, tieBreakPoints: Math.max(5, Number(event.target.value)) })} className="w-full rounded-xl border border-court-accent/15 bg-court-accent/[0.045] px-3 py-2.5 text-sm font-bold text-court-accent outline-none focus:border-court-accent/40" /></label>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled} onClick={() => onChange({ ...rule, winByTwo: !rule.winByTwo })} className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${rule.winByTwo ? 'border-white/20 bg-white/10 text-white' : 'border-white/5 bg-black/10 text-gray-500'}`}>{rule.winByTwo ? '✓ Diferença de 2' : 'Diferença livre'}</button>
        <label className="flex items-center gap-2 rounded-full border border-white/10 bg-black/10 px-3 py-1.5 text-[11px] text-gray-400">Limite<input type="number" min={rule.pointsToWin} placeholder="—" value={rule.pointCap ?? ''} disabled={disabled} onChange={(event) => onChange({ ...rule, pointCap: event.target.value ? Math.max(rule.pointsToWin, Number(event.target.value)) : undefined })} className="w-9 bg-transparent text-center font-bold text-white outline-none placeholder:text-gray-600" /></label>
      </div>
      <p className="mt-4 text-xs font-medium text-white/70">{ruleSummary(rule)}</p>
    </div>
  )
}

function TeamName({ id, teams }: { id?: string; teams: TournamentTeam[] }) {
  return <>{teams.find((item) => item.id === id)?.name ?? 'A definir'}</>
}

function KnockoutMatchCard({ match, teams, locked, onOpen, featured = false }: {
  match: TournamentMatch
  teams: TournamentTeam[]
  locked: boolean
  onOpen: () => void
  featured?: boolean
}) {
  const setsA = match.scores.filter((score) => score.a > score.b).length
  const setsB = match.scores.filter((score) => score.b > score.a).length
  const teamA = teams.find((team) => team.id === match.teamAId)?.name ?? 'A definir'
  const teamB = teams.find((team) => team.id === match.teamBId)?.name ?? 'A definir'
  const teamRow = (name: string, score: number, isWinner: boolean) => (
    <div className={`relative flex items-center gap-3 overflow-hidden rounded-lg border px-3 py-3 ${isWinner ? 'border-court-accent/25 bg-gradient-to-r from-court-accent/[0.13] to-court-accent/[0.035]' : 'border-white/[0.055] bg-white/[0.025]'}`}>
      {isWinner && <span className="absolute inset-y-0 left-0 w-0.5 bg-court-accent" />}
      <span className={`min-w-0 flex-1 truncate text-sm font-bold ${isWinner ? 'text-court-accent' : 'text-gray-200'}`}>{name}</span>
      <strong className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-sport text-xl ${isWinner ? 'bg-court-accent text-[#101212]' : 'bg-white/[0.06] text-gray-400'}`}>{match.completed ? score : '—'}</strong>
    </div>
  )

  return (
    <button disabled={locked} onClick={onOpen} className={`group relative w-full overflow-hidden rounded-xl border bg-[#111414]/90 text-left transition-all disabled:cursor-default ${featured ? 'p-4 sm:p-5' : 'p-3.5'} ${match.completed ? 'border-white/[0.11] shadow-[0_18px_50px_rgba(0,0,0,0.18)]' : 'border-white/[0.07] hover:-translate-y-0.5 hover:border-court-accent/25'}`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-[9px] font-black uppercase tracking-[0.15em] text-gray-600">{match.label}</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[8px] font-black uppercase tracking-wider ${match.completed ? 'border-court-accent/15 bg-court-accent/[0.07] text-court-accent' : 'border-white/[0.07] bg-white/[0.025] text-gray-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${match.completed ? 'bg-court-accent' : 'bg-gray-700'}`} />{match.completed ? 'Finalizado' : 'Aguardando'}</span>
      </div>
      <div className="space-y-2">
        {teamRow(teamA, setsA, match.winnerId === match.teamAId)}
        {teamRow(teamB, setsB, match.winnerId === match.teamBId)}
      </div>
      <div className="mt-3 flex min-h-7 items-center justify-center border-t border-white/[0.055] pt-3">
        {match.completed ? <div className="flex flex-wrap justify-center gap-1.5">{match.scores.map((score, index) => <span key={index} className="rounded-md bg-white/[0.045] px-2 py-1 text-[9px] font-bold text-gray-500">{score.a}<span className="mx-1 text-gray-700">:</span>{score.b}</span>)}</div> : <span className="text-[9px] font-black uppercase tracking-[0.14em] text-gray-600 group-hover:text-court-accent">Lançar resultado →</span>}
      </div>
    </button>
  )
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const safeRadius = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.roundRect(x, y, width, height, safeRadius)
}

function fitCanvasText(
  context: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  initialSize: number,
  minimumSize = 24,
  weight = 700
) {
  let size = initialSize
  do {
    context.font = `${weight} ${size}px Inter, Arial, sans-serif`
    if (context.measureText(value).width <= maxWidth) break
    size -= 2
  } while (size > minimumSize)
}

function renderGroupsShareImage(
  tournamentName: string,
  groups: Array<{ id: string; teams: TournamentTeam[] }>
): HTMLCanvasElement {
  const width = 1080
  const scale = 2
  const columns = groups.length === 1 ? 1 : 2
  const gap = 28
  const side = 58
  const cardWidth = (width - side * 2 - gap * (columns - 1)) / columns
  const maxTeams = Math.max(1, ...groups.map((group) => group.teams.length))
  const cardHeight = 112 + maxTeams * 64 + 24
  const rows = Math.ceil(groups.length / columns)
  const height = 350 + rows * cardHeight + Math.max(0, rows - 1) * gap + 120
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const context = canvas.getContext('2d')!
  context.scale(scale, scale)

  const background = context.createLinearGradient(0, 0, width, height)
  background.addColorStop(0, '#0b0d0d')
  background.addColorStop(0.55, '#151819')
  background.addColorStop(1, '#090b0b')
  context.fillStyle = background
  context.fillRect(0, 0, width, height)

  context.fillStyle = 'rgba(210, 243, 74, 0.06)'
  context.beginPath()
  context.arc(80, 40, 310, 0, Math.PI * 2)
  context.fill()
  context.save()
  context.translate(930, 80)
  context.rotate(-0.24)
  context.fillStyle = '#d2f34a'
  context.fillRect(0, 0, 118, 13)
  context.fillRect(36, 28, 82, 7)
  context.restore()

  context.fillStyle = '#d2f34a'
  context.font = '800 24px Inter, Arial, sans-serif'
  context.fillText('VOLLEYSHUFFLE  /  TORNEIO', side, 76)
  context.fillStyle = '#f5f7f2'
  fitCanvasText(context, tournamentName.toUpperCase(), width - side * 2, 62, 38, 900)
  context.fillText(tournamentName.toUpperCase(), side, 154)
  context.fillStyle = '#929b9d'
  context.font = '600 24px Inter, Arial, sans-serif'
  context.fillText(`${groups.reduce((total, group) => total + group.teams.length, 0)} TIMES  ·  ${groups.length} ${groups.length === 1 ? 'CHAVE' : 'CHAVES'}`, side, 202)

  context.fillStyle = '#d2f34a'
  context.fillRect(side, 246, 84, 6)
  context.fillStyle = '#f5f7f2'
  context.font = '900 32px Inter, Arial, sans-serif'
  context.fillText('CHAVES SORTEADAS', side, 300)

  groups.forEach((group, groupIndex) => {
    const column = groupIndex % columns
    const row = Math.floor(groupIndex / columns)
    const x = side + column * (cardWidth + gap)
    const y = 330 + row * (cardHeight + gap)

    roundedRect(context, x, y, cardWidth, cardHeight, 18)
    context.fillStyle = '#1a1e1f'
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.11)'
    context.lineWidth = 2
    context.stroke()
    context.fillStyle = '#d2f34a'
    context.fillRect(x, y, 7, 74)

    context.fillStyle = '#f6f8f4'
    context.font = '900 34px Inter, Arial, sans-serif'
    context.fillText(`CHAVE ${group.id}`, x + 28, y + 47)
    context.fillStyle = '#7f898b'
    context.font = '700 16px Inter, Arial, sans-serif'
    context.fillText(`${group.teams.length} ${group.teams.length === 1 ? 'TIME' : 'TIMES'} · FASE INICIAL`, x + 28, y + 77)
    roundedRect(context, x + cardWidth - 70, y + 22, 44, 44, 10)
    context.fillStyle = 'rgba(210,243,74,0.10)'
    context.fill()
    context.strokeStyle = 'rgba(210,243,74,0.24)'
    context.lineWidth = 1.5
    context.stroke()
    context.fillStyle = '#d2f34a'
    context.font = '900 24px Inter, Arial, sans-serif'
    context.textAlign = 'center'
    context.fillText(group.id, x + cardWidth - 48, y + 52)
    context.textAlign = 'left'

    group.teams.forEach((team, teamIndex) => {
      const teamY = y + 104 + teamIndex * 64
      roundedRect(context, x + 22, teamY, cardWidth - 44, 50, 9)
      context.fillStyle = 'rgba(255,255,255,0.035)'
      context.fill()
      context.strokeStyle = 'rgba(255,255,255,0.055)'
      context.lineWidth = 1
      context.stroke()
      context.beginPath()
      context.arc(x + 43, teamY + 25, 5, 0, Math.PI * 2)
      context.fillStyle = '#d2f34a'
      context.fill()
      context.fillStyle = '#f5f7f2'
      fitCanvasText(context, team.name, cardWidth - 102, 23, 18, 700)
      context.fillText(team.name, x + 62, teamY + 33)
    })
  })

  context.fillStyle = '#747d7f'
  context.font = '600 20px Inter, Arial, sans-serif'
  context.fillText('JOGO JUSTO. MAIS VÔLEI.', side, height - 57)
  context.textAlign = 'right'
  context.fillStyle = '#d2f34a'
  context.font = '800 20px Inter, Arial, sans-serif'
  context.fillText('DO SORTEIO AO PÓDIO', width - side, height - 57)
  context.textAlign = 'left'

  return canvas
}

function renderMatchesShareImage(
  tournamentName: string,
  groups: Array<{ id: string; matches: TournamentMatch[] }>,
  teams: TournamentTeam[]
): HTMLCanvasElement {
  const width = 1080
  const scale = 2
  const columns = groups.length === 1 ? 1 : 2
  const gap = 28
  const side = 58
  const cardWidth = (width - side * 2 - gap * (columns - 1)) / columns
  const maxMatches = Math.max(1, ...groups.map((group) => group.matches.length))
  const cardHeight = 112 + maxMatches * 82 + 24
  const rows = Math.ceil(groups.length / columns)
  const height = 350 + rows * cardHeight + Math.max(0, rows - 1) * gap + 120
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const context = canvas.getContext('2d')!
  context.scale(scale, scale)

  const background = context.createLinearGradient(0, 0, width, height)
  background.addColorStop(0, '#0b0d0d')
  background.addColorStop(0.55, '#151819')
  background.addColorStop(1, '#090b0b')
  context.fillStyle = background
  context.fillRect(0, 0, width, height)

  context.fillStyle = 'rgba(210, 243, 74, 0.06)'
  context.beginPath()
  context.arc(80, 40, 310, 0, Math.PI * 2)
  context.fill()
  context.save()
  context.translate(930, 80)
  context.rotate(-0.24)
  context.fillStyle = '#d2f34a'
  context.fillRect(0, 0, 118, 13)
  context.fillRect(36, 28, 82, 7)
  context.restore()

  const matchCount = groups.reduce((total, group) => total + group.matches.length, 0)
  context.fillStyle = '#d2f34a'
  context.font = '800 24px Inter, Arial, sans-serif'
  context.fillText('VOLLEYSHUFFLE  /  TORNEIO', side, 76)
  context.fillStyle = '#f5f7f2'
  fitCanvasText(context, tournamentName.toUpperCase(), width - side * 2, 62, 38, 900)
  context.fillText(tournamentName.toUpperCase(), side, 154)
  context.fillStyle = '#929b9d'
  context.font = '600 24px Inter, Arial, sans-serif'
  context.fillText(`${teams.length} TIMES  ·  ${groups.length} ${groups.length === 1 ? 'CHAVE' : 'CHAVES'}  ·  ${matchCount} ${matchCount === 1 ? 'JOGO' : 'JOGOS'}`, side, 202)

  context.fillStyle = '#d2f34a'
  context.fillRect(side, 246, 84, 6)
  context.fillStyle = '#f5f7f2'
  context.font = '900 32px Inter, Arial, sans-serif'
  context.fillText('AGENDA DA FASE DE CHAVES', side, 300)

  const teamName = (teamId?: string) => teams.find((team) => team.id === teamId)?.name ?? 'A definir'

  groups.forEach((group, groupIndex) => {
    const column = groupIndex % columns
    const row = Math.floor(groupIndex / columns)
    const x = side + column * (cardWidth + gap)
    const y = 330 + row * (cardHeight + gap)

    roundedRect(context, x, y, cardWidth, cardHeight, 18)
    context.fillStyle = '#1a1e1f'
    context.fill()
    context.strokeStyle = 'rgba(255,255,255,0.11)'
    context.lineWidth = 2
    context.stroke()
    context.fillStyle = '#d2f34a'
    context.fillRect(x, y, 7, 74)

    context.fillStyle = '#f6f8f4'
    context.font = '900 34px Inter, Arial, sans-serif'
    context.fillText(`CHAVE ${group.id}`, x + 28, y + 47)
    context.fillStyle = '#7f898b'
    context.font = '700 16px Inter, Arial, sans-serif'
    context.fillText(`${group.matches.length} ${group.matches.length === 1 ? 'JOGO' : 'JOGOS'} · FASE INICIAL`, x + 28, y + 77)
    roundedRect(context, x + cardWidth - 70, y + 22, 44, 44, 10)
    context.fillStyle = 'rgba(210,243,74,0.10)'
    context.fill()
    context.strokeStyle = 'rgba(210,243,74,0.24)'
    context.lineWidth = 1.5
    context.stroke()
    context.fillStyle = '#d2f34a'
    context.font = '900 24px Inter, Arial, sans-serif'
    context.textAlign = 'center'
    context.fillText(group.id, x + cardWidth - 48, y + 52)
    context.textAlign = 'left'

    group.matches.forEach((match, matchIndex) => {
      const matchY = y + 104 + matchIndex * 82
      roundedRect(context, x + 22, matchY, cardWidth - 44, 68, 9)
      context.fillStyle = match.completed ? 'rgba(210,243,74,0.055)' : 'rgba(255,255,255,0.035)'
      context.fill()
      context.strokeStyle = match.completed ? 'rgba(210,243,74,0.16)' : 'rgba(255,255,255,0.055)'
      context.lineWidth = 1
      context.stroke()

      context.fillStyle = '#778083'
      context.font = '800 11px Inter, Arial, sans-serif'
      context.fillText(`JOGO ${String(matchIndex + 1).padStart(2, '0')}`, x + 38, matchY + 18)
      context.textAlign = 'right'
      context.fillStyle = match.completed ? '#d2f34a' : '#778083'
      context.fillText(match.completed ? scoreText(match) : 'A REALIZAR', x + cardWidth - 38, matchY + 18)

      const leftName = teamName(match.teamAId)
      const rightName = teamName(match.teamBId)
      context.textAlign = 'left'
      context.fillStyle = '#f5f7f2'
      fitCanvasText(context, leftName, cardWidth / 2 - 78, 18, 14, 700)
      context.fillText(leftName, x + 38, matchY + 49)
      context.textAlign = 'right'
      fitCanvasText(context, rightName, cardWidth / 2 - 78, 18, 14, 700)
      context.fillText(rightName, x + cardWidth - 38, matchY + 49)
      context.textAlign = 'center'
      context.fillStyle = '#d2f34a'
      context.font = '900 12px Inter, Arial, sans-serif'
      context.fillText('VS', x + cardWidth / 2, matchY + 49)
      context.textAlign = 'left'
    })
  })

  context.fillStyle = '#747d7f'
  context.font = '600 20px Inter, Arial, sans-serif'
  context.fillText('JOGO JUSTO. MAIS VÔLEI.', side, height - 57)
  context.textAlign = 'right'
  context.fillStyle = '#d2f34a'
  context.font = '800 20px Inter, Arial, sans-serif'
  context.fillText('DO SORTEIO AO PÓDIO', width - side, height - 57)
  context.textAlign = 'left'

  return canvas
}

export default function TournamentsPage() {
  const [view, setView] = useState<'setup' | 'active'>('setup')
  const [activeTab, setActiveTab] = useState<ActiveTab>('groups')
  const [name, setName] = useState('Open de Vôlei de Areia')
  const [teamNames, setTeamNames] = useState<string[]>(Array.from({ length: 8 }, () => ''))
  const [groupCount, setGroupCount] = useState(2)
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState(2)
  const [qualifierCount, setQualifierCount] = useState(4)
  const [rules, setRules] = useState<TournamentRules>(clonePreset)
  const [qualificationMode, setQualificationMode] = useState<QualificationMode>('top-two')
  const [bracketMode, setBracketMode] = useState<BracketMode>('crossed')
  const [crossPattern, setCrossPattern] = useState<CrossPattern>('AC_BD')
  const [teams, setTeams] = useState<TournamentTeam[]>([])
  const [matches, setMatches] = useState<TournamentMatch[]>([])
  const [setupError, setSetupError] = useState('')
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null)
  const [draftScores, setDraftScores] = useState<DraftScore[]>([])
  const [scoreError, setScoreError] = useState('')
  const [shareGroupsStatus, setShareGroupsStatus] = useState<'idle' | 'preparing' | 'shared' | 'downloaded' | 'error'>('idle')
  const [shareMatchesStatus, setShareMatchesStatus] = useState<'idle' | 'preparing' | 'shared' | 'downloaded' | 'error'>('idle')
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations().then((registrations) =>
        Promise.all(registrations.map((registration) => registration.unregister()))
      ).catch(() => {})
      if ('caches' in window) {
        caches.keys().then((keys) =>
          Promise.all(keys.filter((key) => key.startsWith('volleyshuffle-')).map((key) => caches.delete(key)))
        ).catch(() => {})
      }
      return
    }
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch(() => {})
  }, [])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const data = JSON.parse(saved)
        const savedTeams: TournamentTeam[] = data.teams ?? []
        const savedMatches: TournamentMatch[] = data.matches ?? []
        const groupMatches = savedMatches.filter((match) => match.phase === 'group')
        const canRefreshSchedule = data.groupScheduleVersion !== GROUP_SCHEDULE_VERSION
          && savedTeams.length > 0
          && groupMatches.length > 0
          && groupMatches.every((match) => !match.completed)
          && savedMatches.every((match) => match.phase === 'group')
        const restoredMatches = canRefreshSchedule ? createGroupMatches(savedTeams) : savedMatches
        setView(data.view ?? 'setup'); setName(data.name ?? 'Open de Vôlei de Areia')
        setTeamNames(data.teamNames ?? Array.from({ length: 8 }, () => '')); setRules(normalizeRules(data.rules))
        setGroupCount(data.groupCount ?? 4); setQualifiersPerGroup(data.qualifiersPerGroup ?? 2); setQualifierCount(data.qualifierCount ?? 8)
        setQualificationMode(data.qualificationMode ?? 'top-two'); setBracketMode(data.bracketMode ?? 'crossed')
        setCrossPattern(data.crossPattern ?? 'AC_BD'); setTeams(savedTeams); setMatches(restoredMatches)
      }
    } catch { localStorage.removeItem(STORAGE_KEY) } finally { setHydrated(true) }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ view, name, teamNames, groupCount, qualifiersPerGroup, qualifierCount, rules, qualificationMode, bracketMode, crossPattern, teams, matches, groupScheduleVersion: GROUP_SCHEDULE_VERSION }))
  }, [hydrated, view, name, teamNames, groupCount, qualifiersPerGroup, qualifierCount, rules, qualificationMode, bracketMode, crossPattern, teams, matches])

  const groupIds = useMemo(() => groupLabels(groupCount), [groupCount])
  const groupMatches = useMemo(() => matches.filter((match) => match.phase === 'group'), [matches])
  const standings = useMemo<Record<string, Standing[]>>(() => Object.fromEntries(groupIds.map((groupId) => [groupId, calculateStandings(teams, groupMatches, groupId)])), [teams, groupMatches, groupIds])
  const normalizedOverallRanking = view === 'setup' ? teamNames.length % groupCount !== 0 : hasUnequalGroupSizes(standings, groupIds)
  const overallRankingCriteria = normalizedOverallRanking
    ? 'Aproveitamento de vitórias, saldo de sets por partida, saldo de pontos por partida, menos pontos sofridos por partida e mais pontos feitos por partida.'
    : 'Vitórias, saldo de sets, saldo de pontos, menos pontos sofridos e mais pontos feitos.'
  const overall = useMemo(() => rankOverall(groupIds.flatMap((group) => standings[group] ?? []), normalizedOverallRanking), [standings, groupIds, normalizedOverallRanking])
  const qualifiedTeamIds = useMemo(() => new Set(rankQualifiedTeams(standings, groupIds, qualificationMode, qualifiersPerGroup, qualifierCount).map((row) => row.team.id)), [standings, groupIds, qualificationMode, qualifiersPerGroup, qualifierCount])
  const completedGroupMatches = groupMatches.filter((match) => match.completed).length
  const groupsFinished = groupMatches.length > 0 && completedGroupMatches === groupMatches.length
  const quarterfinals = matches.filter((match) => match.phase === 'quarterfinal')
  const roundOf16 = matches.filter((match) => match.phase === 'roundOf16')
  const roundOf32 = matches.filter((match) => match.phase === 'roundOf32')
  const semifinals = matches.filter((match) => match.phase === 'semifinal')
  const thirdPlace = matches.filter((match) => match.phase === 'thirdPlace')
  const finals = matches.filter((match) => match.phase === 'final')
  const champion = teams.find((team) => team.id === finals[0]?.winnerId)
  const runnerUp = teams.find((team) => team.id === finals[0]?.loserId)
  const bronze = teams.find((team) => team.id === thirdPlace[0]?.winnerId)
  const editingMatch = matches.find((match) => match.id === editingMatchId)
  const knockoutOptions = [2, 4, 8, 16, 32].filter((value) => value <= teamNames.length)
  const crossedAvailable = (groupCount === 3 || groupCount === 4) && qualifiersPerGroup === 2 && qualifierCount === 8 && qualificationMode === 'top-two'
  const availableCrossPatterns: CrossPattern[] = groupCount === 3
    ? ['ABC_REVERSE', 'ABC_FORWARD']
    : ['AB_CD', 'AC_BD', 'AD_BC']
  const effectiveCrossPattern = availableCrossPatterns.includes(crossPattern) ? crossPattern : availableCrossPatterns[0]
  const knockoutStarted = matches.some((match) => match.phase !== 'group')

  const updateRule = (phase: Phase, rule: PhaseRule) => setRules((current) => ({ ...current, [phase]: rule }))
  const fillExamples = () => setTeamNames(SAMPLE_TEAMS)
  const addTeam = () => setTeamNames((current) => [...current, ''])
  const syncBracketMode = (nextGroups: number, nextPerGroup: number, nextTotal: number, nextQualification: QualificationMode) => {
    const canCross = (nextGroups === 3 || nextGroups === 4) && nextPerGroup === 2 && nextTotal === 8 && nextQualification === 'top-two'
    setBracketMode(canCross ? 'crossed' : 'ranking')
    if (canCross) setCrossPattern(nextGroups === 3 ? 'ABC_REVERSE' : 'AC_BD')
  }
  const removeTeam = (index: number) => {
    if (teamNames.length <= 2) return
    const nextLength = teamNames.length - 1
    setTeamNames((current) => current.filter((_, itemIndex) => itemIndex !== index))
    setGroupCount((current) => Math.min(current, nextLength))
    if (qualifierCount > nextLength) {
      const nextQualifierCount = [32, 16, 8, 4, 2].find((value) => value <= nextLength) ?? 2
      setQualifierCount(nextQualifierCount)
    }
  }

  const startTournament = () => {
    setSetupError('')
    const cleanNames = teamNames.map((team) => team.trim())
    if (!name.trim()) return setSetupError('Dê um nome ao torneio.')
    if (cleanNames.length < 2) return setSetupError('Adicione pelo menos 2 times.')
    if (cleanNames.some((team) => !team)) return setSetupError('Preencha o nome de todos os times antes de sortear as chaves.')
    if (new Set(cleanNames.map((team) => team.toLocaleLowerCase('pt-BR'))).size !== cleanNames.length) return setSetupError('Existem times com nomes repetidos.')
    if (groupCount < 1 || groupCount > cleanNames.length) return setSetupError('A quantidade de chaves deve ficar entre 1 e o total de times.')
    if (qualifierCount > cleanNames.length) return setSetupError('Existem mais vagas no mata-mata do que times no torneio.')
    if ((qualifierCount & (qualifierCount - 1)) !== 0) return setSetupError('O mata-mata precisa ter 2, 4, 8, 16 ou 32 classificados.')
    if (qualificationMode === 'top-two' && qualifiersPerGroup * groupCount > qualifierCount) return setSetupError('As vagas garantidas por chave ultrapassam o total de classificados.')
    if (qualificationMode === 'top-two' && Math.floor(cleanNames.length / groupCount) < qualifiersPerGroup) return setSetupError('Há chaves com menos times do que vagas garantidas.')
    const created = cleanNames.map<TournamentTeam>((teamName) => ({ id: makeId('dupla'), name: teamName }))
    const drawn = drawGroups(created, groupCount)
    if (!crossedAvailable) setBracketMode('ranking')
    else setCrossPattern(effectiveCrossPattern)
    setTeams(drawn); setMatches(createGroupMatches(drawn)); setView('active'); setActiveTab('groups')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const resetTournament = () => {
    if (!window.confirm('Criar um novo torneio? Os resultados atuais serão apagados.')) return
    localStorage.removeItem(STORAGE_KEY); setView('setup'); setActiveTab('groups'); setName('Open de Vôlei de Areia')
    setTeamNames(Array.from({ length: 8 }, () => '')); setGroupCount(2); setQualifiersPerGroup(2); setQualifierCount(4)
    setRules(clonePreset()); setQualificationMode('top-two'); setBracketMode('crossed'); setCrossPattern('AC_BD'); setTeams([]); setMatches([])
  }

  const openScore = (match: TournamentMatch) => {
    const rule = phaseRule(rules, match.phase)
    setDraftScores(Array.from({ length: rule.setsToWin * 2 - 1 }, (_, index) => ({ a: match.scores[index] ? String(match.scores[index].a) : '', b: match.scores[index] ? String(match.scores[index].b) : '' })))
    setScoreError(''); setEditingMatchId(match.id)
  }

  const isMatchLocked = (match: TournamentMatch) => {
    if (match.phase === 'group') return matches.some((item) => item.phase !== 'group')
    if (match.phase === 'roundOf32') return roundOf16.length > 0
    if (match.phase === 'roundOf16') return quarterfinals.length > 0
    if (match.phase === 'quarterfinal') return semifinals.length > 0
    if (match.phase === 'semifinal') return finals.length > 0
    return false
  }

  const saveScore = () => {
    if (!editingMatch) return
    if (draftScores.some((score) => (score.a === '') !== (score.b === ''))) return setScoreError('Preencha os dois lados de cada set utilizado.')
    const scores = draftScores.filter((score) => score.a !== '' && score.b !== '').map<SetScore>((score) => ({ a: Number(score.a), b: Number(score.b) }))
    const outcome = getMatchOutcome(scores, phaseRule(rules, editingMatch.phase))
    if (!outcome.valid || !outcome.winner) return setScoreError(outcome.error ?? 'Resultado inválido.')
    let next = matches.map((match) => match.id === editingMatch.id ? { ...match, scores, completed: true, winnerId: outcome.winner === 'a' ? match.teamAId : match.teamBId, loserId: outcome.winner === 'a' ? match.teamBId : match.teamAId } : match)
    const updatedPhase = next.filter((match) => match.phase === editingMatch.phase)
    const complete = updatedPhase.length > 0 && updatedPhase.every((match) => match.completed)
    if (editingMatch.phase === 'roundOf32' && complete && !next.some((match) => match.phase === 'roundOf16')) next = [...next, ...createNextRound(updatedPhase, 'roundOf16')]
    if (editingMatch.phase === 'roundOf16' && complete && !next.some((match) => match.phase === 'quarterfinal')) next = [...next, ...createNextRound(updatedPhase, 'quarterfinal')]
    if (editingMatch.phase === 'quarterfinal' && complete && !next.some((match) => match.phase === 'semifinal')) next = [...next, ...createNextRound(updatedPhase, 'semifinal')]
    if (editingMatch.phase === 'semifinal' && complete && !next.some((match) => match.phase === 'final')) {
      next = [...next, ...createNextRound(updatedPhase, 'final')]
      if (rules.hasThirdPlace) next = [...next, ...createNextRound(updatedPhase, 'thirdPlace')]
    }
    setMatches(next); setEditingMatchId(null); setScoreError('')
  }

  const generateBracket = () => setMatches((current) => [...current, ...createKnockout(standings, groupIds, qualificationMode, bracketMode, effectiveCrossPattern, qualifiersPerGroup, qualifierCount).matches])

  const shareGroups = async () => {
    if (!teams.length || shareGroupsStatus === 'preparing') return
    setShareGroupsStatus('preparing')
    try {
      const groupedTeams = groupIds.map((groupId) => ({
        id: groupId,
        teams: teams.filter((team) => team.groupId === groupId),
      }))
      const canvas = renderGroupsShareImage(name, groupedTeams)
      const encodedImage = canvas.toDataURL('image/png')
      const encodedBytes = encodedImage.slice(encodedImage.indexOf(',') + 1)
      const binaryImage = atob(encodedBytes)
      const imageBytes = new Uint8Array(binaryImage.length)
      for (let index = 0; index < binaryImage.length; index += 1) {
        imageBytes[index] = binaryImage.charCodeAt(index)
      }
      const blob = new Blob([imageBytes], { type: 'image/png' })

      const safeName = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      const file = new File([blob], `${safeName || 'torneio'}-chaves-${Date.now()}.png`, { type: 'image/png' })
      const shareText = `${name}\n\nChaves sorteadas:\n${groupedTeams
        .map((group) => `Chave ${group.id}: ${group.teams.map((team) => team.name).join(', ')}`)
        .join('\n')}`

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `${name} · Chaves`, text: shareText, files: [file] })
        setShareGroupsStatus('shared')
        return
      }

      const imageUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = imageUrl
      anchor.download = file.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000)
      setShareGroupsStatus('downloaded')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setShareGroupsStatus('idle')
        return
      }
      console.error('Falha ao compartilhar as chaves:', error)
      setShareGroupsStatus('error')
    }
  }

  const shareMatches = async () => {
    if (!groupMatches.length || shareMatchesStatus === 'preparing') return
    setShareMatchesStatus('preparing')
    try {
      const groupedMatches = groupIds.map((groupId) => ({
        id: groupId,
        matches: groupMatches.filter((match) => match.groupId === groupId),
      }))
      const canvas = renderMatchesShareImage(name, groupedMatches, teams)
      const encodedImage = canvas.toDataURL('image/png')
      const encodedBytes = encodedImage.slice(encodedImage.indexOf(',') + 1)
      const binaryImage = atob(encodedBytes)
      const imageBytes = new Uint8Array(binaryImage.length)
      for (let index = 0; index < binaryImage.length; index += 1) {
        imageBytes[index] = binaryImage.charCodeAt(index)
      }
      const blob = new Blob([imageBytes], { type: 'image/png' })

      const safeName = name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      const file = new File([blob], `${safeName || 'torneio'}-jogos-${Date.now()}.png`, { type: 'image/png' })
      const teamName = (teamId?: string) => teams.find((team) => team.id === teamId)?.name ?? 'A definir'
      const shareText = `${name}\n\nJogos da fase de chaves:\n\n${groupedMatches
        .map((group) => `Chave ${group.id}\n${group.matches
          .map((match, index) => `Jogo ${String(index + 1).padStart(2, '0')}: ${teamName(match.teamAId)} × ${teamName(match.teamBId)}${match.completed ? ` · ${scoreText(match)}` : ''}`)
          .join('\n')}`)
        .join('\n\n')}`

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: `${name} · Jogos`, text: shareText, files: [file] })
        setShareMatchesStatus('shared')
        return
      }

      const imageUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = imageUrl
      anchor.download = file.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000)
      setShareMatchesStatus('downloaded')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setShareMatchesStatus('idle')
        return
      }
      console.error('Falha ao compartilhar os jogos:', error)
      setShareMatchesStatus('error')
    }
  }

  const shareRegulation = async () => {
    const text = [`*${name.toUpperCase()}*`, '', '*REGULAMENTO*', `${teams.length || teamNames.length} times em ${groupCount} ${groupCount === 1 ? 'chave' : 'chaves'}`, `Chaves: ${ruleSummary(rules.group)}`, `Mata-mata: ${ruleSummary(rules.quarterfinal)}`, `Semifinais: ${ruleSummary(rules.semifinal)}`, rules.hasThirdPlace ? `3º lugar: ${ruleSummary(rules.thirdPlace)}` : '3º lugar: não haverá disputa', `Final: ${ruleSummary(rules.final)}`, '', qualificationMode === 'top-two' ? `Classificam: ${qualifiersPerGroup} por chave, completando ${qualifierCount} vagas pelo ranking` : `Classificam: ${qualifierCount} melhores no ranking geral`, bracketMode === 'crossed' && crossedAvailable ? `Cruzamento: ${CROSS_LABELS[effectiveCrossPattern]}` : 'Mata-mata definido pelo ranking geral', '', 'Dentro da chave: vitórias, saldo de sets, saldo de pontos, menos pontos sofridos, mais pontos feitos e confronto direto. Empate restante: ordem alfabética.', `Ranking entre chaves: ${overallRankingCriteria} Empate restante: ordem alfabética.`, normalizedOverallRanking ? 'Chaves de tamanhos diferentes: aproveitamento = vitórias / partidas; saldos e pontos são divididos pelas partidas disputadas. Times sem partidas ficam depois de quem já jogou.' : 'Chaves de mesmo tamanho: comparação pelos totais.'].join('\n')
    if (navigator.share) { try { await navigator.share({ title: name, text }); return } catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return } }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  if (!hydrated) return <main className="flex min-h-[100dvh] items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-emerald-400" /></main>

  if (view === 'setup') return (
    <main className="min-h-[100dvh] px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-6xl">
        <nav className="court-panel mb-6 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:px-4">
          <Link href="/" className="flex min-w-0 items-center gap-2.5"><span className="font-sport text-3xl font-black italic text-court-accent">//</span><span className="truncate font-display text-lg font-black sm:text-xl"><span className="text-white">Volley</span><span className="text-court-accent">Shuffle</span></span></Link>
          <div className="flex items-center gap-1 rounded-lg bg-black/25 p-1">
            <Link href="/" className="rounded-md px-3 py-2 text-xs font-bold text-gray-400 hover:bg-white/5 hover:text-white sm:px-4">Sorteios</Link>
            <span className="rounded-md bg-court-accent px-3 py-2 text-xs font-black text-[#101212] sm:px-4">Torneios</span>
          </div>
        </nav>

        <section className="court-panel court-edge relative mb-6 overflow-hidden rounded-2xl p-6 sm:p-9">
          <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-court-accent/[0.06] blur-3xl" />
          <div className="relative max-w-3xl">
            <span className="sport-kicker mb-4 inline-flex items-center gap-2 text-[11px]">Novo torneio</span>
            <h1 className="sport-title text-4xl leading-[0.95] text-white sm:text-6xl">Do sorteio das chaves<br /><span className="text-court-accent">até o lugar mais alto do pódio.</span></h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-gray-300 sm:text-base">Configure o regulamento antes do início, acompanhe cada placar e deixe o chaveamento avançar sozinho.</p>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.05fr_1.95fr]">
          <div className="space-y-6">
            <section className="glass-card-premium rounded-3xl p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-md bg-court-accent text-lg font-black text-[#101212]">01</span><div><p className="sport-kicker text-[10px]">Identidade</p><h2 className="font-sport text-2xl font-black uppercase italic">Seu campeonato</h2></div></div>
              <label><span className="mb-2 block text-xs font-medium text-gray-400">Nome do torneio</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-3.5 text-white outline-none focus:border-court-accent/50 focus:ring-4 focus:ring-court-accent/10" /></label>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/5 bg-black/15 p-3.5"><p className="text-[11px] text-gray-500">Quantidade de times</p><div className="mt-2 flex items-center justify-between"><button aria-label="Remover último time" onClick={() => removeTeam(teamNames.length - 1)} disabled={teamNames.length <= 2} className="h-8 w-8 rounded-lg bg-white/5 font-bold hover:bg-white/10 disabled:opacity-20">−</button><strong className="text-2xl">{teamNames.length}</strong><button aria-label="Adicionar time" onClick={addTeam} className="h-8 w-8 rounded-lg bg-white/5 font-bold hover:bg-white/10">+</button></div></div>
                <div className="rounded-2xl border border-white/5 bg-black/15 p-3.5"><p className="text-[11px] text-gray-500">Quantidade de chaves</p><div className="mt-2 flex items-center justify-between"><button aria-label="Diminuir chaves" onClick={() => { const next = Math.max(1, groupCount - 1); setGroupCount(next); syncBracketMode(next, qualifiersPerGroup, qualifierCount, qualificationMode) }} className="h-8 w-8 rounded-lg bg-white/5 font-bold hover:bg-white/10">−</button><strong className="text-2xl">{groupCount}</strong><button aria-label="Aumentar chaves" onClick={() => { const next = Math.min(teamNames.length, groupCount + 1); setGroupCount(next); syncBracketMode(next, qualifiersPerGroup, qualifierCount, qualificationMode) }} className="h-8 w-8 rounded-lg bg-white/5 font-bold hover:bg-white/10">+</button></div></div>
              </div>
            </section>

            <section className="glass-card-premium rounded-3xl p-5 sm:p-6">
              <div className="mb-4"><p className="sport-kicker text-[10px]">Classificação</p><h2 className="mt-1 font-sport text-2xl font-black uppercase italic">Quem avança?</h2></div>
              <div className="space-y-2">
                {([['top-two', 'Vagas por chave', 'Garante classificados de todas as chaves e completa as vagas pelo ranking'], ['overall-eight', 'Melhores no geral', 'Campanha pura, independente da chave']] as const).map(([value, label, helper]) => (
                  <button key={value} onClick={() => { setQualificationMode(value); syncBracketMode(groupCount, qualifiersPerGroup, qualifierCount, value) }} className={`w-full rounded-lg border p-4 text-left ${qualificationMode === value ? 'border-court-accent/35 bg-court-accent/[0.07]' : 'border-white/5 bg-white/[0.025]'}`}>
                    <span className="flex items-start gap-3"><span className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-4 ${qualificationMode === value ? 'border-court-accent bg-[#101212]' : 'border-gray-600'}`} /><span><strong className="block text-sm text-white">{label}</strong><small className="mt-1 block text-xs leading-relaxed text-gray-500">{helper}</small></span></span>
                  </button>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {qualificationMode === 'top-two' && <label><span className="mb-1.5 block text-[11px] text-gray-500">Garantidos por chave</span><input type="number" min={1} max={Math.max(1, Math.floor(teamNames.length / groupCount))} value={qualifiersPerGroup} onChange={(event) => { const next = Math.max(1, Number(event.target.value)); setQualifiersPerGroup(next); syncBracketMode(groupCount, next, qualifierCount, qualificationMode) }} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-center font-bold outline-none" /></label>}
                <label className={qualificationMode === 'top-two' ? '' : 'col-span-2'}><span className="mb-1.5 block text-[11px] text-gray-500">Total no mata-mata</span><select value={qualifierCount} onChange={(event) => { const next = Number(event.target.value); setQualifierCount(next); syncBracketMode(groupCount, qualifiersPerGroup, next, qualificationMode) }} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-center font-bold outline-none">{knockoutOptions.map((value) => <option key={value} value={value}>{value} times</option>)}</select></label>
              </div>
              {qualificationMode === 'top-two' && qualifiersPerGroup * groupCount < qualifierCount && <p className="mt-3 text-[11px] leading-relaxed text-court-accent/80">{groupCount === 3 && qualifiersPerGroup === 2 && qualifierCount === 8 ? 'Os dois melhores terceiros colocados completam as quartas de final.' : `As ${qualifierCount - qualifiersPerGroup * groupCount} vagas restantes serão preenchidas pelas melhores campanhas gerais.`}</p>}
              <div className="mt-4 rounded-xl border border-court-accent/15 bg-court-accent/[0.035] p-3.5"><p className="text-xs font-bold text-court-accent">{normalizedOverallRanking ? 'Chaves desiguais · comparação proporcional' : 'Ranking entre chaves'}</p><p className="mt-1.5 text-[11px] leading-relaxed text-gray-400">{overallRankingCriteria}</p>{normalizedOverallRanking && <p className="mt-2 text-[11px] leading-relaxed text-gray-400">3 vitórias em 3 jogos (100%) ficam acima de 3 em 4 (75%). A regra vale também para as vagas extras e a ordem do mata-mata. Dentro de cada chave, continuam valendo os totais.</p>}</div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="glass-card-premium rounded-3xl p-5 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="sport-kicker text-[10px]">Participantes</p><h2 className="mt-1 font-sport text-2xl font-black uppercase italic">Times do torneio</h2></div><div className="flex gap-2"><button onClick={fillExamples} className="rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-gray-300 hover:bg-white/10">Exemplo com 16</button><button onClick={addTeam} className="rounded-lg border border-court-accent/20 bg-court-accent/10 px-3.5 py-2 text-xs font-black text-court-accent hover:bg-court-accent/15">+ Time</button></div></div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {teamNames.map((team, index) => (
                  <label key={index} className="group flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.025] px-3 py-2.5 focus-within:border-court-accent/30 focus-within:bg-court-accent/[0.04]">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/5 text-[10px] font-bold text-gray-500 group-focus-within:bg-court-accent group-focus-within:text-[#101212]">{String(index + 1).padStart(2, '0')}</span>
                    <input value={team} onChange={(event) => setTeamNames((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder={`Nome do time ${index + 1}`} className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-gray-600" />
                    <button type="button" aria-label={`Remover time ${index + 1}`} onClick={() => removeTeam(index)} disabled={teamNames.length <= 2} className="rounded-md px-1.5 py-1 text-xs text-gray-600 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-20">✕</button>
                  </label>
                ))}
              </div>
              <button onClick={addTeam} className="mt-3 w-full rounded-lg border border-dashed border-court-accent/20 py-3 text-sm font-semibold text-court-accent hover:bg-court-accent/[0.04]">+ Adicionar outro time</button>
            </section>

            <section className="glass-card-premium rounded-3xl p-5 sm:p-6">
              <div className="mb-5"><p className="sport-kicker text-[10px]">Mata-mata</p><h2 className="mt-1 font-sport text-2xl font-black uppercase italic">Cruzamento definido no regulamento</h2></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <button disabled={!crossedAvailable} onClick={() => setBracketMode('crossed')} className={`rounded-lg border p-4 text-left disabled:cursor-not-allowed disabled:opacity-35 ${bracketMode === 'crossed' && crossedAvailable ? 'border-court-accent/35 bg-court-accent/[0.07]' : 'border-white/5 bg-white/[0.025]'}`}><strong className="text-sm">Cruzamento entre chaves</strong><p className="mt-1.5 text-xs text-gray-500">Com 3 chaves, entram os dois melhores terceiros. Com 4, passam dois por chave.</p></button>
                <button onClick={() => setBracketMode('ranking')} className={`rounded-lg border p-4 text-left ${bracketMode === 'ranking' ? 'border-court-accent/35 bg-court-accent/[0.07]' : 'border-white/5 bg-white/[0.025]'}`}><strong className="text-sm">Ranking geral</strong><p className="mt-1.5 text-xs text-gray-500">1×8, 2×7, 3×6 e 4×5.</p></button>
              </div>
              {bracketMode === 'crossed' && crossedAvailable && <div className={`mt-4 grid gap-2 ${groupCount === 3 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>{availableCrossPatterns.map((pattern) => <button key={pattern} onClick={() => setCrossPattern(pattern)} className={`rounded-lg border px-3 py-3 text-xs font-bold ${effectiveCrossPattern === pattern ? 'border-court-accent/40 bg-court-accent/10 text-court-accent' : 'border-white/5 bg-black/10 text-gray-500'}`}>{CROSS_LABELS[pattern]}</button>)}</div>}
            </section>
          </div>
        </div>

        <section className="mt-6 glass-card-premium rounded-3xl p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Regulamento</p><h2 className="mt-1 font-display text-2xl font-bold">Regras de cada fase</h2></div><span className="rounded-full bg-white/5 px-3 py-1.5 text-xs text-gray-400">Preset: Areia local</span></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <RuleCard title="Chaves" subtitle="Fase inicial" rule={rules.group} onChange={(rule) => updateRule('group', rule)} accent="emerald" />
            <RuleCard title="Quartas" subtitle="8 classificados" rule={rules.quarterfinal} onChange={(rule) => updateRule('quarterfinal', rule)} accent="blue" />
            <RuleCard title="Semifinais" subtitle="4 classificados" rule={rules.semifinal} onChange={(rule) => updateRule('semifinal', rule)} accent="violet" />
            <div><RuleCard title="3º lugar" subtitle="Disputa do bronze" rule={rules.thirdPlace} onChange={(rule) => updateRule('thirdPlace', rule)} accent="amber" disabled={!rules.hasThirdPlace} /><button onClick={() => setRules((current) => ({ ...current, hasThirdPlace: !current.hasThirdPlace }))} className={`mt-2 w-full rounded-xl border px-3 py-2 text-xs font-semibold ${rules.hasThirdPlace ? 'border-amber-400/25 bg-amber-400/10 text-amber-300' : 'border-white/5 bg-white/[0.025] text-gray-500'}`}>{rules.hasThirdPlace ? '✓ Haverá disputa' : 'Sem disputa de 3º'}</button></div>
            <RuleCard title="Final" subtitle="Decisão do título" rule={rules.final} onChange={(rule) => updateRule('final', rule)} accent="amber" />
          </div>
        </section>

        {setupError && <p className="mx-auto mt-5 max-w-2xl rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-center text-sm text-red-300">{setupError}</p>}
        <div className="mt-7 flex flex-col items-center"><button onClick={startTournament} className="lime-button group inline-flex w-full max-w-xl items-center justify-center gap-3 rounded-lg px-6 py-4 font-sport text-xl font-black uppercase italic">Sortear {groupCount} {groupCount === 1 ? 'chave' : 'chaves'} <span>→</span></button><p className="mt-3 text-center text-[11px] text-gray-600">Ao iniciar, o regulamento fica travado para garantir a imparcialidade.</p></div>
      </div>
    </main>
  )

  const tabs: Array<[ActiveTab, string, string]> = [
    ['groups', 'Chaves', '◫'], ['matches', 'Jogos', '◆'], ['standings', 'Classificação', '▥'],
    ['bracket', 'Mata-mata', '⌘'], ['rules', 'Regulamento', '◉'],
  ]
  const groupGridClass = groupIds.length === 1
    ? 'mx-auto max-w-3xl'
    : groupIds.length === 2
      ? 'lg:grid-cols-2'
      : groupIds.length === 3
        ? 'md:grid-cols-2 xl:grid-cols-3'
        : 'md:grid-cols-2 xl:grid-cols-4'

  return (
    <main className="min-h-[100dvh] px-3 pb-28 pt-4 sm:px-6 sm:pb-12 sm:pt-6">
      <div className="mx-auto max-w-7xl">
        <nav className="court-panel mb-5 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:px-4">
          <Link href="/" className="flex min-w-0 items-center gap-2.5"><span className="font-sport text-3xl font-black italic text-court-accent">//</span><span className="truncate font-display text-lg font-black sm:text-xl"><span className="text-white">Volley</span><span className="text-court-accent">Shuffle</span></span></Link>
          <div className="flex items-center gap-1 rounded-lg bg-black/25 p-1">
            <Link href="/" className="rounded-md px-3 py-2 text-xs font-bold text-gray-400 hover:bg-white/5 hover:text-white sm:px-4">Sorteios</Link>
            <span className="rounded-md bg-court-accent px-3 py-2 text-xs font-black text-[#101212] sm:px-4">Torneios</span>
          </div>
        </nav>
        <header className="court-panel court-edge mb-5 overflow-hidden rounded-2xl p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><div className="mb-2 flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-court-accent" /><span className="sport-kicker text-[10px]">Torneio em andamento</span></div><h1 className="sport-title truncate text-3xl sm:text-5xl">{name}</h1><p className="mt-2 text-sm text-gray-400">{teams.length} times · {groupIds.length} {groupIds.length === 1 ? 'chave' : 'chaves'} · {completedGroupMatches}/{groupMatches.length} jogos da fase inicial</p></div>
            <div className="flex flex-wrap gap-2 sm:justify-end"><button onClick={shareGroups} disabled={shareGroupsStatus === 'preparing'} className="lime-button rounded-lg px-4 py-2.5 text-xs font-black uppercase disabled:cursor-wait disabled:opacity-60">{shareGroupsStatus === 'preparing' ? 'Criando arte…' : shareGroupsStatus === 'shared' ? 'Chaves enviadas' : shareGroupsStatus === 'downloaded' ? 'Imagem baixada' : shareGroupsStatus === 'error' ? 'Tentar novamente' : 'Compartilhar chaves'}</button><button onClick={shareRegulation} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-gray-300 hover:bg-white/10">Regulamento</button><button onClick={resetTournament} className="rounded-lg border border-red-400/10 bg-red-400/5 px-4 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-400/10">Novo</button></div>
          </div>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-black/25"><div className="h-full rounded-full bg-court-accent transition-all duration-500" style={{ width: `${groupMatches.length ? (completedGroupMatches / groupMatches.length) * 100 : 0}%` }} /></div>
        </header>

        {champion && <section className="relative mb-5 overflow-hidden rounded-2xl border border-amber-300/25 bg-[#121514] shadow-[0_28px_80px_rgba(0,0,0,0.32)]">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_20%,rgba(250,204,21,0.18),transparent_34%),radial-gradient(circle_at_82%_100%,rgba(190,242,100,0.09),transparent_34%)]" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
          <div className="relative grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
            <div className="flex min-w-0 items-center gap-4 sm:gap-6">
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-300/20 to-orange-500/5 text-4xl shadow-[0_0_45px_rgba(250,204,21,0.13)] sm:h-24 sm:w-24 sm:text-5xl"><span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-amber-300 font-sport text-sm font-black text-amber-950">1</span>🏆</div>
              <div className="min-w-0"><div className="mb-2 flex items-center gap-2"><span className="h-px w-8 bg-amber-300" /><p className="text-[9px] font-black uppercase tracking-[0.28em] text-amber-300">Campeão do torneio</p></div><h2 className="truncate font-sport text-4xl font-black uppercase italic text-white sm:text-6xl">{champion.name}</h2><p className="mt-2 text-xs font-medium uppercase tracking-[0.14em] text-gray-500">Campanha concluída · título confirmado</p></div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3"><p className="mb-2 px-1 text-[9px] font-black uppercase tracking-[0.18em] text-gray-600">Pódio final</p><div className="space-y-2">
              <div className="flex items-center gap-3 rounded-lg border border-amber-300/15 bg-amber-300/[0.055] px-3 py-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-300 font-sport text-lg font-black text-amber-950">1</span><span className="min-w-0 flex-1 truncate text-sm font-bold text-amber-100">{champion.name}</span><span className="text-base">🏆</span></div>
              {runnerUp && <div className="flex items-center gap-3 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-300 font-sport text-lg font-black text-slate-800">2</span><span className="min-w-0 flex-1 truncate text-sm font-bold text-gray-200">{runnerUp.name}</span><span className="text-base">🥈</span></div>}
              {bronze && <div className="flex items-center gap-3 rounded-lg border border-orange-400/10 bg-orange-400/[0.035] px-3 py-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-md bg-orange-400 font-sport text-lg font-black text-orange-950">3</span><span className="min-w-0 flex-1 truncate text-sm font-bold text-orange-100">{bronze.name}</span><span className="text-base">🥉</span></div>}
            </div></div>
          </div>
        </section>}

        <nav className="mb-5 grid grid-cols-5 gap-1 rounded-xl border border-white/10 bg-black/25 p-1.5 sm:gap-2">
          {tabs.map(([tab, label, icon]) => <button key={tab} onClick={() => setActiveTab(tab)} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-2.5 text-[10px] font-bold sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${activeTab === tab ? 'bg-court-accent text-[#101212]' : 'text-gray-500 hover:bg-white/5 hover:text-gray-300'}`}><span>{icon}</span><span className="truncate">{label}</span></button>)}
        </nav>

        {activeTab === 'groups' && <section>
          <div className="mb-4 flex flex-col gap-3 rounded-xl border border-court-accent/20 bg-court-accent/[0.055] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="sport-kicker text-[10px]">Sorteio concluído</p><h2 className="mt-1 font-sport text-2xl font-black uppercase italic">Compartilhe as chaves com todos</h2><p className="mt-1 text-xs text-gray-400">A imagem leva o nome do torneio, as chaves e todos os times sorteados.</p></div>
            <button onClick={shareGroups} disabled={shareGroupsStatus === 'preparing'} className="lime-button shrink-0 rounded-lg px-5 py-3 text-xs font-black uppercase disabled:cursor-wait disabled:opacity-60">{shareGroupsStatus === 'preparing' ? 'Montando imagem…' : shareGroupsStatus === 'shared' ? 'Compartilhado' : shareGroupsStatus === 'downloaded' ? 'Imagem baixada' : shareGroupsStatus === 'error' ? 'Tentar novamente' : 'Compartilhar times'}</button>
          </div>
          <div className={`grid gap-4 ${groupGridClass}`}>
          {groupIds.map((groupId) => {
            const groupRows = standings[groupId] ?? []
            const matchesInGroup = groupMatches.filter((match) => match.groupId === groupId)
            const completedInGroup = matchesInGroup.filter((match) => match.completed).length
            const groupStarted = completedInGroup > 0
            const groupFinished = matchesInGroup.length > 0 && completedInGroup === matchesInGroup.length
            return <div key={groupId} className="court-panel court-edge overflow-hidden rounded-xl">
              <div className="flex items-center justify-between gap-4 border-b border-white/5 px-5 py-4 sm:px-6">
                <div><p className="sport-kicker text-[9px]">{groupFinished ? 'Fase concluída' : groupStarted ? 'Classificação ao vivo' : 'Times sorteados'}</p><h2 className="font-sport text-3xl font-black uppercase italic">Chave {groupId}</h2></div>
                <div className="flex items-center gap-2">
                  <div className="hidden text-right sm:block"><p className="text-xs font-bold text-gray-300">{groupRows.length} times</p><p className="mt-0.5 text-[10px] text-gray-600">{completedInGroup}/{matchesInGroup.length} jogos</p></div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-md bg-court-accent font-sport text-2xl font-black text-[#101212]">{groupId}</span>
                </div>
              </div>
              <div className="space-y-2 p-3 sm:p-4">{groupRows.map((row, index) => {
                const currentlyQualified = groupStarted && qualificationMode === 'top-two' && index < qualifiersPerGroup
                return <div key={row.team.id} className={`group flex items-center gap-3 rounded-lg border px-3 py-3.5 transition-colors sm:px-4 ${currentlyQualified ? 'border-court-accent/25 bg-court-accent/[0.065]' : 'border-white/[0.07] bg-white/[0.025] hover:border-white/15'}`}>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md font-sport text-lg font-black ${currentlyQualified ? 'bg-court-accent text-[#101212]' : 'bg-white/[0.06] text-gray-500'}`}>{index + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold sm:text-base">{row.team.name}</p><p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-gray-600">{row.played ? `${row.wins} ${row.wins === 1 ? 'vitória' : 'vitórias'} · sets ${row.setsFor}–${row.setsAgainst}` : 'Aguardando o primeiro jogo'}</p></div>
                  {row.played > 0 && <div className="shrink-0 text-right"><p className={`text-sm font-black ${row.pointDiff >= 0 ? 'text-court-accent' : 'text-red-300'}`}>{row.pointDiff > 0 ? '+' : ''}{row.pointDiff}</p><p className="text-[9px] uppercase tracking-wider text-gray-600">saldo</p></div>}
                </div>
              })}</div>
            </div>
          })}
          </div>
        </section>}

        {activeTab === 'matches' && <section>
          <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end"><div><p className="sport-kicker text-[10px]">Fase de chaves</p><h2 className="sport-title text-3xl">Central de jogos</h2></div><button onClick={shareMatches} disabled={shareMatchesStatus === 'preparing'} className="lime-button rounded-lg px-4 py-2.5 text-xs font-black uppercase disabled:cursor-wait disabled:opacity-60">{shareMatchesStatus === 'preparing' ? 'Montando prévia…' : shareMatchesStatus === 'shared' ? 'Jogos compartilhados' : shareMatchesStatus === 'downloaded' ? 'Imagem baixada' : shareMatchesStatus === 'error' ? 'Tentar novamente' : 'Compartilhar jogos'}</button></div>
          <div className={`grid gap-4 ${groupGridClass}`}>{groupIds.map((groupId) => {
            const matchesInGroup = groupMatches.filter((match) => match.groupId === groupId)
            const completedInGroup = matchesInGroup.filter((match) => match.completed).length
            return <div key={groupId} className="court-panel overflow-hidden rounded-xl">
              <div className="flex items-center justify-between border-b border-white/5 px-4 py-4 sm:px-5"><div><p className="sport-kicker text-[9px]">Agenda da chave</p><h3 className="font-sport text-2xl font-black uppercase italic">Chave {groupId}</h3></div><span className="rounded-md border border-white/10 bg-white/[0.035] px-3 py-1.5 text-[10px] font-bold text-gray-400">{completedInGroup}/{matchesInGroup.length} realizados</span></div>
              <div className={`grid gap-2 p-3 sm:p-4 ${groupIds.length <= 2 ? 'sm:grid-cols-2' : ''}`}>{matchesInGroup.map((match, matchIndex) => {
                const setsA = match.scores.filter((score) => score.a > score.b).length
                const setsB = match.scores.filter((score) => score.b > score.a).length
                return <button key={match.id} disabled={isMatchLocked(match)} onClick={() => openScore(match)} className={`group rounded-lg border p-3 text-left transition-all disabled:cursor-default ${match.completed ? 'border-court-accent/20 bg-court-accent/[0.05]' : 'border-white/[0.07] bg-white/[0.025] hover:-translate-y-0.5 hover:border-court-accent/25 hover:bg-court-accent/[0.035]'}`}>
                  <div className="mb-2.5 flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-[0.16em] text-gray-600">Jogo {String(matchIndex + 1).padStart(2, '0')}</span><span className={`text-[9px] font-bold uppercase tracking-wide ${match.completed ? 'text-court-accent' : 'text-gray-600'}`}>{match.completed ? 'Encerrado' : 'Pendente'}</span></div>
                  <div className={`flex items-center gap-3 rounded-md px-2.5 py-2 ${match.winnerId === match.teamAId ? 'bg-court-accent/10 text-court-accent' : 'bg-black/15'}`}><span className="min-w-0 flex-1 truncate text-xs font-bold sm:text-sm"><TeamName id={match.teamAId} teams={teams} /></span><strong className="font-sport text-lg">{match.completed ? setsA : '—'}</strong></div>
                  <div className="my-1 text-center text-[8px] font-black text-gray-700">VS</div>
                  <div className={`flex items-center gap-3 rounded-md px-2.5 py-2 ${match.winnerId === match.teamBId ? 'bg-court-accent/10 text-court-accent' : 'bg-black/15'}`}><span className="min-w-0 flex-1 truncate text-xs font-bold sm:text-sm"><TeamName id={match.teamBId} teams={teams} /></span><strong className="font-sport text-lg">{match.completed ? setsB : '—'}</strong></div>
                  <div className="mt-2.5 border-t border-white/5 pt-2 text-center text-[10px] font-bold uppercase tracking-wide text-gray-500 group-hover:text-court-accent">{match.completed ? scoreText(match) : 'Lançar resultado →'}</div>
                </button>
              })}</div>
            </div>
          })}</div>
        </section>}

        {activeTab === 'standings' && <section className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-2">{groupIds.map((groupId) => <div key={groupId} className="court-panel overflow-hidden rounded-xl"><div className="flex items-center justify-between border-b border-white/5 px-4 py-3"><h3 className="font-sport text-xl font-black uppercase italic">Classificação · Chave {groupId}</h3><span className="text-[10px] text-gray-500">V · SS · SP</span></div><div className="overflow-x-auto"><table className="w-full min-w-[430px] text-sm"><thead className="text-[9px] uppercase tracking-wider text-gray-600"><tr><th className="px-3 py-2 text-left">#</th><th className="px-2 py-2 text-left">Time</th><th>J</th><th>V</th><th>Sets</th><th>PF</th><th>PS</th><th className="pr-3">Saldo</th></tr></thead><tbody>{standings[groupId].map((row, index) => <tr key={row.team.id} className={qualificationMode === 'top-two' && index < qualifiersPerGroup ? 'bg-court-accent/[0.045]' : 'border-t border-white/[0.035]'}><td className="px-3 py-3"><span className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-black ${qualificationMode === 'top-two' && index < qualifiersPerGroup ? 'bg-court-accent text-[#101212]' : 'bg-white/5 text-gray-500'}`}>{index + 1}</span></td><td className="px-2 py-3 font-semibold">{row.team.name}</td><td className="text-center text-gray-400">{row.played}</td><td className="text-center font-bold text-court-accent">{row.wins}</td><td className="text-center text-gray-400">{row.setsFor}–{row.setsAgainst}</td><td className="text-center text-gray-400">{row.pointsFor}</td><td className="text-center text-gray-400">{row.pointsAgainst}</td><td className={`pr-3 text-center font-bold ${row.pointDiff >= 0 ? 'text-court-accent' : 'text-red-300'}`}>{row.pointDiff > 0 ? '+' : ''}{row.pointDiff}</td></tr>)}</tbody></table></div></div>)}</div>
          <div className="overflow-hidden rounded-3xl border border-amber-400/15 bg-gradient-to-br from-amber-400/[0.07] to-court-card/80">
            <div className="border-b border-white/5 p-5"><p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Todas as chaves</p><h2 className="mt-1 font-display text-xl font-black">Ranking geral{normalizedOverallRanking ? ' · aproveitamento' : ''}</h2><p className="mt-2 text-xs leading-relaxed text-gray-400">{overallRankingCriteria}{!groupsFinished ? ' Ranking provisório até concluir a fase de chaves.' : ''}</p></div>
            <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">{overall.map((row, index) => <div key={row.team.id} className={`flex items-center gap-3 rounded-xl border p-3 ${qualifiedTeamIds.has(row.team.id) ? 'border-amber-400/15 bg-amber-400/[0.05]' : 'border-white/5 bg-black/10'}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black ${qualifiedTeamIds.has(row.team.id) ? 'bg-amber-400 text-amber-950' : 'bg-white/5 text-gray-500'}`}>{index + 1}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{row.team.name}</p><p className="text-[10px] text-gray-400">Chave {row.groupId} · {row.wins}V / {row.played}J</p><p className="mt-1 text-[10px] text-amber-200/80">{normalizedOverallRanking ? row.played ? `${(row.wins / row.played * 100).toFixed(1)}% · SP/J ${(row.pointDiff / row.played).toFixed(1)}` : 'Sem partidas' : `Saldo de pontos: ${row.pointDiff > 0 ? '+' : ''}${row.pointDiff}`}</p></div>
            </div>)}</div>
          </div>
        </section>}

        {activeTab === 'bracket' && <section>
          {!groupsFinished ? (
            <div className="rounded-3xl border border-white/10 bg-court-card/70 px-6 py-14 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-lg border border-court-accent/15 bg-court-accent/[0.06] text-2xl text-court-accent">⌘</div>
              <h2 className="sport-title mt-5 text-3xl">O mata-mata ainda está fechado</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">Conclua os {groupMatches.length - completedGroupMatches} jogos restantes. Os classificados e cruzamentos serão calculados automaticamente.</p>
              <button onClick={() => setActiveTab('matches')} className="mt-6 rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold hover:bg-white/15">Ir para os jogos</button>
            </div>
          ) : !knockoutStarted ? (
            <div className="court-panel court-edge rounded-xl p-6 text-center sm:p-10">
              <div className="sport-kicker mt-2 text-[10px]">Fase concluída</div>
              <h2 className="sport-title mt-2 text-4xl">Os {qualifierCount} classificados estão definidos</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-gray-400">{bracketMode === 'crossed' && crossedAvailable ? `O regulamento aplicará o padrão ${CROSS_LABELS[effectiveCrossPattern]}${groupCount === 3 ? ' e os dois melhores terceiros completam as quartas.' : '.'}` : 'A campanha geral definirá os cabeças de chave e os confrontos do mata-mata.'}</p>
              <button onClick={generateBracket} className="lime-button mt-7 rounded-lg px-7 py-4 font-sport text-xl font-black uppercase italic">Gerar mata-mata</button>
            </div>
          ) : (
            <div className="space-y-4 sm:space-y-5">
              {(['roundOf32', 'roundOf16', 'quarterfinal', 'semifinal', 'thirdPlace', 'final'] as const).map((phase) => {
                const phaseMatches = matches.filter((match) => match.phase === phase)
                if (!phaseMatches.length) return null
                const meta = PHASE_META[phase]
                const rule = phaseRule(rules, phase)
                const isFinal = phase === 'final'
                const isThirdPlace = phase === 'thirdPlace'
                const phaseIcon = isFinal ? '🏆' : isThirdPlace ? '🥉' : phase === 'semifinal' ? '◆' : '⌘'
                const phaseStyle = isFinal
                  ? 'border-amber-300/25 bg-[radial-gradient(circle_at_50%_0%,rgba(250,204,21,0.08),transparent_42%),rgba(17,20,20,0.94)]'
                  : isThirdPlace
                    ? 'border-orange-400/20 bg-[radial-gradient(circle_at_50%_0%,rgba(251,146,60,0.07),transparent_42%),rgba(17,20,20,0.94)]'
                    : 'border-white/[0.09] bg-[#111414]/90'
                const accentStyle = isFinal ? 'text-amber-300' : isThirdPlace ? 'text-orange-300' : 'text-court-accent'
                return (
                  <div key={phase} className={`relative overflow-hidden rounded-2xl border ${phaseStyle}`}>
                    <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${isFinal ? 'via-amber-300' : isThirdPlace ? 'via-orange-400' : 'via-court-accent/70'} to-transparent`} />
                    <div className="flex flex-col gap-4 border-b border-white/[0.065] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                      <div className="flex items-center gap-3"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-current/15 bg-current/[0.055] text-xl ${accentStyle}`}>{phaseIcon}</span><div><p className={`text-[9px] font-black uppercase tracking-[0.18em] ${accentStyle}`}>{meta.eyebrow}</p><h2 className="mt-0.5 font-sport text-2xl font-black uppercase italic text-white">{meta.title}</h2></div></div>
                      <div className="flex flex-wrap gap-1.5"><span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9px] font-bold text-gray-400">Melhor de {rule.setsToWin * 2 - 1}</span><span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9px] font-bold text-gray-400">Sets de {rule.pointsToWin}</span>{rule.setsToWin > 1 && <span className={`rounded-md border px-2.5 py-1.5 text-[9px] font-black ${isFinal ? 'border-amber-300/15 bg-amber-300/[0.055] text-amber-300' : isThirdPlace ? 'border-orange-400/15 bg-orange-400/[0.055] text-orange-300' : 'border-court-accent/15 bg-court-accent/[0.055] text-court-accent'}`}>Tie-break {rule.tieBreakPoints}</span>}</div>
                    </div>
                    <div className={`grid gap-3 p-3 sm:p-4 ${phaseMatches.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : phaseMatches.length === 2 ? 'md:grid-cols-2' : 'mx-auto max-w-2xl'}`}>
                      {phaseMatches.map((match) => <KnockoutMatchCard key={match.id} match={match} teams={teams} locked={isMatchLocked(match)} onOpen={() => openScore(match)} featured={isFinal || isThirdPlace} />)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>}
        {activeTab === 'rules' && <section className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="glass-card-premium rounded-3xl p-5 sm:p-7">
            <p className="sport-kicker text-[10px]">Regulamento oficial</p><h2 className="sport-title mt-1 text-3xl">Regras travadas antes do primeiro saque</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">{(['group', 'quarterfinal', 'semifinal', 'thirdPlace', 'final'] as Phase[]).filter((phase) => phase !== 'thirdPlace' || rules.hasThirdPlace).map((phase) => <div key={phase} className="rounded-2xl border border-white/5 bg-white/[0.025] p-4"><p className="text-xs text-gray-500">{phaseTitle(phase)}</p><p className="mt-1 font-display text-lg font-bold">{ruleSummary(phaseRule(rules, phase))}</p><p className="mt-2 text-[11px] text-gray-500">{phaseRule(rules, phase).winByTwo ? 'Diferença de 2 pontos' : 'Diferença livre'}{phaseRule(rules, phase).pointCap ? ` · limite ${phaseRule(rules, phase).pointCap}` : ' · sem limite'}</p></div>)}</div>
          </div>
          <div className="space-y-5">
            <div className="glass-card-premium rounded-xl p-5 sm:p-6"><p className="sport-kicker text-[10px]">Classificação</p><h3 className="mt-1 font-display text-xl font-bold">{qualificationMode === 'top-two' ? `${qualifiersPerGroup} por chave · ${qualifierCount} no total` : `${qualifierCount} melhores no geral`}</h3><p className="mt-4 text-xs font-bold text-white">Dentro de cada chave</p><ol className="mt-2 space-y-2 text-sm text-gray-400"><li>1. Número de vitórias</li><li>2. Saldo de sets</li><li>3. Saldo de pontos</li><li>4. Menos pontos sofridos</li><li>5. Mais pontos feitos</li><li>6. Confronto direto</li></ol><div className="mt-4 rounded-xl border border-court-accent/15 bg-court-accent/[0.035] p-3.5"><p className="text-xs font-bold text-court-accent">{normalizedOverallRanking ? 'Entre chaves · por aproveitamento' : 'Entre chaves · totais'}</p><p className="mt-2 text-xs leading-relaxed text-gray-400">{overallRankingCriteria}</p>{normalizedOverallRanking && <p className="mt-2 text-xs leading-relaxed text-gray-400">Vitórias ÷ jogos; saldos e pontos também por partida. Times sem jogos ficam abaixo de quem já jogou.</p>}</div><p className="mt-3 text-[11px] text-gray-500">Persistindo o empate, ordem alfabética.</p></div>
            <div className="glass-card-premium rounded-xl p-5 sm:p-6"><p className="sport-kicker text-[10px]">Chaveamento</p><h3 className="mt-1 font-display text-xl font-bold">{bracketMode === 'crossed' && crossedAvailable ? CROSS_LABELS[effectiveCrossPattern] : `Ranking geral · ${qualifierCount} times`}</h3><p className="mt-3 text-sm leading-relaxed text-gray-500">{bracketMode === 'crossed' && crossedAvailable ? groupCount === 3 ? 'Os dois melhores terceiros completam as oito vagas; os demais confrontos seguem o cruzamento definido.' : 'Primeiros colocados enfrentam os segundos das chaves definidas antes do início.' : 'Os melhores classificados recebem os últimos colocados, mantendo as principais campanhas em lados opostos.'}</p><button onClick={shareRegulation} className="lime-button mt-5 w-full rounded-lg px-4 py-3 text-sm font-black uppercase">Compartilhar regulamento</button></div>
          </div>
        </section>}
      </div>
      {editingMatch && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-md sm:items-center sm:p-4" onMouseDown={(event) => { if (event.currentTarget === event.target) setEditingMatchId(null) }}>
        <div role="dialog" aria-modal="true" aria-labelledby="score-dialog-title" className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-court-card p-5 shadow-2xl sm:rounded-xl sm:p-6">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" />
          <div className="flex items-start justify-between gap-3"><div><p className="sport-kicker text-[10px]">{editingMatch.label}</p><h2 id="score-dialog-title" className="sport-title mt-1 text-3xl">Lançar resultado</h2><p className="mt-1 text-xs text-gray-500">{ruleSummary(phaseRule(rules, editingMatch.phase))}</p></div><button onClick={() => setEditingMatchId(null)} aria-label="Fechar placar" className="rounded-lg p-2 text-gray-500 hover:bg-white/5 hover:text-white">✕</button></div>
          <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center"><div className="min-w-0"><div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-400/10 text-xl">🏐</div><p className="truncate font-display font-bold"><TeamName id={editingMatch.teamAId} teams={teams} /></p></div><span className="text-xs font-black text-gray-600">VS</span><div className="min-w-0"><div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-400/10 text-xl">🏐</div><p className="truncate font-display font-bold"><TeamName id={editingMatch.teamBId} teams={teams} /></p></div></div>
          <div className="mt-6 space-y-3">{draftScores.map((score, index) => { const matchRule = phaseRule(rules, editingMatch.phase); const isTieBreak = matchRule.setsToWin > 1 && index === draftScores.length - 1; return <div key={index} className={`grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl ${isTieBreak ? 'bg-court-accent/[0.035] p-2' : ''}`}><input aria-label={`Pontos do primeiro time no ${isTieBreak ? 'tie-break' : `set ${index + 1}`}`} type="number" min={0} value={score.a} onChange={(event) => setDraftScores((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, a: event.target.value } : item))} className="min-w-0 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-center text-xl font-black outline-none focus:border-cyan-400/40" /><span className={`text-center text-[9px] font-bold uppercase ${isTieBreak ? 'text-court-accent' : 'text-gray-600'}`}>{isTieBreak ? <>Tie-break<br />até {matchRule.tieBreakPoints}</> : `Set ${index + 1}`}</span><input aria-label={`Pontos do segundo time no ${isTieBreak ? 'tie-break' : `set ${index + 1}`}`} type="number" min={0} value={score.b} onChange={(event) => setDraftScores((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, b: event.target.value } : item))} className="min-w-0 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-center text-xl font-black outline-none focus:border-orange-400/40" /></div> })}</div>
          {scoreError && <p className="mt-4 rounded-xl border border-red-400/15 bg-red-400/10 px-3 py-2.5 text-center text-xs text-red-300">{scoreError}</p>}
          <div className="mt-6 grid grid-cols-2 gap-3"><button onClick={() => setEditingMatchId(null)} className="rounded-lg border border-white/10 bg-white/5 px-4 py-3 font-semibold text-gray-300">Cancelar</button><button onClick={saveScore} className="lime-button rounded-lg px-4 py-3 font-black uppercase">Salvar resultado</button></div>
        </div>
      </div>}
    </main>
  )
}
