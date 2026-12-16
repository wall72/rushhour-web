(function (root) {
    // Rush Hour (Traffic Jam): 6x6 board, slide vehicles along their axis and get the
    // red car (vehicle 0, horizontal, length 2, on the exit row) to the right edge.
    // One move = sliding one vehicle once, any distance (the original rules).
    const BOARD_SIZE = 6;
    const EXIT_ROW = 2; // third row from the top
    const MODES = { normal: 'normal', hard: 'hard' };
    const DEFAULT_MODE = 'normal';
    // Puzzles are dealt from an offline-generated bank (puzzles.js) whose BFS optimum
    // (par) falls in this range per mode, so leaderboard move counts compare skill,
    // not the luck of the deal. Random boards are mostly unsolvable or trivial.
    const PAR_RANGE = { normal: [7, 10], hard: [14, 20] };
    const LEADERBOARD_LIMIT = 20;
    // Undo and hint can each be used this many times per game.
    const ASSIST_LIMIT = 3;
    const PLAYER_NAME_MAX = 12;
    const DEFAULT_PLAYER_NAME = '익명';
    const MAX_MOVES = 500;
    const MAX_SECONDS = 86400;
    // BFS state cap for solve(); bank puzzles solve far below this. The cap only guards
    // hint requests from positions a player has scrambled into a huge state space.
    const SOLVE_STATE_CAP = 400000;

    function isMode(mode) {
        return Object.prototype.hasOwnProperty.call(MODES, mode);
    }

    // A vehicle is { row, col, len, dir }: (row, col) is its top/left cell, len is 2 or 3,
    // dir is 'h' (slides left/right) or 'v' (slides up/down). Vehicle 0 is the red car.
    function vehicleCells(vehicle) {
        const cells = [];
        for (let i = 0; i < vehicle.len; i++) {
            cells.push(vehicle.dir === 'h'
                ? [vehicle.row, vehicle.col + i]
                : [vehicle.row + i, vehicle.col]);
        }
        return cells;
    }

    function isValidVehicle(vehicle) {
        return Boolean(vehicle) && typeof vehicle === 'object'
            && Number.isInteger(vehicle.row) && Number.isInteger(vehicle.col)
            && (vehicle.len === 2 || vehicle.len === 3)
            && (vehicle.dir === 'h' || vehicle.dir === 'v')
            && vehicle.row >= 0 && vehicle.col >= 0
            && (vehicle.dir === 'h'
                ? vehicle.row < BOARD_SIZE && vehicle.col + vehicle.len <= BOARD_SIZE
                : vehicle.col < BOARD_SIZE && vehicle.row + vehicle.len <= BOARD_SIZE);
    }

    // A legal position: every vehicle on the board, no overlaps, and vehicle 0 is the
    // red car (horizontal, length 2, on the exit row).
    function isValidVehicles(vehicles) {
        if (!Array.isArray(vehicles) || vehicles.length < 2 || vehicles.length > 16) {
            return false;
        }
        if (!vehicles.every(isValidVehicle)) {
            return false;
        }
        const red = vehicles[0];
        if (red.dir !== 'h' || red.len !== 2 || red.row !== EXIT_ROW) {
            return false;
        }
        const occupied = new Set();
        for (const vehicle of vehicles) {
            for (const [r, c] of vehicleCells(vehicle)) {
                const key = r * BOARD_SIZE + c;
                if (occupied.has(key)) {
                    return false;
                }
                occupied.add(key);
            }
        }
        return true;
    }

    function cloneVehicles(vehicles) {
        return vehicles.map(v => ({ row: v.row, col: v.col, len: v.len, dir: v.dir }));
    }

    // The red car has reached the exit when its right end touches the right edge.
    function isWon(vehicles) {
        return vehicles[0].col + vehicles[0].len >= BOARD_SIZE;
    }

    function getStatus(vehicles) {
        return isWon(vehicles) ? 'won' : 'playing';
    }

    // Occupancy grid: cell -> vehicle index, or -1 when empty.
    function occupancy(vehicles) {
        const grid = new Int8Array(BOARD_SIZE * BOARD_SIZE).fill(-1);
        vehicles.forEach((vehicle, index) => {
            vehicleCells(vehicle).forEach(([r, c]) => {
                grid[r * BOARD_SIZE + c] = index;
            });
        });
        return grid;
    }

    // How far a vehicle can slide from here: { min, max } deltas along its axis
    // (negative = left/up, positive = right/down). Both are 0 when it is boxed in.
    function slideRange(vehicles, index) {
        const vehicle = vehicles[index];
        const grid = occupancy(vehicles);
        let min = 0;
        let max = 0;
        if (vehicle.dir === 'h') {
            while (vehicle.col + min - 1 >= 0
                && grid[vehicle.row * BOARD_SIZE + vehicle.col + min - 1] === -1) {
                min -= 1;
            }
            while (vehicle.col + vehicle.len + max < BOARD_SIZE
                && grid[vehicle.row * BOARD_SIZE + vehicle.col + vehicle.len + max] === -1) {
                max += 1;
            }
        } else {
            while (vehicle.row + min - 1 >= 0
                && grid[(vehicle.row + min - 1) * BOARD_SIZE + vehicle.col] === -1) {
                min -= 1;
            }
            while (vehicle.row + vehicle.len + max < BOARD_SIZE
                && grid[(vehicle.row + vehicle.len + max) * BOARD_SIZE + vehicle.col] === -1) {
                max += 1;
            }
        }
        return { min, max };
    }

    // Returns a new vehicles array with the slide applied, or null when the slide is
    // not legal (zero distance, blocked, or off the board). Input is not modified.
    function applyMove(vehicles, index, delta) {
        if (!Number.isInteger(index) || index < 0 || index >= vehicles.length
            || !Number.isInteger(delta) || delta === 0) {
            return null;
        }
        const { min, max } = slideRange(vehicles, index);
        if (delta < min || delta > max) {
            return null;
        }
        const next = cloneVehicles(vehicles);
        if (next[index].dir === 'h') {
            next[index].col += delta;
        } else {
            next[index].row += delta;
        }
        return next;
    }

    // Every legal slide from this position, as { vehicle, delta } moves. Each landing
    // spot is a separate move because sliding any distance counts as one move.
    function legalMoves(vehicles) {
        const moves = [];
        vehicles.forEach((vehicle, index) => {
            const { min, max } = slideRange(vehicles, index);
            for (let delta = min; delta <= max; delta++) {
                if (delta !== 0) {
                    moves.push({ vehicle: index, delta });
                }
            }
        });
        return moves;
    }

    // BFS over positions. A position is fully described by each vehicle's coordinate
    // along its axis (the other coordinate never changes), so states are byte strings.
    // Returns a shortest move list [{ vehicle, delta }, ...], [] when already won, or
    // null when unsolvable (or the state cap is hit).
    function solve(vehicles, stateCap = SOLVE_STATE_CAP) {
        if (isWon(vehicles)) {
            return [];
        }
        const count = vehicles.length;
        const start = vehicles.map(v => (v.dir === 'h' ? v.col : v.row));
        const keyOf = positions => String.fromCharCode(...positions);
        const startKey = keyOf(start);
        // key -> [previousKey, vehicleIndex, delta]
        const parents = new Map([[startKey, null]]);
        const queue = [start];
        let head = 0;

        while (head < queue.length) {
            const positions = queue[head++];
            const key = keyOf(positions);
            // Rebuild occupancy for this state.
            const grid = new Int8Array(BOARD_SIZE * BOARD_SIZE).fill(-1);
            for (let i = 0; i < count; i++) {
                const v = vehicles[i];
                for (let k = 0; k < v.len; k++) {
                    const r = v.dir === 'h' ? v.row : positions[i] + k;
                    const c = v.dir === 'h' ? positions[i] + k : v.col;
                    grid[r * BOARD_SIZE + c] = i;
                }
            }

            for (let i = 0; i < count; i++) {
                const v = vehicles[i];
                const pos = positions[i];
                // Slide in both directions, one landing spot at a time.
                for (const step of [-1, 1]) {
                    let next = pos;
                    for (;;) {
                        const edge = step < 0 ? next - 1 : next + v.len;
                        if (edge < 0 || edge >= BOARD_SIZE) {
                            break;
                        }
                        const r = v.dir === 'h' ? v.row : edge;
                        const c = v.dir === 'h' ? edge : v.col;
                        if (grid[r * BOARD_SIZE + c] !== -1) {
                            break;
                        }
                        next += step;
                        const nextPositions = positions.slice();
                        nextPositions[i] = next;
                        const nextKey = keyOf(nextPositions);
                        if (parents.has(nextKey)) {
                            continue;
                        }
                        parents.set(nextKey, [key, i, next - pos]);
                        if (i === 0 && next + v.len >= BOARD_SIZE) {
                            // Reconstruct the move list.
                            const moves = [];
                            let cursor = nextKey;
                            while (parents.get(cursor)) {
                                const [prev, vehicle, delta] = parents.get(cursor);
                                moves.push({ vehicle, delta });
                                cursor = prev;
                            }
                            return moves.reverse();
                        }
                        queue.push(nextPositions);
                        if (parents.size > stateCap) {
                            return null;
                        }
                    }
                }
            }
        }
        return null;
    }

    // The next move of a shortest solution, or null when won/unsolvable.
    function findHint(vehicles) {
        const solution = solve(vehicles);
        return solution && solution.length > 0 ? solution[0] : null;
    }

    // Bank entries are compact: { par, vehicles: [[row, col, len, dir], ...] } with
    // dir 0 = horizontal, 1 = vertical, and the red car first.
    function parsePuzzle(entry) {
        if (!entry || !Array.isArray(entry.vehicles)) {
            return null;
        }
        const vehicles = entry.vehicles.map(tuple => {
            if (!Array.isArray(tuple) || tuple.length !== 4) {
                return null;
            }
            const [row, col, len, dir] = tuple;
            return { row, col, len, dir: dir === 0 ? 'h' : dir === 1 ? 'v' : '?' };
        });
        return isValidVehicles(vehicles) ? vehicles : null;
    }

    // Picks a random puzzle from the bank for the mode. Returns { vehicles, par }.
    function dealPuzzle(bank, mode, rng = Math.random) {
        const list = bank && bank[mode];
        if (!Array.isArray(list) || list.length === 0) {
            return null;
        }
        const entry = list[Math.floor(rng() * list.length)];
        const vehicles = parsePuzzle(entry);
        return vehicles ? { vehicles, par: entry.par } : null;
    }

    // Remaining undo/hint count from saved data; anything invalid gets the full limit.
    function normalizeAssistCount(value) {
        return Number.isInteger(value) && value >= 0 && value <= ASSIST_LIMIT ? value : ASSIST_LIMIT;
    }

    function isValidSavedGame(game) {
        if (!game || typeof game !== 'object' || !isMode(game.mode)) {
            return false;
        }
        return isValidVehicles(game.vehicles)
            && Number.isInteger(game.moves) && game.moves >= 0 && game.moves <= MAX_MOVES * 10
            && Number.isInteger(game.seconds) && game.seconds >= 0 && game.seconds <= MAX_SECONDS
            && (game.par === undefined
                || (Number.isInteger(game.par) && game.par >= 1 && game.par <= 60))
            && ['playing', 'won'].includes(game.gameStatus)
            && getStatus(game.vehicles) === game.gameStatus;
    }

    // Seconds as m:ss (hours are shown as large minutes; games are short).
    function formatSeconds(totalSeconds) {
        const seconds = Math.max(0, Math.floor(totalSeconds));
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    // Strips control characters, collapses whitespace and caps the length. May return ''.
    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') {
            return '';
        }
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
            .slice(0, PLAYER_NAME_MAX).trim();
    }

    // Only solved games are recorded; fewer moves is better, then a shorter time.
    // `name` is optional so records without a name stay valid.
    function isValidLeaderboardEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && isMode(entry.mode)
            && Number.isInteger(entry.moves) && entry.moves >= 1 && entry.moves <= MAX_MOVES
            && Number.isInteger(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp)
            && (entry.name === undefined || typeof entry.name === 'string')
            && typeof entry.date === 'string'
            && Number.isFinite(Date.parse(entry.date));
    }

    function withPlayerName(entry) {
        return { ...entry, name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME };
    }

    // Fewest moves first, then shortest time, then newest.
    function compareEntries(a, b) {
        return (a.moves - b.moves) || (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    // Validates and orders a list received from the server (or storage): invalid items are dropped.
    // The list holds every mode; callers pick one with `entriesForMode`.
    function normalizeEntries(list) {
        if (!Array.isArray(list)) {
            return [];
        }
        return list.filter(isValidLeaderboardEntry).map(withPlayerName).sort(compareEntries);
    }

    function entriesForMode(entries, mode) {
        return entries.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT);
    }

    // Keeps the best LEADERBOARD_LIMIT entries of each mode.
    function addLeaderboardEntry(entries, entry) {
        const all = [...entries, entry];
        return Object.keys(MODES).flatMap(mode => entriesForMode(all.sort(compareEntries), mode));
    }

    const api = {
        BOARD_SIZE, EXIT_ROW, MODES, DEFAULT_MODE, PAR_RANGE, LEADERBOARD_LIMIT,
        MAX_MOVES, MAX_SECONDS, SOLVE_STATE_CAP,
        isMode, vehicleCells, isValidVehicle, isValidVehicles, cloneVehicles,
        isWon, getStatus, occupancy, slideRange, applyMove, legalMoves,
        solve, findHint, parsePuzzle, dealPuzzle,
        ASSIST_LIMIT, normalizeAssistCount, isValidSavedGame, formatSeconds,
        PLAYER_NAME_MAX, DEFAULT_PLAYER_NAME, sanitizePlayerName,
        normalizeEntries, entriesForMode, isValidLeaderboardEntry, compareEntries, addLeaderboardEntry
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.RushHourLogic = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
