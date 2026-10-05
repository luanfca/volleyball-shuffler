'use client'

import { useState, useCallback, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { parsePlayerList, preparePlayerImport, type ImportMode, type Player, type Position } from './player-list'

// Types
type GameMode = 'quarteto' | 'sexteiro'
type Step = 'mode' | 'teams' | 'players' | 'shuffle' | 'result'

interface TeamColor {
  bg: string
  border: string
  text: string
  solid: string
  soft: string
  headerFrom: string
  headerTo: string
}

interface Team {
  id: number
  name: string
  color: TeamColor
  players: Player[]
}

// Position configurations (shortCode = canvas/WhatsApp safe labels)
const POSITION_CONFIG: Record<
  Position,
  { label: string; emoji: string; color: string; short: string; badge: string }
> = {
  libero: { label: 'Líbero', emoji: '🛡️', color: 'badge-libero', short: 'LIB', badge: '#10B981' },
  atacante: { label: 'Atacante', emoji: '🏐', color: 'badge-atacante', short: 'ATA', badge: '#FF6B35' },
  'atacante-a': { label: 'Atacante A', emoji: '⭐', color: 'badge-atacante', short: 'AT A', badge: '#FF6B35' },
  levantador: { label: 'Levantador', emoji: '🎯', color: 'badge-levantador', short: 'LEV', badge: '#3B82F6' },
  central: { label: 'Central', emoji: '🏔️', color: 'badge-central', short: 'CEN', badge: '#8B5CF6' },
  oposto: { label: 'Oposto', emoji: '⚡', color: 'badge-oposto', short: 'OPO', badge: '#EC4899' },
}

const TEAM_COLORS: TeamColor[] = [
  { bg: 'from-blue-500 to-blue-700', border: 'border-blue-400', text: 'text-blue-300', solid: '#3B82F6', soft: 'rgba(59,130,246,0.15)', headerFrom: '#3B82F6', headerTo: '#1D4ED8' },
  { bg: 'from-orange-500 to-orange-700', border: 'border-orange-400', text: 'text-orange-300', solid: '#F97316', soft: 'rgba(249,115,22,0.15)', headerFrom: '#F97316', headerTo: '#C2410C' },
  { bg: 'from-emerald-500 to-emerald-700', border: 'border-emerald-400', text: 'text-emerald-300', solid: '#10B981', soft: 'rgba(16,185,129,0.15)', headerFrom: '#10B981', headerTo: '#047857' },
  { bg: 'from-purple-500 to-purple-700', border: 'border-purple-400', text: 'text-purple-300', solid: '#A855F7', soft: 'rgba(168,85,247,0.15)', headerFrom: '#A855F7', headerTo: '#7E22CE' },
  { bg: 'from-pink-500 to-pink-700', border: 'border-pink-400', text: 'text-pink-300', solid: '#EC4899', soft: 'rgba(236,72,153,0.15)', headerFrom: '#EC4899', headerTo: '#BE185D' },
  { bg: 'from-cyan-500 to-cyan-700', border: 'border-cyan-400', text: 'text-cyan-300', solid: '#06B6D4', soft: 'rgba(6,182,212,0.15)', headerFrom: '#06B6D4', headerTo: '#0E7490' },
]

function getPositionLabel(position: Position): string {
  return POSITION_CONFIG[position].label
}

/** Round-rect helper for Canvas 2D share image */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawVolleyballBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  grad.addColorStop(0, '#FBBF24')
  grad.addColorStop(0.5, '#F59E0B')
  grad.addColorStop(1, '#EA580C')
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = '#C2410C'
  ctx.lineWidth = Math.max(2, r * 0.08)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(194,65,12,0.85)'
  ctx.lineWidth = Math.max(1.5, r * 0.06)
  // Simple curve marks
  ctx.beginPath()
  ctx.moveTo(cx, cy - r * 0.85)
  ctx.quadraticCurveTo(cx - r * 0.55, cy, cx, cy + r * 0.85)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx, cy - r * 0.85)
  ctx.quadraticCurveTo(cx + r * 0.55, cy, cx, cy + r * 0.85)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.85, cy)
  ctx.quadraticCurveTo(cx, cy - r * 0.45, cx + r * 0.85, cy)
  ctx.stroke()
}

/**
 * Renders a crisp share image with Canvas 2D.
 * Avoids html2canvas bugs (gradient text, emoji, SVG).
 */
