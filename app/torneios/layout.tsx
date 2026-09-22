import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Organizar Torneio | VolleyShuffle',
  description: 'Sorteie chaves, acompanhe a classificação e gerencie todo o mata-mata do seu torneio de vôlei de areia.',
}

export default function TournamentLayout({ children }: { children: React.ReactNode }) {
  return children
}
