const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const red = (col = 0) => ({ row: 2, col, len: 2, dir: 'h' });
const car = (row, col, dir = 'v', len = 2) => ({ row, col, len, dir });

// Red car blocked by one vertical car; slide it away, then drive out: par 2.
const simple = () => [red(0), car(1, 3)];

test('modes and par bands', () => {
    assert.ok(L.isMode('normal'));
    assert.ok(L.isMode('hard'));
    assert.ok(!L.isMode('easy'));
    assert.deepEqual(L.PAR_RANGE.normal, [7, 10]);
    assert.deepEqual(L.PAR_RANGE.hard, [14, 20]);
    assert.equal(L.BOARD_SIZE, 6);
    assert.equal(L.EXIT_ROW, 2);
});

test('vehicle validation', () => {
    assert.ok(L.isValidVehicles(simple()));
    // Red car must be horizontal, length 2, on the exit row, and first.
    assert.ok(!L.isValidVehicles([{ row: 1, col: 0, len: 2, dir: 'h' }, car(1, 3)]));
    assert.ok(!L.isValidVehicles([{ row: 2, col: 0, len: 3, dir: 'h' }, car(1, 3)]));
    assert.ok(!L.isValidVehicles([car(1, 3), red(0)]));
    // Overlaps and off-board vehicles are rejected.
    assert.ok(!L.isValidVehicles([red(0), car(2, 1)]));
    assert.ok(!L.isValidVehicles([red(0), car(5, 3, 'v', 2)]));
    assert.ok(!L.isValidVehicles([red(0), { row: 0, col: 0, len: 4, dir: 'h' }]));
    assert.ok(!L.isValidVehicles([red(0)]));
    assert.ok(!L.isValidVehicles('nope'));
});

test('slideRange reports free distance in both directions', () => {
    const vehicles = simple();
    assert.deepEqual(L.slideRange(vehicles, 0), { min: 0, max: 1 });
    assert.deepEqual(L.slideRange(vehicles, 1), { min: -1, max: 3 });
    // Boxed in on both sides.
    const boxed = [red(0), car(0, 2), car(2, 2)];
    assert.deepEqual(L.slideRange(boxed, 0), { min: 0, max: 0 });
});

test('applyMove slides any distance as one move and rejects illegal slides', () => {
    const vehicles = simple();
    const moved = L.applyMove(vehicles, 1, 3);
    assert.equal(moved[1].row, 4);
    assert.equal(vehicles[1].row, 1, 'input is not modified');
    assert.equal(L.applyMove(vehicles, 0, 2), null, 'blocked by the vertical car');
    assert.equal(L.applyMove(vehicles, 0, 0), null, 'zero distance');
    assert.equal(L.applyMove(vehicles, 1, -2), null, 'off the board');
    assert.equal(L.applyMove(vehicles, 9, 1), null, 'no such vehicle');
});

test('win when the red car reaches the right edge', () => {
    assert.ok(!L.isWon([red(3), car(0, 0)]));
    assert.ok(L.isWon([red(4), car(0, 0)]));
    assert.equal(L.getStatus([red(4), car(0, 0)]), 'won');
    assert.equal(L.getStatus(simple()), 'playing');
});

test('solve finds a shortest solution', () => {
    const solution = L.solve(simple());
    assert.equal(solution.length, 2);
    const end = solution.reduce(
        (vehicles, move) => L.applyMove(vehicles, move.vehicle, move.delta), simple());
    assert.ok(L.isWon(end));
    // Already won: empty solution. Unsolvable: null.
    assert.deepEqual(L.solve([red(4), car(0, 0)]), []);
    const walled = [red(0), car(0, 5, 'v', 3), car(3, 5, 'v', 3)];
    assert.equal(L.solve(walled), null);
    // The state cap returns null instead of running forever.
    assert.equal(L.solve(simple(), 1), null);
});

test('findHint returns the next move of a shortest solution', () => {
    const hint = L.findHint(simple());
    assert.equal(hint.vehicle, 1, 'move the blocking car first');
    assert.equal(L.findHint([red(4), car(0, 0)]), null);
});

test('legalMoves lists every landing spot', () => {
    const moves = L.legalMoves(simple());
    // Red: +1. Blocker: -1, +1, +2, +3.
    assert.equal(moves.length, 5);
    assert.ok(moves.every(move => L.applyMove(simple(), move.vehicle, move.delta)));
});

test('parsePuzzle and dealPuzzle read bank entries', () => {
    const bank = {
        normal: [{ par: 7, vehicles: [[2, 0, 2, 0], [1, 3, 2, 1]] }],
        hard: []
    };
    const dealt = L.dealPuzzle(bank, 'normal', () => 0);
    assert.equal(dealt.par, 7);
    assert.deepEqual(dealt.vehicles, simple());
    assert.equal(L.dealPuzzle(bank, 'hard'), null);
    assert.equal(L.dealPuzzle(null, 'normal'), null);
    assert.equal(L.parsePuzzle({ vehicles: [[2, 0, 2, 9]] }), null);
    assert.equal(L.parsePuzzle(null), null);
});

test('saved game validation', () => {
    const good = {
        mode: 'normal', vehicles: simple(), par: 7, moves: 3, seconds: 42,
        gameStatus: 'playing'
    };
    assert.ok(L.isValidSavedGame(good));
    assert.ok(!L.isValidSavedGame({ ...good, mode: 'easy' }));
    assert.ok(!L.isValidSavedGame({ ...good, gameStatus: 'won' }));
    assert.ok(!L.isValidSavedGame({ ...good, vehicles: [red(0), car(2, 1)] }));
    assert.ok(!L.isValidSavedGame({ ...good, moves: -1 }));
    assert.ok(!L.isValidSavedGame(null));
});

test('assist counts normalize to the limit', () => {
    assert.equal(L.normalizeAssistCount(2), 2);
    assert.equal(L.normalizeAssistCount(0), 0);
    assert.equal(L.normalizeAssistCount(99), L.ASSIST_LIMIT);
    assert.equal(L.normalizeAssistCount(undefined), L.ASSIST_LIMIT);
});

test('formatSeconds and sanitizePlayerName', () => {
    assert.equal(L.formatSeconds(0), '0:00');
    assert.equal(L.formatSeconds(65), '1:05');
    assert.equal(L.formatSeconds(3600), '60:00');
    assert.equal(L.sanitizePlayerName('  cliff  '), 'cliff');
    assert.equal(L.sanitizePlayerName('a'.repeat(40)).length, 12);
    assert.equal(L.sanitizePlayerName(42), '');
});

test('leaderboard entries order by moves, then seconds, then newest', () => {
    const entry = (name, mode, moves, seconds, timestamp) => ({
        name, mode, moves, seconds, timestamp,
        date: new Date(timestamp).toISOString()
    });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 12, 90, 1000),
        entry('b', 'normal', 10, 120, 2000),
        entry('c', 'normal', 10, 80, 3000),
        entry('d', 'normal', 10, 80, 4000),
        entry('e', 'hard', 15, 60, 5000),
        entry('x', 'easy', 1, 1, 6000),
        { bogus: true }
    ]);
    assert.deepEqual(L.entriesForMode(entries, 'normal').map(e => e.name),
        ['d', 'c', 'b', 'a']);
    const added = L.addLeaderboardEntry(entries, entry('', 'hard', 14, 30, 7000));
    assert.deepEqual(L.entriesForMode(added, 'hard').map(e => e.name), ['', 'e']);
    assert.equal(L.normalizeEntries('nope').length, 0);
});