function renderShareImage(
  teams: Team[],
  gameMode: GameMode,
  totalPlayers: number
): HTMLCanvasElement {
  const cols = teams.length === 1 ? 1 : teams.length === 2 ? 2 : teams.length === 3 ? 3 : 2
  const cardW = 320
  const gap = 20
  const pad = 40
  const headerH = 72
  const playerRowH = 52
  const teamHeaderH = 70
  const teamPad = 14
  const footerH = 48
  const maxPlayers = Math.max(...teams.map((t) => t.players.length), 1)
  const teamBodyH = teamHeaderH + teamPad * 2 + maxPlayers * playerRowH + (maxPlayers - 1) * 8
  const rows = Math.ceil(teams.length / cols)
  const gridW = cols * cardW + (cols - 1) * gap
  const width = pad * 2 + gridW
  const height = pad + headerH + 28 + rows * teamBodyH + (rows - 1) * gap + footerH + pad

  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)

  // Background
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#0A1424')
  bg.addColorStop(0.5, '#0F1C30')
  bg.addColorStop(1, '#0A1424')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Soft accent glow
  const glow = ctx.createRadialGradient(width / 2, 0, 20, width / 2, 0, width * 0.55)
  glow.addColorStop(0, 'rgba(255,107,53,0.18)')
  glow.addColorStop(1, 'rgba(255,107,53,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height * 0.5)

  // Brand header
  const ballR = 18
  const title = 'VolleyShuffle'
  ctx.font = 'bold 34px Outfit, Inter, system-ui, sans-serif'
  const titleW = ctx.measureText(title).width
  const brandX = (width - (ballR * 2 + 12 + titleW)) / 2
  drawVolleyballBall(ctx, brandX + ballR, pad + 22, ballR)

  // "Volley" orange + "Shuffle" white (solid colors — no clip-path bugs)
  const volleyW = ctx.measureText('Volley').width
  ctx.fillStyle = '#FF6B35'
  ctx.textBaseline = 'middle'
  ctx.fillText('Volley', brandX + ballR * 2 + 12, pad + 22)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText('Shuffle', brandX + ballR * 2 + 12 + volleyW, pad + 22)

  // Subtitle
  const modeLabel = gameMode === 'quarteto' ? 'Quarteto de Areia' : 'Sexteto de Quadra'
  ctx.font = '500 15px Inter, system-ui, sans-serif'
  ctx.fillStyle = '#94A3B8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(`${modeLabel}  |  ${teams.length} times  |  ${totalPlayers} jogadores`, width / 2, pad + 48)

  // Accent line
  ctx.strokeStyle = 'rgba(255,107,53,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(width / 2 - 40, pad + headerH - 4)
  ctx.lineTo(width / 2 + 40, pad + headerH - 4)
  ctx.stroke()
  ctx.textAlign = 'left'

  // Team cards
  teams.forEach((team, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = pad + col * (cardW + gap)
    const y = pad + headerH + 28 + row * (teamBodyH + gap)
    const blockers = team.players.filter((p) => p.blocks).length
    const actualBodyH = teamHeaderH + teamPad * 2 + team.players.length * playerRowH + Math.max(0, team.players.length - 1) * 8

    // Card shell
    roundRect(ctx, x, y, cardW, actualBodyH, 18)
    ctx.fillStyle = '#152338'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Header gradient
    const hg = ctx.createLinearGradient(x, y, x + cardW, y)
    hg.addColorStop(0, team.color.headerFrom)
    hg.addColorStop(1, team.color.headerTo)
    ctx.save()
    roundRect(ctx, x, y, cardW, teamHeaderH, 18)
    ctx.clip()
    ctx.fillStyle = hg
    ctx.fillRect(x, y, cardW, teamHeaderH + 18)
    // square bottom of header
    ctx.fillRect(x, y + teamHeaderH - 18, cardW, 18)
    ctx.restore()

    ctx.fillStyle = '#FFFFFF'
    ctx.font = 'bold 20px Outfit, Inter, system-ui, sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(team.name, x + 16, y + 28)

    ctx.font = '500 12px Inter, system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillText(`${team.players.length} jogadores  ·  ${blockers} bloqueadores`, x + 16, y + 50)

    // Count pill
    ctx.beginPath()
    ctx.arc(x + cardW - 28, y + 28, 14, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 13px Inter, system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(String(team.players.length), x + cardW - 28, y + 28)
    ctx.textAlign = 'left'

    // Players
    team.players.forEach((player, pi) => {
      const py = y + teamHeaderH + teamPad + pi * (playerRowH + 8)
      const cfg = POSITION_CONFIG[player.position]

      roundRect(ctx, x + 12, py, cardW - 24, playerRowH, 12)
      ctx.fillStyle = 'rgba(255,255,255,0.05)'
      ctx.fill()

      // Position badge (text, never emoji)
      roundRect(ctx, x + 20, py + 10, 44, 32, 8)
      ctx.fillStyle = cfg.badge
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 11px Inter, system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(cfg.short, x + 42, py + 26)
      ctx.textAlign = 'left'

      // Name + position
      ctx.fillStyle = '#FFFFFF'
      ctx.font = '600 15px Inter, system-ui, sans-serif'
      ctx.fillText(player.name, x + 74, py + 20)
      ctx.fillStyle = '#94A3B8'
      ctx.font = '500 11px Inter, system-ui, sans-serif'
      ctx.fillText(cfg.label, x + 74, py + 36)

      // Tags A / B
      let tagX = x + cardW - 28
      if (player.blocks) {
        roundRect(ctx, tagX - 14, py + 14, 24, 24, 6)
        ctx.fillStyle = 'rgba(16,185,129,0.25)'
        ctx.fill()
        ctx.fillStyle = '#34D399'
        ctx.font = 'bold 11px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('B', tagX - 2, py + 26)
        ctx.textAlign = 'left'
        tagX -= 30
      }
      if (player.isAtacanteA) {
        roundRect(ctx, tagX - 14, py + 14, 24, 24, 6)
        ctx.fillStyle = '#FF6B35'
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.font = 'bold 11px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('A', tagX - 2, py + 26)
        ctx.textAlign = 'left'
      }
    })
  })

  // Footer
  ctx.textAlign = 'center'
  ctx.fillStyle = '#64748B'
  ctx.font = '500 12px Inter, system-ui, sans-serif'
  ctx.fillText('Equilibrio de posicoes e bloqueadores  |  volleyshuffle.vercel.app', width / 2, height - pad + 4)

  return canvas
}

function VolleyballIcon({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ballGrad" x1="20" y1="15" x2="85" y2="90" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FBBF24" />
          <stop offset="0.5" stopColor="#F59E0B" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="45" fill="url(#ballGrad)" stroke="#C2410C" strokeWidth="2.5" />
      <path d="M50 5 C30 25, 30 75, 50 95" stroke="#C2410C" strokeWidth="2" fill="none" opacity="0.85" />
      <path d="M50 5 C70 25, 70 75, 50 95" stroke="#C2410C" strokeWidth="2" fill="none" opacity="0.85" />
      <path d="M5 50 C25 30, 75 30, 95 50" stroke="#C2410C" strokeWidth="2" fill="none" opacity="0.85" />
      <path d="M5 50 C25 70, 75 70, 95 50" stroke="#C2410C" strokeWidth="2" fill="none" opacity="0.7" />
      <ellipse cx="38" cy="32" rx="12" ry="8" fill="white" opacity="0.25" transform="rotate(-25 38 32)" />
    </svg>
  )
}

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  )
}

function InstallIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4" />
    </svg>
  )
}

