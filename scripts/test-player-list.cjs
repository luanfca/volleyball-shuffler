const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const Module = require('node:module')

const filename = path.resolve(__dirname, '../app/player-list.ts')
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText
const loaded = new Module(filename)
loaded.filename = filename
loaded.paths = Module._nodeModulePaths(path.dirname(filename))
loaded._compile(compiled, filename)
const { parsePlayerList, preparePlayerImport } = loaded.exports

const example = `*RACHA DE AREIA)
Local: FALCÃO
*Horário: 20 AS 22
Data: 02/10
MASCULINO

LEVANTADOR
01: Mikael
02: Levir
03: Iarley

LÍBERO/CENTRAL
04: Gean
05: Allison
06: vitin

ATACANTE
07: Ikaro
08: jhonathan
09: Chrystian
10: Levi
11: Luan lopes
12: Carlinhos

Suplente:
13: Reserva`

function counts(result) {
  return result.players.reduce((totals, player) => {
    totals[player.position] = (totals[player.position] ?? 0) + 1
    return totals
  }, {})
}

const result = parsePlayerList(example, 'quarteto')
assert.equal(result.players.length, 12)
assert.deepEqual(counts(result), { levantador: 3, libero: 3, atacante: 6 })
assert.equal(result.players[3].name, 'Gean')
assert.equal(result.players[10].name, 'Luan lopes')
assert.equal(result.ambiguousHeaders.length, 0)
assert.equal(new Set(result.players.map((player) => player.id)).size, 12)

for (const header of ['LIBEROS', 'LÍBEROS', '**Líberos:**', '🛡️ líberos / centrais:', 'LIBEROS E CENTRAIS', 'CENTRAL/LÍBERO']) {
  const plural = parsePlayerList(example.replace('LÍBERO/CENTRAL', header), 'quarteto')
  assert.deepEqual(counts(plural), { levantador: 3, libero: 3, atacante: 6 }, header)
}

for (const header of ['LÍBEROS (3)', '**LÍBEROS (3):**', 'Líberos [3]', 'LÍBEROS: 3', 'LÍBEROS - 3 jogadores', '🛡️ LÍBEROS/CENTRAIS (3 atletas)']) {
  assert.deepEqual(counts(parsePlayerList(example.replace('LÍBERO/CENTRAL', header), 'quarteto')), { levantador: 3, libero: 3, atacante: 6 }, header)
}
const countedCombined = parsePlayerList(example.replace('LÍBERO/CENTRAL', 'LÍBERO/CENTRAL (3)'), 'sexteiro')
assert.equal(countedCombined.ambiguousHeaders[0].key, 'LIBERO CENTRAL')
assert.deepEqual(counts(parsePlayerList(example.replace('LÍBERO/CENTRAL', 'LÍBERO/CENTRAL (3)'), 'sexteiro', { 'LIBERO CENTRAL': 'central' })), { levantador: 3, central: 3, atacante: 6 })
assert.deepEqual(parsePlayerList('LEVANTADORES (2)\n01: Líbero João\n02: Central (3)\nATACANTES A (1)\n03: Bia', 'quarteto').players.map((player) => [player.name, player.position]), [['Líbero João', 'levantador'], ['Central (3)', 'levantador'], ['Bia', 'atacante-a']])

const existing = [{ ...result.players[0], name: 'João Silva', blocks: true }]
const incoming = parsePlayerList('LEVANTADORES (4)\n01: JOAO  SILVA\n02: Ana\n03: ÁNA\n04: Bia', 'quarteto').players
const added = preparePlayerImport(existing, incoming, 'add')
assert.deepEqual(added.players.map((player) => player.name), ['João Silva', 'Ana', 'Bia'])
assert.equal(added.players[0], existing[0])
assert.equal(added.players[0].blocks, true)
assert.equal(added.imported.length, 2)
assert.equal(added.duplicateCount, 2)
assert.deepEqual(added.duplicateNames, ['JOAO  SILVA', 'ÁNA'])
const replaced = preparePlayerImport(existing, incoming, 'replace')
assert.deepEqual(replaced.players.map((player) => player.name), ['JOAO  SILVA', 'Ana', 'Bia'])
assert.equal(replaced.players[0].blocks, false)
assert.equal(replaced.duplicateCount, 1)
assert.equal(preparePlayerImport(added.players, incoming, 'add').imported.length, 0)
assert.deepEqual(preparePlayerImport(existing, [], 'add').players, existing)
assert.equal(existing.length, 1)
assert.equal(incoming.length, 4)
const acrossPositions = parsePlayerList('LEVANTADOR\n01: Ana\nLIBERO\n02: ANA', 'quarteto').players
assert.equal(preparePlayerImport([], acrossPositions, 'add').players[0].position, 'levantador')
assert.equal(preparePlayerImport([], acrossPositions, 'add').duplicateCount, 1)

const ambiguous = parsePlayerList(example, 'sexteiro')
assert.equal(ambiguous.ambiguousHeaders.length, 1)
assert.deepEqual(counts(ambiguous), { levantador: 3, atacante: 6 })
const key = ambiguous.ambiguousHeaders[0].key
assert.deepEqual(counts(parsePlayerList(example, 'sexteiro', { [key]: 'central' })), { levantador: 3, central: 3, atacante: 6 })
assert.deepEqual(counts(parsePlayerList(example, 'sexteiro', { [key]: 'libero' })), { levantador: 3, libero: 3, atacante: 6 })
assert.equal(parsePlayerList(example, 'sexteiro', { [key]: 'atacante' }).ambiguousHeaders.length, 1)

const formatted = parsePlayerList(`*LEVANTADORAS:*
01. Maria
02) Ana
_LÍBERAS_
03 - Bia
ATACANTES
• Carla
- Dani
*ATACANTES A:*
Eva
CENTRAIS:
07: Fernanda
OPOSTAS
08: Gabriela
RESERVAS
09: Helena`, 'sexteiro')
assert.deepEqual(counts(formatted), { levantador: 2, libero: 1, atacante: 2, 'atacante-a': 1, central: 1, oposto: 1 })
assert.equal(formatted.players.find((player) => player.name === 'Eva').isAtacanteA, true)

const incompatible = parsePlayerList('LEVANTADORES\n01: A\nCENTRAIS\n02: B\nATACANTES\n03: C', 'quarteto')
assert.deepEqual(incompatible.players.map((player) => player.name), ['A', 'C'])
assert.deepEqual(incompatible.skippedSections, ['CENTRAIS'])
const unknown = parsePlayerList('LEVANTADORES\n01: A\nOUTRA POSIÇÃO:\n02: B\nLÍBEROS\n03: C', 'quarteto')
assert.deepEqual(unknown.players.map((player) => player.name), ['A', 'C'])
assert.equal(parsePlayerList('LEVANTADOR\n01:\n02: ///\n03: Pessoa\n20:00\n02/10', 'quarteto').players.length, 1)
assert.equal(parsePlayerList('LOCAL: FALCÃO\nDATA: 02/10\n01: Sem posição', 'quarteto').players.length, 0)
assert.deepEqual(counts(parsePlayerList(example.replaceAll('\n', '\r\n'), 'quarteto')), counts(result))

console.log('Importação validada: lista real, títulos com contagem, plurais, acentos, títulos combinados, escolha de posição, duplicados, adicionar/substituir, reservas e seções incompatíveis.')
