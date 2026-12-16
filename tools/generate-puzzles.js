// Offline puzzle-bank generator (not shipped to the browser).
//
// Random Rush Hour boards are mostly unsolvable or trivial (measured 2026-12-16:
// of 300 random boards 40% were solvable and most of those had optimum <= 5), so
// puzzles are generated here, BFS-solved, and kept only when the optimum (par)
// falls in the mode's band. The result is written to puzzles.js.
//
// Generation forces two vertical vehicles to block the exit row right of the red
// car; that lifts the hard-band (par 14-20) yield from ~0.4% to ~1.6% of boards.
//
// Usage: node tools/generate-puzzles.js [seed]
const fs = require('node:fs');
const path = require('node:path');
const L = require('../logic.js');

// Deterministic RNG so the bank is reproducible from the seed.
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randomBoard(rng) {
    const vehicles = [{ row: 2, col: 0, len: 2, dir: 'h' }];
    const occupied = new Set(L.vehicleCells(vehicles[0]).map(([r, c]) => r * 6 + c));
    const add = vehicle => {
        const cells = L.vehicleCells(vehicle).map(([r, c]) => r * 6 + c);
        if (cells.some(key => occupied.has(key))) {
            return false;
        }
        cells.forEach(key => occupied.add(key));
        vehicles.push(vehicle);
        return true;
    };

    // Two vertical blockers crossing the exit row, at distinct columns right of red.
    const cols = [2, 3, 4, 5];
    for (let i = cols.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [cols[i], cols[j]] = [cols[j], cols[i]];
    }
    for (const col of cols.slice(0, 2)) {
        const len = rng() < 0.35 ? 3 : 2;
        const rows = len === 2 ? [1, 2] : [0, 1, 2];
        add({ row: rows[Math.floor(rng() * rows.length)], col, len, dir: 'v' });
    }

    const target = 11 + Math.floor(rng() * 3); // 11-13 vehicles including red
    let tries = 0;
    while (vehicles.length < target && tries < 300) {
        tries += 1;
        const len = rng() < 0.2 ? 3 : 2;
        const dir = rng() < 0.5 ? 'v' : 'h';
        const row = Math.floor(rng() * (dir === 'v' ? 7 - len : 6));
        const col = Math.floor(rng() * (dir === 'h' ? 7 - len : 6));
        // A horizontal vehicle on the exit row can never be passed by the red car.
        if (dir === 'h' && row === L.EXIT_ROW) {
            continue;
        }
        add({ row, col, len, dir });
    }
    return vehicles;
}

// Canonical key for dedupe: red car first, the rest sorted (vehicle identity beyond
// shape/position does not matter).
function canonicalKey(vehicles) {
    const tuples = vehicles.map(v => [v.row, v.col, v.len, v.dir === 'h' ? 0 : 1]);
    const rest = tuples.slice(1).sort((a, b) => a.join(',').localeCompare(b.join(',')));
    return JSON.stringify([tuples[0], ...rest]);
}

function toEntry(vehicles, par) {
    const tuples = vehicles.map(v => [v.row, v.col, v.len, v.dir === 'h' ? 0 : 1]);
    const rest = tuples.slice(1).sort((a, b) => a.join(',').localeCompare(b.join(',')));
    return { par, vehicles: [tuples[0], ...rest] };
}

const TARGETS = {
    // Per-par caps keep the distribution from collapsing onto the easiest par.
    normal: { 7: 30, 8: 30, 9: 30, 10: 30 },
    hard: { 14: 24, 15: 24, 16: 20, 17: 18, 18: 14, 19: 10, 20: 10 }
};
const MAX_ATTEMPTS = 60000;

function main() {
    const seed = Number(process.argv[2]) || 20261216;
    const rng = mulberry32(seed);
    const bank = { normal: [], hard: [] };
    const counts = { normal: {}, hard: {} };
    const seen = new Set();
    const wanted = mode => Object.entries(TARGETS[mode])
        .some(([par, cap]) => (counts[mode][par] || 0) < cap);

    let attempts = 0;
    let solvable = 0;
    const started = Date.now();
    while ((wanted('normal') || wanted('hard')) && attempts < MAX_ATTEMPTS) {
        attempts += 1;
        const vehicles = randomBoard(rng);
        const key = canonicalKey(vehicles);
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        const solution = L.solve(vehicles);
        if (!solution) {
            continue;
        }
        solvable += 1;
        const par = solution.length;
        for (const mode of Object.keys(TARGETS)) {
            const cap = TARGETS[mode][par];
            if (cap && (counts[mode][par] || 0) < cap) {
                counts[mode][par] = (counts[mode][par] || 0) + 1;
                bank[mode].push(toEntry(vehicles, par));
            }
        }
        if (attempts % 2000 === 0) {
            console.log(`attempts=${attempts} solvable=${solvable} `
                + `normal=${bank.normal.length} hard=${bank.hard.length} `
                + `${Math.round((Date.now() - started) / 1000)}s`);
        }
    }

    for (const mode of Object.keys(bank)) {
        bank[mode].sort((a, b) => a.par - b.par);
    }
    const distribution = mode => Object.entries(counts[mode])
        .sort((a, b) => a[0] - b[0]).map(([par, n]) => `${par}:${n}`).join(' ');
    console.log(`done: attempts=${attempts} solvable=${solvable} `
        + `(${Math.round((Date.now() - started) / 1000)}s)`);
    console.log(`normal=${bank.normal.length} (${distribution('normal')})`);
    console.log(`hard=${bank.hard.length} (${distribution('hard')})`);

    const header = '// Puzzle bank generated offline by tools/generate-puzzles.js (seed '
        + `${seed}).\n`
        + '// Every entry was BFS-verified: par is the optimal move count (one slide of one\n'
        + '// vehicle = 1 move), normal par 7-10, hard par 14-20. Vehicles are\n'
        + '// [row, col, len, dir] with dir 0 = horizontal, 1 = vertical; the red car is first.\n';
    const body = `(function (root) {\n    const bank = ${JSON.stringify(bank)};\n`
        + '    if (typeof module !== \'undefined\' && module.exports) {\n'
        + '        module.exports = bank;\n'
        + '    } else {\n'
        + '        root.RUSHHOUR_PUZZLES = bank;\n'
        + '    }\n'
        + '})(typeof globalThis !== \'undefined\' ? globalThis : this);\n';
    fs.writeFileSync(path.join(__dirname, '..', 'puzzles.js'), header + body);
    console.log('wrote puzzles.js');
}

main();