// Shuffling Algorithm
function shuffleTeamsWithBlockers(players: Player[], numTeams: number, mode: GameMode): Team[] {
  const teams: Team[] = []
  const teamNames = ['Time Alpha', 'Time Beta', 'Time Gamma', 'Time Delta', 'Time Epsilon', 'Time Zeta']

  for (let i = 0; i < numTeams; i++) {
    teams.push({
      id: i,
      name: teamNames[i] ?? `Time ${i + 1}`,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
      players: [],
    })
  }

  const countBlockers = (team: Team) => team.players.filter((p) => p.blocks).length

  const allLevantadores = [...players.filter((p) => p.position === 'levantador')].sort(() => Math.random() - 0.5)
  const allLiberos = [...players.filter((p) => p.position === 'libero')].sort(() => Math.random() - 0.5)
  const allAtacantes = [...players.filter((p) => p.position === 'atacante' || p.position === 'atacante-a')]
  const allCentrais = [...players.filter((p) => p.position === 'central')].sort(() => Math.random() - 0.5)
  const allOpostos = [...players.filter((p) => p.position === 'oposto')].sort(() => Math.random() - 0.5)

  let teamIndex = Math.floor(Math.random() * numTeams)
  allLevantadores.forEach((player) => {
    teams[teamIndex].players.push(player)
    teamIndex = (teamIndex + 1) % numTeams
  })

  teamIndex = Math.floor(Math.random() * numTeams)
  allLiberos.forEach((player) => {
    teams[teamIndex].players.push(player)
    teamIndex = (teamIndex + 1) % numTeams
  })

  const atacanteA = allAtacantes.filter((p) => p.isAtacanteA).sort(() => Math.random() - 0.5)
  const regularAtacantes = allAtacantes.filter((p) => !p.isAtacanteA).sort(() => Math.random() - 0.5)
  const allAtacantesSorted = [...atacanteA, ...regularAtacantes]
  const hasAtacanteA = new Array(numTeams).fill(false)

  allAtacantesSorted.forEach((player) => {
    let bestTeam = 0
    let bestScore = -Infinity

    for (let i = 0; i < numTeams; i++) {
      const atacCount = teams[i].players.filter((p) => p.position === 'atacante' || p.position === 'atacante-a').length
      const blockCount = countBlockers(teams[i])
      if (atacCount >= 2) continue
      if (player.isAtacanteA && hasAtacanteA[i]) continue

      let score = 0
      if (player.blocks) score = (3 - blockCount) * 20
      else score = blockCount * 10

      if (score > bestScore) {
        bestScore = score
        bestTeam = i
      }
    }

    teams[bestTeam].players.push(player)
    if (player.isAtacanteA) hasAtacanteA[bestTeam] = true
  })

  if (mode === 'sexteiro') {
    teamIndex = Math.floor(Math.random() * numTeams)
    allCentrais.forEach((player) => {
      teams[teamIndex].players.push(player)
      teamIndex = (teamIndex + 1) % numTeams
    })
    teamIndex = Math.floor(Math.random() * numTeams)
    allOpostos.forEach((player) => {
      teams[teamIndex].players.push(player)
      teamIndex = (teamIndex + 1) % numTeams
    })
  }

  const positionOrder: Position[] = ['levantador', 'central', 'oposto', 'atacante', 'atacante-a', 'libero']
  teams.forEach((team) => {
    team.players.sort((a, b) => positionOrder.indexOf(a.position) - positionOrder.indexOf(b.position))
  })

  return teams
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function Home() {
  const [step, setStep] = useState<Step>('mode')
  const [gameMode, setGameMode] = useState<GameMode | null>(null)
  const [numTeams, setNumTeams] = useState(3)
  const [teamCountInput, setTeamCountInput] = useState('3')
  const [players, setPlayers] = useState<Player[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [newPlayerName, setNewPlayerName] = useState('')
  const [newPlayerPosition, setNewPlayerPosition] = useState<Position>('atacante')
  const [isShuffling, setIsShuffling] = useState(false)
  const [animationPhase, setAnimationPhase] = useState(0)
  const [showPasteModal, setShowPasteModal] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [pasteHeaderChoices, setPasteHeaderChoices] = useState<Record<string, Position>>({})
  const [pasteImportMode, setPasteImportMode] = useState<ImportMode>('add')
  const [parseError, setParseError] = useState('')
  const pastePreview = useMemo(() => parsePlayerList(pasteText, gameMode ?? 'quarteto', pasteHeaderChoices), [pasteText, gameMode, pasteHeaderChoices])
  const importPreview = useMemo(() => preparePlayerImport(players, pastePreview.players, pasteImportMode), [players, pastePreview, pasteImportMode])
  const [shareStatus, setShareStatus] = useState<'idle' | 'capturing' | 'done' | 'error'>('idle')
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [showInstallHint, setShowInstallHint] = useState(false)
  const [installDismissed, setInstallDismissed] = useState(false)

  // PWA install + service worker
  useEffect(() => {
    if (typeof window === 'undefined') return

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    setIsInstalled(standalone)

    const dismissed = localStorage.getItem('vs-install-dismissed')
    if (dismissed) setInstallDismissed(true)

    const onBip = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', onBip)

    const onInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }
    window.addEventListener('appinstalled', onInstalled)

    if ('serviceWorker' in navigator) {
      if (process.env.NODE_ENV === 'development') {
        navigator.serviceWorker.getRegistrations().then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister()))
        ).catch(() => {})
        if ('caches' in window) {
          caches.keys().then((keys) =>
            Promise.all(keys.filter((key) => key.startsWith('volleyshuffle-')).map((key) => caches.delete(key)))
          ).catch(() => {})
        }
      } else {
        navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
          .then((registration) => registration.update())
          .catch(() => {})
      }
    }

    // iOS / unsupported browsers: show soft install tip after a delay
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
    if (!standalone && isIOS) {
      const t = setTimeout(() => setShowInstallHint(true), 2500)
      return () => {
        clearTimeout(t)
        window.removeEventListener('beforeinstallprompt', onBip)
        window.removeEventListener('appinstalled', onInstalled)
      }
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const handleInstall = async () => {
    if (!deferredPrompt) {
      setShowInstallHint(true)
      return
    }
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') setIsInstalled(true)
    setDeferredPrompt(null)
  }

  const dismissInstall = () => {
    setInstallDismissed(true)
    setShowInstallHint(false)
    localStorage.setItem('vs-install-dismissed', '1')
  }

  const downloadImage = (canvas: HTMLCanvasElement) => {
    const link = document.createElement('a')
    link.download = 'volleyshuffle-times.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  const shareAsImage = async () => {
    if (!gameMode || teams.length === 0) return
    setShareStatus('capturing')

    try {
      // Let UI paint "Gerando..." before heavy work
      await new Promise((r) => setTimeout(r, 50))
      const canvas = renderShareImage(teams, gameMode, players.length)

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) {
        setShareStatus('error')
        setTimeout(() => setShareStatus('idle'), 2500)
        return
      }

      const file = new File([blob], 'volleyshuffle-times.png', { type: 'image/png' })

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            title: 'Times VolleyShuffle',
            text: 'Times sorteados no VolleyShuffle',
            files: [file],
          })
          setShareStatus('done')
        } catch {
          // User cancelled share sheet — still offer download only if not abort
          downloadImage(canvas)
          setShareStatus('done')
        }
      } else {
        downloadImage(canvas)
        setShareStatus('done')
      }
      setTimeout(() => setShareStatus('idle'), 2500)
    } catch {
      setShareStatus('error')
      setTimeout(() => setShareStatus('idle'), 2500)
    }
  }

  /**
   * WhatsApp-safe text: no exotic emojis/unicode that become "?"
   * Uses *bold* and _italic_ (WhatsApp markup) + plain ASCII separators.
   */
  const generateWhatsAppText = () => {
    const modeLabel = gameMode === 'quarteto' ? 'Quarteto de Areia' : 'Sexteto de Quadra'
    const lines: string[] = []

    lines.push('*VOLLEYSHUFFLE*')
    lines.push('--------------------')
    lines.push(`${modeLabel} | ${numTeams} times`)
    lines.push('--------------------')
    lines.push('')

    teams.forEach((team, idx) => {
      const blockers = team.players.filter((p) => p.blocks).length
      lines.push(`*${team.name.toUpperCase()}*`)
      lines.push(`${team.players.length} jogadores | ${blockers} bloqueadores`)

      team.players.forEach((player) => {
        const pos = getPositionLabel(player.position)
        const tags: string[] = []
        if (player.isAtacanteA) tags.push('A')
        if (player.blocks) tags.push('Bloqueia')
        const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : ''
        lines.push(`- ${player.name} (${pos})${tagStr}`)
      })

      if (idx < teams.length - 1) lines.push('')
    })

    lines.push('')
    lines.push('--------------------')
    lines.push('Sorteado com equilibrio de posicoes/bloqueadores')
    lines.push('volleyshuffle.vercel.app')

    return lines.join('\n')
  }

  const shareWhatsAppText = () => {
    const text = encodeURIComponent(generateWhatsAppText())
    // api.whatsapp.com is more reliable across mobile/desktop than wa.me
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank', 'noopener,noreferrer')
  }

  const getRequiredPositions = useCallback((mode: GameMode): Position[] => {
    if (mode === 'quarteto') return ['libero', 'atacante', 'atacante', 'levantador']
    return ['libero', 'atacante', 'atacante', 'levantador', 'central', 'oposto']
  }, [])

  const addPlayer = useCallback(() => {
    if (!newPlayerName.trim()) return
    const isAtacanteA = newPlayerPosition === 'atacante-a'
    const position = isAtacanteA ? 'atacante-a' : newPlayerPosition
    const newPlayer: Player = {
      id: Date.now().toString(),
      name: newPlayerName.trim(),
      position,
      isAtacanteA,
      blocks: false,
    }
    setPlayers((prev) => [...prev, newPlayer])
    setNewPlayerName('')
    const required = getRequiredPositions(gameMode!)
    const currentCount = players.length + 1
    if (currentCount < required.length * numTeams) {
      setNewPlayerPosition(required[currentCount % required.length])
    }
  }, [newPlayerName, newPlayerPosition, players, gameMode, numTeams, getRequiredPositions])

  const removePlayer = useCallback((id: string) => {
    setPlayers((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const clearAllPlayers = useCallback(() => {
    setPlayers([])
  }, [])

  const handlePasteList = useCallback(() => {
    setParseError('')
    if (pastePreview.ambiguousHeaders.length) {
      setParseError('Escolha a posição das seções combinadas antes de importar.')
      return
    }
    const parsed = pastePreview.players
    if (parsed.length === 0) {
      setParseError('Não foi possível encontrar jogadores. Verifique o formato da lista.')
      return
    }
    if (!importPreview.imported.length) {
      setParseError('Todos os nomes desta lista já estão cadastrados. Nenhum jogador será adicionado.')
      return
    }
    setPlayers((prev) => preparePlayerImport(prev, parsed, pasteImportMode).players)
    setPasteText('')
    setPasteHeaderChoices({})
    setPasteImportMode('add')
    setShowPasteModal(false)
  }, [pastePreview, importPreview, pasteImportMode])

  const toggleAtacanteA = useCallback((id: string) => {
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, isAtacanteA: !p.isAtacanteA } : p)))
  }, [])

  const toggleBlocker = useCallback((id: string) => {
    setPlayers((prev) => prev.map((p) => (p.id === id ? { ...p, blocks: !p.blocks } : p)))
  }, [])

  const handleShuffle = useCallback(() => {
    setIsShuffling(true)
    setAnimationPhase(1)
    setTimeout(() => setAnimationPhase(2), 500)
    setTimeout(() => setAnimationPhase(3), 1000)
    setTimeout(() => {
      setTeams(shuffleTeamsWithBlockers(players, numTeams, gameMode!))
      setStep('result')
      setIsShuffling(false)
      setAnimationPhase(0)
    }, 1500)
  }, [players, numTeams, gameMode])

  const resetAll = useCallback(() => {
    setStep('mode')
    setGameMode(null)
    setNumTeams(3)
    setTeamCountInput('3')
    setPlayers([])
    setTeams([])
    setNewPlayerName('')
    setNewPlayerPosition('atacante')
    setIsShuffling(false)
    setAnimationPhase(0)
  }, [])

  const getMinPlayers = useCallback(() => {
    if (!gameMode) return 0
    return getRequiredPositions(gameMode).length * numTeams
  }, [gameMode, numTeams, getRequiredPositions])

  const showInstallBanner = !isInstalled && !installDismissed && (deferredPrompt || showInstallHint)

  const renderStepIndicator = () => {
    const steps: { key: Step; label: string }[] = [
      { key: 'mode', label: 'Modo' },
      { key: 'teams', label: 'Times' },
      { key: 'players', label: 'Jogadores' },
      { key: 'shuffle', label: 'Embaralhar' },
      { key: 'result', label: 'Resultado' },
    ]
    const currentStepIndex = steps.findIndex((x) => x.key === step)

    return (
      <div className="flex items-center justify-center gap-1.5 sm:gap-3 mb-8 sm:mb-10 px-1">
        {steps.map((s, i) => {
          const isActive = step === s.key
          const isCompleted = currentStepIndex > i
          return (
            <div key={s.key} className="flex items-center">
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`
                  w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs sm:text-sm font-semibold
                  transition-all duration-300 ${isActive ? 'step-active scale-110' : isCompleted ? 'step-completed' : 'step-pending'}
                `}
                >
                  {isCompleted ? '✓' : i + 1}
                </div>
                <span className={`text-[10px] sm:text-xs font-medium ${isActive ? 'text-white' : 'text-gray-500'}`}>
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`w-4 sm:w-10 h-0.5 mx-1 sm:mx-2 mb-4 sm:mb-5 rounded-full transition-colors ${
                    isCompleted ? 'bg-court-success' : 'bg-court-light/60'
                  }`}
                />
              )}
            </div>
          )
        })}
      </div>
    )
  }

  const renderModeSelection = () => (
    <div className="animate-fade-in">
      <div className="text-center mb-8 sm:mb-10">
        <p className="sport-kicker mb-2 text-[10px]">Passo 1 · Modalidade</p>
        <h2 className="sport-title text-3xl sm:text-4xl mb-2">Qual o modo de jogo?</h2>
        <p className="text-gray-400 text-sm sm:text-base px-2">Escolha entre quarteto de areia ou sexteto de quadra</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 max-w-2xl mx-auto">
        <button
          onClick={() => {
            setGameMode('quarteto')
            setStep('teams')
          }}
          className="glass-card-premium rounded-2xl p-5 sm:p-6 text-left hover:border-court-accent/30 transition-all duration-300 group touch-target"
        >
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-600/20 flex items-center justify-center text-2xl mb-4 border border-amber-500/20">
            🏖️
          </div>
          <h3 className="text-xl font-display font-bold mb-1.5 group-hover:text-court-accent transition-colors">Quarteto</h3>
          <p className="text-gray-400 text-sm mb-4 leading-relaxed">Vôlei de areia · 4 jogadores por time</p>
          <div className="flex flex-wrap gap-1.5">
            {['Líbero', 'Atacante', 'Levantador'].map((pos) => (
              <span key={pos} className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 text-gray-300 border border-white/5">
                {pos}
              </span>
            ))}
          </div>
        </button>

        <button
          onClick={() => {
            setGameMode('sexteiro')
            setStep('teams')
          }}
          className="glass-card-premium rounded-2xl p-5 sm:p-6 text-left hover:border-court-accent/30 transition-all duration-300 group touch-target"
        >
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-600/20 flex items-center justify-center text-2xl mb-4 border border-blue-500/20">
            🏐
          </div>
          <h3 className="text-xl font-display font-bold mb-1.5 group-hover:text-court-accent transition-colors">Sexteto</h3>
          <p className="text-gray-400 text-sm mb-4 leading-relaxed">Vôlei de quadra · 6 jogadores por time</p>
          <div className="flex flex-wrap gap-1.5">
            {['Líbero', 'Atacante', 'Levantador', 'Central', 'Oposto'].map((pos) => (
              <span key={pos} className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 text-gray-300 border border-white/5">
                {pos}
              </span>
            ))}
          </div>
        </button>
      </div>

      <Link
        href="/torneios"
        className="court-panel court-edge group relative mt-5 max-w-2xl mx-auto flex items-center gap-4 sm:gap-5 overflow-hidden rounded-xl p-5 sm:p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-court-accent/40"
      >
        <div className="absolute -right-12 -top-16 h-40 w-40 rounded-full bg-court-accent/[0.06] blur-3xl transition-transform duration-500 group-hover:scale-125" />
        <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-court-accent/20 bg-court-accent/10 text-3xl">
          🏆
        </div>
        <div className="relative flex-1 min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl font-bold text-white">Organizar torneio</h3>
            <span className="rounded-full bg-court-accent/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-court-accent">
              Novo
            </span>
          </div>
          <p className="text-sm leading-relaxed text-gray-400">
            Chaves, classificação, mata-mata, 3º lugar e final em um só lugar.
          </p>
        </div>
        <span className="relative text-2xl text-court-accent transition-transform duration-300 group-hover:translate-x-1">→</span>
      </Link>
    </div>
  )

  const selectTeamCount = (count: number) => {
    setNumTeams(count)
    setTeamCountInput(String(count))
  }
  const validTeamCount = Number.isSafeInteger(Number(teamCountInput)) && Number(teamCountInput) >= 2

  const renderTeamSelection = () => (
    <div className="animate-fade-in">
      <div className="text-center mb-8 sm:mb-10">
        <h2 className="sport-title text-3xl sm:text-4xl mb-2">Quantos times?</h2>
        <p className="text-gray-400 text-sm sm:text-base">
          {gameMode === 'quarteto' ? 'Cada time terá 4 jogadores' : 'Cada time terá 6 jogadores'}
        </p>
      </div>

      <div className="mx-auto mb-4 grid max-w-md grid-cols-2 gap-3 sm:gap-4">
        {[3, 4].map((num) => (
          <button
            key={num}
            type="button"
            aria-pressed={validTeamCount && numTeams === num}
            onClick={() => selectTeamCount(num)}
            className={`
              rounded-2xl flex flex-col items-center justify-center gap-1 border px-4 py-5 font-display font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-court-accent
              transition-all duration-300 ${
                validTeamCount && numTeams === num
                  ? 'border-court-accent bg-court-accent text-[#101212] shadow-lg shadow-court-accent/20'
                  : 'glass-card border-white/10 hover:border-court-accent/30'
              }
            `}
          >
            <span className="font-sport text-5xl font-black">{num}</span>
            <span className="text-xs font-black uppercase tracking-widest">times</span>
            <span className={`mt-2 text-[11px] font-medium ${validTeamCount && numTeams === num ? 'text-black/60' : 'text-gray-500'}`}>{num * (gameMode === 'quarteto' ? 4 : 6)} jogadores</span>
          </button>
        ))}
      </div>

      <div className="court-panel mx-auto mb-4 max-w-md rounded-2xl p-4 sm:p-5">
        <p className="mb-3 text-[10px] font-black uppercase tracking-[0.16em] text-gray-500">Outras quantidades</p>
        <div className="grid grid-cols-4 gap-2">
          {[2, 5, 6, 8].map((num) => <button key={num} type="button" aria-pressed={validTeamCount && numTeams === num} onClick={() => selectTeamCount(num)} className={`min-h-12 rounded-lg border px-2 py-3 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-court-accent ${validTeamCount && numTeams === num ? 'border-court-accent/40 bg-court-accent/10 text-court-accent' : 'border-white/[0.07] bg-white/[0.025] text-gray-400 hover:border-court-accent/25 hover:text-white'}`}>{num} times</button>)}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          <div><label htmlFor="custom-team-count" className="block text-sm font-bold text-gray-200">Quantidade personalizada</label><p id="team-count-hint" className="mt-1 text-[11px] text-gray-500">Escolha a partir de 2 times.</p></div>
          <div className="flex items-center rounded-lg border border-white/10 bg-black/20 p-1">
            <button type="button" aria-label="Diminuir quantidade de times" disabled={numTeams <= 2} onClick={() => selectTeamCount(Math.max(2, numTeams - 1))} className="h-10 w-10 rounded-md text-lg font-bold text-gray-400 hover:bg-white/5 hover:text-court-accent disabled:cursor-not-allowed disabled:opacity-30">−</button>
            <input id="custom-team-count" type="number" min={2} step={1} inputMode="numeric" value={teamCountInput} aria-invalid={!validTeamCount} aria-describedby="team-count-hint" onChange={(event) => { const value = event.target.value; setTeamCountInput(value); const count = Number(value); if (Number.isSafeInteger(count) && count >= 2) setNumTeams(count) }} className="h-10 w-16 min-w-0 rounded-md bg-transparent text-center font-sport text-2xl font-black text-white outline-none focus:bg-court-accent/5 focus:ring-1 focus:ring-court-accent/40" />
            <button type="button" aria-label="Aumentar quantidade de times" onClick={() => selectTeamCount(numTeams + 1)} className="h-10 w-10 rounded-md text-lg font-bold text-gray-400 hover:bg-white/5 hover:text-court-accent">+</button>
          </div>
        </div>
        {!validTeamCount && <p role="alert" className="mt-3 text-xs text-red-300">Informe um número inteiro de pelo menos 2 times.</p>}
      </div>

      <div className="glass-card rounded-2xl p-4 sm:p-5 max-w-md mx-auto mb-8">
        <div className="flex items-center justify-between text-sm gap-3">
          <span className="text-gray-400">Total de jogadores necessários</span>
          <span className="font-bold text-court-accent text-lg tabular-nums">
            {validTeamCount ? (gameMode === 'quarteto' ? numTeams * 4 : numTeams * 6) : '—'}
          </span>
        </div>
      </div>

      <div className="flex justify-center gap-3 sm:gap-4">
        <button onClick={() => setStep('mode')} className="px-5 sm:px-6 py-3 rounded-xl glass-card hover:bg-court-light/40 transition-all touch-target">
          Voltar
        </button>
        <button
          onClick={() => setStep('players')}
          disabled={!validTeamCount}
          className="lime-button px-7 sm:px-8 py-3 rounded-lg font-black uppercase touch-target disabled:cursor-not-allowed disabled:opacity-40"
        >
          Próximo
        </button>
      </div>
    </div>
  )

  const renderPlayerRegistration = () => {
    const minPlayers = getMinPlayers()

    return (
      <div className="animate-fade-in max-w-2xl mx-auto">
        <div className="text-center mb-6 sm:mb-8">
          <h2 className="sport-title text-3xl sm:text-4xl mb-2">Adicione os jogadores</h2>
          <p className="text-gray-400 text-sm sm:text-base">
            <span className="text-white font-semibold tabular-nums">{players.length}</span>
            <span className="mx-1">de</span>
            <span className="tabular-nums">{minPlayers}</span> jogadores adicionados
          </p>
        </div>

        <div className="w-full h-2 bg-court-light/50 rounded-full mb-6 sm:mb-8 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-court-accent via-amber-400 to-court-success transition-all duration-500 rounded-full"
            style={{ width: `${Math.min((players.length / minPlayers) * 100, 100)}%` }}
          />
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5 mb-4 sm:mb-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">Posições por time</h3>
          <div className="flex flex-wrap gap-2">
            {gameMode === 'quarteto' ? (
              <>
                <span className="badge-libero text-xs px-3 py-1.5 rounded-full font-medium">1 Líbero</span>
                <span className="badge-atacante text-xs px-3 py-1.5 rounded-full font-medium">2 Atacantes</span>
                <span className="badge-levantador text-xs px-3 py-1.5 rounded-full font-medium">1 Levantador</span>
              </>
            ) : (
              <>
                <span className="badge-libero text-xs px-3 py-1.5 rounded-full font-medium">1 Líbero</span>
                <span className="badge-atacante text-xs px-3 py-1.5 rounded-full font-medium">2 Atacantes</span>
                <span className="badge-levantador text-xs px-3 py-1.5 rounded-full font-medium">1 Levantador</span>
                <span className="badge-central text-xs px-3 py-1.5 rounded-full font-medium">1 Central</span>
                <span className="badge-oposto text-xs px-3 py-1.5 rounded-full font-medium">1 Oposto</span>
              </>
            )}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5 mb-4 sm:mb-5">
          <div className="flex flex-col gap-3">
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
              placeholder="Nome do jogador"
              className="w-full bg-court-light/40 border border-white/5 rounded-xl px-4 py-3.5 text-white placeholder-gray-500 input-glow outline-none text-base"
            />
            <div className="flex gap-2 sm:gap-3">
              <select
                value={newPlayerPosition}
                onChange={(e) => setNewPlayerPosition(e.target.value as Position)}
                className="flex-1 bg-court-light/40 border border-white/5 rounded-xl px-3 sm:px-4 py-3.5 text-white outline-none cursor-pointer text-sm sm:text-base"
              >
                <option value="libero">🛡️ Líbero</option>
                <option value="atacante">🏐 Atacante</option>
                <option value="atacante-a">⭐ Atacante A</option>
                <option value="levantador">🎯 Levantador</option>
                {gameMode === 'sexteiro' && (
                  <>
                    <option value="central">🏔️ Central</option>
                    <option value="oposto">⚡ Oposto</option>
                  </>
                )}
              </select>
              <button
                onClick={addPlayer}
                disabled={!newPlayerName.trim()}
                className="lime-button px-5 sm:px-6 py-3.5 rounded-lg font-black text-lg disabled:opacity-40 disabled:cursor-not-allowed touch-target"
              >
                +
              </button>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-3 leading-relaxed">
            💡 Marque Atacante A para o destaque que não pode cair no mesmo time
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-2">
          <button
            onClick={() => setShowPasteModal(true)}
            className="w-full glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-center gap-3 hover:bg-court-light/30 transition-all border border-dashed border-court-accent/25 hover:border-court-accent/50 touch-target"
          >
            <span className="text-xl">📋</span>
            <span className="font-semibold text-court-accent text-sm sm:text-base">Colar lista</span>
          </button>
          <button
            onClick={clearAllPlayers}
            disabled={players.length === 0}
            className="w-full glass-card rounded-2xl p-4 sm:p-5 flex items-center justify-center gap-3 hover:bg-red-500/10 transition-all border border-dashed border-red-400/25 hover:border-red-400/50 touch-target disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <span className="text-xl">🗑️</span>
            <span className="font-semibold text-red-400 text-sm sm:text-base">Limpar lista</span>
          </button>
        </div>
        <p className="text-xs text-gray-500 mb-5 sm:mb-6 text-center px-2">
          Cole a lista completa e o app identifica as posições automaticamente
        </p>

        <div className="space-y-2.5 mb-6 sm:mb-8 max-h-[min(18rem,40vh)] overflow-y-auto pr-1">
          {players.length === 0 ? (
            <div className="text-center py-10 sm:py-12 text-gray-500 glass-card rounded-2xl">
              <div className="text-4xl mb-3 opacity-80">🏐</div>
              <p className="text-sm">Nenhum jogador adicionado ainda</p>
            </div>
          ) : (
            players.map((player, index) => (
              <div
                key={player.id}
                className="glass-card rounded-xl p-3 sm:p-3.5 animate-slide-up player-row"
                style={{ animationDelay: `${Math.min(index * 0.03, 0.3)}s` }}
              >
                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                  <span
                    className={`shrink-0 w-8 h-8 flex items-center justify-center text-sm rounded-lg ${POSITION_CONFIG[player.position].color}`}
                  >
                    {POSITION_CONFIG[player.position].emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium truncate">{player.name}</span>
                      <span className="text-xs text-gray-500 shrink-0">{POSITION_CONFIG[player.position].label}</span>
                    </div>
                    <div className="player-actions mt-2 sm:mt-1.5 flex flex-wrap gap-1.5">
                      {player.position === 'atacante' && (
                        <button
                          onClick={() => toggleAtacanteA(player.id)}
                          className={`text-[11px] px-2.5 py-1 rounded-full transition-all font-medium ${
                            player.isAtacanteA
                              ? 'bg-court-accent text-white'
                              : 'bg-white/5 text-gray-400 hover:text-court-accent border border-white/5'
                          }`}
                        >
                          {player.isAtacanteA ? '⭐ Atacante A' : 'Marcar A'}
                        </button>
                      )}
                      {player.position !== 'libero' && (
                        <button
                          onClick={() => toggleBlocker(player.id)}
                          className={`text-[11px] px-2.5 py-1 rounded-full transition-all font-medium ${
                            player.blocks
                              ? 'bg-court-success text-white'
                              : 'bg-white/5 text-gray-400 hover:text-court-success border border-white/5'
                          }`}
                        >
                          {player.blocks ? '🧱 Bloqueia' : 'Sem bloqueio'}
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => removePlayer(player.id)}
                    className="shrink-0 text-gray-500 hover:text-red-400 transition-colors p-2 -mr-1 rounded-lg hover:bg-white/5"
                    aria-label="Remover"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-center gap-3 sm:gap-4">
          <button onClick={() => setStep('teams')} className="px-6 py-3.5 rounded-xl glass-card hover:bg-court-light/40 transition-all touch-target">
            Voltar
          </button>
          <button
            onClick={() => setStep('shuffle')}
            disabled={players.length < minPlayers}
            className="lime-button px-6 sm:px-8 py-3.5 rounded-lg font-black uppercase disabled:opacity-40 disabled:cursor-not-allowed touch-target"
          >
            Embaralhar ({players.length}/{minPlayers})
          </button>
        </div>
      </div>
    )
  }

  const renderShuffleAnimation = () => (
    <div className="animate-fade-in text-center py-14 sm:py-16">
      <div className={`transition-all duration-500 ${animationPhase >= 1 ? 'scale-110' : ''}`}>
        <VolleyballIcon className={`w-28 h-28 sm:w-32 sm:h-32 mx-auto drop-shadow-2xl ${animationPhase >= 2 ? 'volleyball-spin' : ''}`} />
      </div>
      <h2 className="text-2xl sm:text-3xl font-display font-bold mt-8 mb-3">
        {animationPhase === 1 && 'Embaralhando times...'}
        {animationPhase === 2 && 'Distribuindo posições...'}
        {animationPhase === 3 && 'Quase lá!'}
      </h2>
      <p className="text-gray-400 text-sm sm:text-base">
        {animationPhase <= 1 && 'Separando os jogadores...'}
        {animationPhase === 2 && 'Garantindo equilíbrio...'}
        {animationPhase === 3 && 'Preparando o resultado!'}
      </p>
      <div className="flex justify-center gap-2.5 mt-8">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${
              animationPhase > i ? 'bg-court-accent scale-125 shadow-md shadow-court-accent/50' : 'bg-court-light'
            }`}
          />
        ))}
      </div>
    </div>
  )

  const renderShufflePreview = () => (
    <div className="animate-fade-in text-center">
      <h2 className="text-2xl sm:text-3xl font-display font-bold mb-2 tracking-tight">Tudo pronto!</h2>
      <p className="text-gray-400 mb-8 text-sm sm:text-base px-2">
        {players.length} jogadores serão distribuídos em {numTeams} times
      </p>

      <div className="glass-card-premium rounded-2xl p-5 sm:p-6 max-w-md mx-auto mb-8 text-left">
        <div className="space-y-3.5">
          {players.filter((p) => p.isAtacanteA).length > 0 && (
            <div className="flex items-center justify-between text-sm gap-3">
              <span className="text-court-accent">⭐ Atacantes A especiais</span>
              <span className="font-bold tabular-nums">{players.filter((p) => p.isAtacanteA).length}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm gap-3">
            <span className="text-gray-400">Times</span>
            <span className="font-bold tabular-nums">{numTeams}</span>
          </div>
          <div className="flex items-center justify-between text-sm gap-3">
            <span className="text-gray-400">Modo</span>
            <span className="font-bold capitalize">{gameMode}</span>
          </div>
          <div className="flex items-center justify-between text-sm gap-3">
            <span className="text-gray-400">Bloqueadores</span>
            <span className="font-bold tabular-nums">{players.filter((p) => p.blocks).length}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-center gap-3 sm:gap-4">
        <button onClick={() => setStep('players')} className="px-6 py-3.5 rounded-xl glass-card hover:bg-court-light/40 transition-all touch-target">
          Voltar
        </button>
        <button
          onClick={handleShuffle}
          disabled={isShuffling}
          className="px-8 sm:px-10 py-4 rounded-xl bg-gradient-to-r from-court-accent to-amber-500 font-bold text-base sm:text-lg hover:shadow-xl hover:shadow-court-accent/30 transition-all btn-premium animate-glow touch-target"
        >
          🏐 Embaralhar!
        </button>
      </div>
    </div>
  )

  const renderResult = () => (
    <div className="animate-fade-in">
      <div className="text-center mb-6 sm:mb-8">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-court-success/15 text-court-success text-xs font-semibold mb-3 border border-court-success/20">
          <span className="w-1.5 h-1.5 rounded-full bg-court-success animate-pulse" />
          Sorteio concluído
        </div>
        <h2 className="text-2xl sm:text-3xl font-display font-bold mb-2 tracking-tight">Times Formados! 🎉</h2>
        <p className="text-gray-400 text-sm sm:text-base">Boa sorte a todos os times</p>
      </div>

      <div className="glass-card rounded-2xl px-4 py-3.5 mb-5 sm:mb-6 max-w-lg mx-auto">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
          <span className="text-gray-500 text-xs uppercase tracking-wide">Bloqueadores</span>
          {teams.map((team, i) => {
            const count = team.players.filter((p) => p.blocks).length
            return (
              <span key={team.id} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-gray-600 mx-0.5">·</span>}
                <span className={`font-bold tabular-nums ${count >= 2 ? 'text-court-success' : 'text-court-warning'}`}>
                  {count} 🧱
                </span>
              </span>
            )
          })}
        </div>
      </div>

      {/* Teams grid (on-screen UI — image share is drawn via Canvas, not screenshot) */}
      <div className="mb-6 sm:mb-8">
        <div className="text-center mb-5 sm:mb-6">
          <div className="flex items-center justify-center gap-2.5 mb-1.5">
            <VolleyballIcon className="w-7 h-7 sm:w-8 sm:h-8" />
            <h2 className="text-xl sm:text-2xl font-display font-bold">
              <span className="text-court-accent">Volley</span>
              <span className="text-white">Shuffle</span>
            </h2>
          </div>
          <p className="text-sm text-gray-400">
            {gameMode === 'quarteto' ? 'Quarteto de Areia' : 'Sexteto de Quadra'}
            <span className="mx-2 text-gray-600">|</span>
            {numTeams} times
            <span className="mx-2 text-gray-600">|</span>
            {players.length} jogadores
          </p>
        </div>

        <div
          className={`grid gap-3 sm:gap-4 ${
            numTeams === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {teams.map((team) => (
            <div key={team.id} className="glass-card-premium rounded-2xl overflow-hidden team-card">
              <div className={`bg-gradient-to-r ${team.color.bg} px-4 py-3.5`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg sm:text-xl font-display font-bold tracking-tight">{team.name}</h3>
                  <span className="w-7 h-7 flex items-center justify-center rounded-full bg-black/20 text-xs font-bold">
                    {team.players.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-white/85 mt-0.5">
                  {team.players.filter((p) => p.blocks).length} bloqueadores
                </p>
              </div>

              <div className="p-3 sm:p-3.5 space-y-1.5 sm:space-y-2">
                {team.players.map((player) => {
                  const cfg = POSITION_CONFIG[player.position]
                  return (
                    <div
                      key={player.id}
                      className="flex items-center gap-2.5 p-2 sm:p-2.5 rounded-xl bg-white/[0.04]"
                    >
                      <span
                        className="w-10 h-8 shrink-0 flex items-center justify-center rounded-lg text-[10px] font-bold text-white tracking-wide"
                        style={{ backgroundColor: cfg.badge }}
                      >
                        {cfg.short}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm sm:text-base truncate">{player.name}</div>
                        <div className="text-[11px] text-gray-400">{cfg.label}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {player.isAtacanteA && (
                          <span className="w-6 h-6 flex items-center justify-center text-[10px] font-bold rounded-md bg-court-accent text-white">
                            A
                          </span>
                        )}
                        {player.blocks && (
                          <span className="w-6 h-6 flex items-center justify-center rounded-md bg-court-success/25 text-court-success text-[10px] font-bold">
                            B
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 max-w-lg mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={shareWhatsAppText}
            className="py-3.5 px-4 rounded-2xl font-semibold transition-all flex items-center justify-center gap-2.5 touch-target shadow-lg shadow-green-900/20"
            style={{ background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)', color: 'white' }}
          >
            <WhatsAppIcon className="w-5 h-5" />
            Enviar no WhatsApp
          </button>
          <button
            onClick={shareAsImage}
            disabled={shareStatus === 'capturing'}
            className="py-3.5 px-4 rounded-2xl font-semibold transition-all flex items-center justify-center gap-2.5 glass-card-premium hover:bg-court-light/40 touch-target border border-green-500/20"
          >
            {shareStatus === 'capturing' ? (
              <>Gerando imagem...</>
            ) : shareStatus === 'done' ? (
              <>Pronto!</>
            ) : shareStatus === 'error' ? (
              <>Erro ao gerar</>
            ) : (
              <>Compartilhar imagem</>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handleShuffle}
            className="lime-button py-3.5 px-3 rounded-lg font-black uppercase touch-target text-sm sm:text-base"
          >
            Reembaralhar
          </button>
          <button
            onClick={resetAll}
            className="py-3.5 px-3 rounded-2xl glass-card hover:bg-court-light/40 transition-all font-medium touch-target text-sm sm:text-base"
          >
            Recomeçar
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <main className="min-h-screen min-h-[100dvh] page-shell pb-28 sm:pb-12">
      {/* Header */}
      <header className="mb-7 sm:mb-9">
        <nav className="court-panel mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <VolleyballIcon className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
            <span className="truncate font-display text-lg font-black sm:text-xl"><span className="text-white">Volley</span><span className="text-court-accent">Shuffle</span></span>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-black/25 p-1">
            <span className="rounded-md bg-court-accent px-3 py-2 text-xs font-black text-[#101212] sm:px-4">Sorteios</span>
            <Link href="/torneios" className="rounded-md px-3 py-2 text-xs font-bold text-gray-400 hover:bg-white/5 hover:text-white sm:px-4">Torneios</Link>
          </div>
        </nav>
        <div className="mt-8 text-center">
          <p className="sport-kicker mb-2 text-[10px]">Sorteio de times</p>
          <h1 className="sport-title text-4xl leading-none text-white sm:text-6xl">Monte seus times</h1>
          <p className="mt-3 px-4 text-sm text-gray-400 sm:text-base">Embaralhe os jogadores de forma justa e automática</p>
        </div>

        {/* Compact install chip (desktop / when prompt available) */}
        {!isInstalled && deferredPrompt && (
          <button
            onClick={handleInstall}
            className="mx-auto mt-4 flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-full bg-white/5 border border-white/10 hover:border-court-accent/40 hover:bg-court-accent/10 transition-all text-gray-300"
          >
            <InstallIcon className="w-3.5 h-3.5 text-court-accent" />
            Instalar app
          </button>
        )}
      </header>

      {renderStepIndicator()}

      <div className="max-w-4xl mx-auto">
        {step === 'mode' && renderModeSelection()}
        {step === 'teams' && renderTeamSelection()}
        {step === 'players' && renderPlayerRegistration()}
        {step === 'shuffle' && !isShuffling && renderShufflePreview()}
        {step === 'shuffle' && isShuffling && renderShuffleAnimation()}
        {step === 'result' && renderResult()}
      </div>

      <footer className="text-center mt-12 sm:mt-16 pb-4 text-gray-600 text-xs sm:text-sm">
        <p>Feito com 🏐 para quem ama vôlei</p>
      </footer>

      {/* Install banner — mobile / PC PWA */}
      {showInstallBanner && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-3 sm:p-4 pointer-events-none" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="pointer-events-auto max-w-lg mx-auto install-banner rounded-2xl p-4 sm:p-5 flex items-center gap-3 sm:gap-4 animate-slide-up">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white/20 flex items-center justify-center shrink-0 backdrop-blur-sm border border-white/20">
              <VolleyballIcon className="w-8 h-8 sm:w-9 sm:h-9" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-[#101212] text-sm sm:text-base leading-tight">Instalar VolleyShuffle</p>
              <p className="text-black/70 text-xs sm:text-sm mt-0.5 leading-snug">
                {deferredPrompt
                  ? 'Use como app no celular ou PC — offline e tela cheia'
                  : 'No iPhone: Compartilhar → Adicionar à Tela de Início'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              {deferredPrompt && (
                <button
                  onClick={handleInstall}
                  className="px-3.5 py-2 rounded-lg bg-[#101212] text-court-accent font-bold text-xs sm:text-sm hover:bg-black transition-all shadow-md"
                >
                  Instalar
                </button>
              )}
              <button
                onClick={dismissInstall}
                className="px-3 py-2 rounded-lg text-black/65 hover:text-black text-xs font-medium hover:bg-black/5 transition-all"
                aria-label="Fechar"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paste modal */}
      {showPasteModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 z-50 animate-fade-in">
          <div className="glass-card-premium rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-w-lg w-full max-h-[92dvh] overflow-y-auto border-t border-white/10">
            <div className="w-10 h-1 rounded-full bg-white/15 mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-4 gap-3">
              <h3 className="text-lg sm:text-xl font-display font-bold">Colar Lista</h3>
              <button
                onClick={() => {
                  setShowPasteModal(false)
                  setParseError('')
                }}
                className="text-gray-400 hover:text-white transition-colors p-2 rounded-lg hover:bg-white/5"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-gray-400 mb-4 leading-relaxed">
              Cole sua lista do WhatsApp
              {gameMode === 'quarteto' ? ' (quarteto)' : gameMode === 'sexteiro' ? ' (sexteto)' : ''}
              . O app reconhece plurais, acentos e títulos como LÍBEROS (3) ou LÍBERO/CENTRAL. Local, horário e suplentes ficam fora do sorteio:
            </p>

            <div className="bg-black/30 rounded-xl p-3.5 mb-4 text-xs font-mono text-gray-300 border border-white/5">
              {gameMode === 'sexteiro' ? (
                <>
                  <p className="mb-1 text-court-accent font-semibold">LEVANTADOR</p>
                  <p>01: Levantador 1</p>
                  <p>02: Levantador 2</p>
                  <p className="mt-2 text-court-accent font-semibold">LÍBERO</p>
                  <p>03: Libero 1</p>
                  <p className="mt-2 text-court-accent font-semibold">ATACANTE</p>
                  <p>04: Atacante 1</p>
                  <p>05: Atacante 2</p>
                  <p className="mt-2 text-court-accent font-semibold">CENTRAL</p>
                  <p>06: Central 1</p>
                  <p className="mt-2 text-court-accent font-semibold">OPOSTO</p>
                  <p>07: Oposto 1</p>
                </>
              ) : (
                <>
                  <p className="mb-1 text-court-accent font-semibold">LEVANTADOR</p>
                  <p>01: Levantador 1</p>
                  <p>02: Levantador 2</p>
                  <p className="mt-2 text-court-accent font-semibold">LÍBERO</p>
                  <p>03: Libero 1</p>
                  <p>04: Libero 2</p>
                  <p className="mt-2 text-court-accent font-semibold">ATACANTE</p>
                  <p>05: Atacante 1</p>
                  <p>06: Atacante 2</p>
                  <p>07: Atacante 3</p>
                  <p>08: Atacante 4</p>
                </>
              )}
            </div>

            <textarea
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value)
                setPasteHeaderChoices({})
                setParseError('')
              }}
              placeholder="Cole sua lista aqui..."
              className="w-full h-44 sm:h-48 bg-court-light/40 border border-white/5 rounded-xl px-4 py-3 text-white placeholder-gray-500 input-glow outline-none resize-none text-sm"
            />

            {players.length > 0 && <fieldset className="mt-3">
              <legend className="mb-2 text-xs font-semibold text-gray-300">Como importar a lista?</legend>
              <div className="grid grid-cols-2 gap-2">
                {([['add', 'Adicionar', 'Mantém os cadastrados.'], ['replace', 'Substituir lista', 'Troca todos pela nova lista.']] as const).map(([value, label, description]) => <label key={value} className={`cursor-pointer rounded-xl border p-3 ${pasteImportMode === value ? 'border-court-accent/35 bg-court-accent/[0.07]' : 'border-white/10 bg-white/[0.025]'}`}>
                  <span className="flex items-center gap-2"><input type="radio" name="player-import-mode" value={value} checked={pasteImportMode === value} onChange={() => { setPasteImportMode(value); setParseError('') }} className="accent-court-accent" /><strong className="text-xs">{label}</strong></span>
                  <span className="mt-1.5 block text-[11px] text-gray-400">{description}</span>
                </label>)}
              </div>
              {pasteImportMode === 'replace' && <p className="mt-2 text-[11px] text-amber-200">Os {players.length} jogadores atuais e suas marcações serão substituídos ao confirmar.</p>}
            </fieldset>}

            {pasteText.trim() && <div className="mt-3 space-y-3 rounded-xl border border-court-accent/15 bg-court-accent/[0.035] p-3.5" aria-live="polite">
              <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold text-gray-200">Prévia da importação</p><span className="text-xs font-black text-court-accent">{importPreview.imported.length} {pasteImportMode === 'add' ? 'novos' : 'jogadores'}</span></div>
              <p className="text-[11px] text-gray-400">{pastePreview.players.length} nomes encontrados · {importPreview.players.length} jogadores na lista após confirmar.</p>
              <div className="flex flex-wrap gap-1.5">{(['levantador', 'libero', 'atacante', 'atacante-a', 'central', 'oposto'] as Position[]).map((position) => { const count = importPreview.imported.filter((player) => player.position === position).length; return count > 0 ? <span key={position} className="rounded-md bg-white/5 px-2 py-1 text-[10px] font-bold text-gray-400">{count} · {POSITION_CONFIG[position].label}</span> : null })}</div>
              {importPreview.duplicateCount > 0 && <div className="rounded-lg border border-amber-300/15 bg-amber-300/5 p-3 text-[11px] leading-relaxed text-amber-200">
                <p className="font-bold">{importPreview.duplicateCount} ocorrência(s) repetida(s) não serão importadas.</p>
                <p className="mt-1 break-words">{importPreview.duplicateNames.join(', ')}</p>
                <p className="mt-1 text-gray-400">Maiúsculas, acentos e espaços extras não diferenciam nomes. Se forem pessoas diferentes, inclua o sobrenome ou um apelido. A primeira ocorrência é mantida.</p>
              </div>}
              {pastePreview.notes.map((note) => <p key={note} className="text-[11px] leading-relaxed text-gray-400">{note}</p>)}
              {pastePreview.combinedHeaders.map((header) => <label key={header.key} className="block"><span className="mb-1.5 block text-xs font-bold text-amber-200">Qual posição usar em “{header.label}”?</span><select value={pasteHeaderChoices[header.key] ?? ''} onChange={(event) => { setPasteHeaderChoices((current) => ({ ...current, [header.key]: event.target.value as Position })); setParseError('') }} className="w-full rounded-lg border border-amber-300/20 bg-court-card px-3 py-2 text-sm text-white"><option value="" disabled>Selecione a posição desta seção</option>{header.positions.map((position) => <option key={position} value={position}>{POSITION_CONFIG[position].label}</option>)}</select></label>)}
              {pastePreview.skippedSections.length > 0 && <p className="text-[11px] leading-relaxed text-amber-200">Seções não importadas: {pastePreview.skippedSections.join(', ')}. Confira os títulos e as posições do modo escolhido.</p>}
            </div>}

            {parseError && <p className="text-red-400 text-sm mt-2">{parseError}</p>}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 mt-4">
              <button
                onClick={() => {
                  setShowPasteModal(false)
                  setParseError('')
                }}
                className="flex-1 px-4 py-3.5 rounded-xl glass-card hover:bg-court-light/40 transition-all touch-target"
              >
                Cancelar
              </button>
              <button
                onClick={handlePasteList}
                disabled={!importPreview.imported.length || pastePreview.ambiguousHeaders.length > 0}
                className="lime-button flex-1 px-4 py-3.5 rounded-lg font-black uppercase disabled:opacity-40 disabled:cursor-not-allowed touch-target"
              >
                {pasteImportMode === 'replace' ? 'Substituir lista' : 'Adicionar jogadores'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
