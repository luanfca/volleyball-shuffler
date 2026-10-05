const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const Module = require('node:module')

const filename = path.resolve(__dirname, '../app/torneios/tournament-engine.ts')
const loaded = new Module(filename)
loaded.filename = filename
loaded.paths = Module._nodeModulePaths(path.dirname(filename))
loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, filename)
const { rankOverall, hasUnequalGroupSizes, createKnockout, calculateStandings } = loaded.exports

function row(group, number, wins, played, overrides = {}) {
  return {
    team: { id: `${group}${number}`, name: `${group}${number}`, groupId: group }, groupId: group,
    played, wins, losses: played - wins, setsFor: wins, setsAgainst: played - wins,
    pointsFor: played * 21, pointsAgainst: played * 10, setDiff: wins * 2 - played, pointDiff: played * 11,
    ...overrides,
  }
}
const ids = (rows) => rows.map((item) => item.team.id)
assert.deepEqual(ids(rankOverall([row('A', 1, 3, 4), row('B', 1, 3, 3)], true)), ['B1', 'A1'])
assert.deepEqual(ids(rankOverall([row('A', 1, 2, 3), row('B', 1, 3, 4)], true)), ['B1', 'A1'])
assert.deepEqual(ids(rankOverall([row('A', 1, 2, 4), row('B', 1, 1, 2)], true)), ['A1', 'B1'])
assert.deepEqual(ids(rankOverall([row('A', 1, 3, 4, { setDiff: 0 }), row('B', 1, 3, 3, { setDiff: 0 })])), ['A1', 'B1'])
assert.deepEqual(ids(rankOverall([row('A', 1, 0, 0), row('B', 1, 0, 3, { pointDiff: -40 })], true)), ['B1', 'A1'])

// Equal win rates: each subsequent criterion is also normalized, including negative balances.
for (const [field, first, second] of [['setDiff', 1, 4], ['pointDiff', 3, 10], ['pointDiff', -3, -4], ['pointsAgainst', 30, 40], ['pointsFor', 30, 80]]) {
  const base = { setDiff: 0, pointDiff: 0, pointsAgainst: 0, pointsFor: 0 }
  assert.deepEqual(ids(rankOverall([row('A', 1, 1, 2, { ...base, [field]: first }), row('B', 1, 2, 4, { ...base, [field]: second })], true)), ['B1', 'A1'], field)
}
assert.deepEqual(ids(rankOverall([row('A', 1, 667, 1000), row('B', 1, 2, 3)], true)), ['A1', 'B1'])
const original = [row('B', 1, 0, 0), row('A', 1, 0, 0)]
rankOverall(original, true)
assert.deepEqual(ids(original), ['B1', 'A1'])

const standings = {
  A: [row('A', 1, 4, 4), row('A', 2, 3, 4), row('A', 3, 2, 4), row('A', 4, 1, 4), row('A', 5, 0, 4)],
  B: [row('B', 1, 3, 3), row('B', 2, 2, 3), row('B', 3, 1, 3), row('B', 4, 0, 3)],
  C: [row('C', 1, 3, 3), row('C', 2, 2, 3), row('C', 3, 1, 3), row('C', 4, 0, 3)],
}
assert.equal(hasUnequalGroupSizes(standings, ['A', 'B', 'C']), true)
assert.equal(hasUnequalGroupSizes(standings, ['B', 'C']), false)
assert.equal(hasUnequalGroupSizes(standings, ['A']), false)
const general = createKnockout(standings, ['A', 'B', 'C'], 'overall-eight', 'ranking', 'ABC_FORWARD', 2, 8)
const expected = rankOverall(Object.values(standings).flat(), true).slice(0, 8)
assert.deepEqual(ids(general.seeded), ids(expected))
assert.equal(general.matches[0].teamAId, expected[0].team.id)
assert.equal(general.matches[0].teamBId, expected[7].team.id)
assert.equal(new Set(general.matches.flatMap((match) => [match.teamAId, match.teamBId])).size, 8)
const crossed = createKnockout(standings, ['A', 'B', 'C'], 'top-two', 'crossed', 'ABC_REVERSE', 2, 8)
assert.equal(crossed.matches[0].teamAId, 'A1')
assert.equal(crossed.matches[0].teamBId, 'C2')
assert.equal(crossed.matches[3].teamAId, 'A2')
assert.equal(crossed.matches[3].teamBId, 'B2')
assert.equal(crossed.seeded.some((item) => item.team.id === 'A3'), true)
assert.equal(new Set(crossed.matches.flatMap((match) => [match.teamAId, match.teamBId])).size, 8)
for (const match of crossed.matches.slice(1, 3)) assert.notEqual(match.teamAId[0], match.teamBId[0])
assert.deepEqual(new Set(crossed.matches.flatMap((match) => [match.teamAId, match.teamBId])), new Set(ids(crossed.seeded)))
const trickyThirds = {
  A: [row('A', 1, 4, 4), row('A', 2, 3, 4), row('A', 3, 2, 4), row('A', 4, 2, 4), row('A', 5, 0, 4)],
  B: [row('B', 1, 3, 3), row('B', 2, 2, 3), row('B', 3, 1, 3), row('B', 4, 0, 3)],
  C: [row('C', 1, 3, 3), row('C', 2, 2, 3), row('C', 3, 1, 3), row('C', 4, 0, 3)],
}
for (const bracketMode of ['crossed', 'ranking']) {
  const knockout = createKnockout(trickyThirds, ['A', 'B', 'C'], 'top-two', bracketMode, 'ABC_FORWARD', 2, 8)
  assert.equal(knockout.seeded.some((item) => item.team.id === 'A4'), false)
  assert.equal(knockout.seeded.some((item) => item.team.id === 'B3'), true)
  assert.deepEqual(new Set(knockout.matches.flatMap((match) => [match.teamAId, match.teamBId])), new Set(ids(knockout.seeded)))
}

// Extra places must use the same proportional rule, not raw victory totals.
const extra = {
  A: [row('A', 1, 4, 4), row('A', 2, 2, 4), row('A', 3, 0, 4), row('A', 4, 0, 4), row('A', 5, 0, 4)],
  B: [row('B', 1, 3, 3), row('B', 2, 2, 3), row('B', 3, 0, 3), row('B', 4, 0, 3)],
  C: [row('C', 1, 3, 3), row('C', 2, 1, 3), row('C', 3, 0, 3), row('C', 4, 0, 3)],
}
assert.equal(createKnockout(extra, ['A', 'B', 'C'], 'top-two', 'ranking', 'ABC_FORWARD', 1, 4).seeded.some((item) => item.team.id === 'B2'), true)

// Within-group standings continue to prioritize total wins.
const teams = [row('A', 1, 0, 0).team, row('A', 2, 0, 0).team, row('A', 3, 0, 0).team]
const matches = [
  { id: 'm1', phase: 'group', slot: 0, groupId: 'A', teamAId: 'A1', teamBId: 'A2', completed: true, scores: [{ a: 21, b: 10 }], winnerId: 'A1' },
  { id: 'm2', phase: 'group', slot: 1, groupId: 'A', teamAId: 'A1', teamBId: 'A3', completed: true, scores: [{ a: 21, b: 10 }], winnerId: 'A1' },
]
assert.equal(calculateStandings(teams, matches, 'A')[0].team.id, 'A1')
console.log('Torneio validado: aproveitamento exato, médias de desempate, chaves iguais/desiguais, vagas extras, melhores terceiros e cruzamentos preservados.')
