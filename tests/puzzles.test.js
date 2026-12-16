const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const bank = require('../puzzles.js');

// The whole point of the bank: every dealt puzzle's BFS optimum is inside its
// mode's par band, so leaderboard move counts compare skill, not the deal.
for (const mode of Object.keys(L.PAR_RANGE)) {
    const [minPar, maxPar] = L.PAR_RANGE[mode];

    test(`${mode} bank has at least 100 puzzles`, () => {
        assert.ok(Array.isArray(bank[mode]));
        assert.ok(bank[mode].length >= 100, `${mode} bank size ${bank[mode].length}`);
    });

    test(`every ${mode} puzzle is legal and its BFS optimum is in par ${minPar}-${maxPar}`, () => {
        const seen = new Set();
        for (const entry of bank[mode]) {
            const vehicles = L.parsePuzzle(entry);
            assert.ok(vehicles, `illegal puzzle ${JSON.stringify(entry)}`);
            assert.ok(entry.par >= minPar && entry.par <= maxPar,
                `stored par ${entry.par} outside ${minPar}-${maxPar}`);
            const solution = L.solve(vehicles);
            assert.ok(solution, 'puzzle must be solvable');
            assert.equal(solution.length, entry.par, 'stored par must equal BFS optimum');
            // The solution really drives the red car out.
            const end = solution.reduce(
                (current, move) => L.applyMove(current, move.vehicle, move.delta), vehicles);
            assert.ok(L.isWon(end));
            const key = JSON.stringify(entry.vehicles);
            assert.ok(!seen.has(key), 'duplicate puzzle in bank');
            seen.add(key);
        }
    });
}

test('dealing from the bank always yields a legal puzzle in band', () => {
    for (const mode of Object.keys(L.PAR_RANGE)) {
        const [minPar, maxPar] = L.PAR_RANGE[mode];
        for (let i = 0; i < 200; i++) {
            const dealt = L.dealPuzzle(bank, mode);
            assert.ok(dealt);
            assert.ok(L.isValidVehicles(dealt.vehicles));
            assert.ok(dealt.par >= minPar && dealt.par <= maxPar);
            assert.ok(!L.isWon(dealt.vehicles));
        }
    }
});
