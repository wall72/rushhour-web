const {
    BOARD_SIZE, DEFAULT_MODE, isMode,
    cloneVehicles, getStatus, slideRange, applyMove, solve, dealPuzzle,
    ASSIST_LIMIT, normalizeAssistCount, isValidSavedGame, formatSeconds,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode, addLeaderboardEntry
} = RushHourLogic;

const RESULT_DELAY_MS = 1000;
const REMOTE_TIMEOUT_MS = 10000;

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with summing/fruitsnine/samegame/lightsout saves.
const STORAGE_PREFIX = 'rushhour.';

// Vehicle colors (the red car is always vehicle 0). Bright series palette.
const VEHICLE_COLORS = [
    '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00acc1', '#fdd835',
    '#6d4c41', '#3949ab', '#00897b', '#c0ca33', '#fb8c00', '#5e35b1',
    '#039be5', '#7cb342', '#f4511e'
];

// UI strings. English is the default; the language is stored in localStorage ('rushhour.language').
// Static markup uses data-i18n / data-i18n-placeholder / data-i18n-aria with these keys.
const I18N = {
    en: {
        moves: 'Moves',
        par: 'Par',
        time: 'Time',
        best: 'Best',
        mode: 'Mode',
        modeNormal: 'Normal',
        modeHard: 'Hard',
        newGame: 'New Game',
        records: 'Records',
        undo: 'Undo',
        hint: 'Hint',
        hintStatus: n =>
            `Hint: slide the highlighted vehicle to the dashed outline. A shortest solution takes ${n} more moves.`,
        hintUnavailable: 'No hint available from here. Try undoing a move.',
        undoStatus: 'Last move undone.',
        leaderboard: 'Leaderboard',
        movesUnit: 'moves',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record',
        saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue',
        close: 'Close',
        language: 'Language',
        howToPlay: 'How to Play',
        htpBoardTitle: 'Board —',
        htpBoard: 'A 6×6 parking lot jammed with cars (2 cells) and trucks (3 cells). Every puzzle can be solved.',
        htpSlideTitle: 'Slide —',
        htpSlide: 'Drag a vehicle along its direction, or tap it to select it and then tap where it should go. Vehicles only move forwards and backwards, never sideways. Sliding one vehicle once counts as one move, however far it goes.',
        htpGoalTitle: 'Goal —',
        htpGoal: 'Slide the red car out through the exit on the right, in as few moves as you can. Par is the fewest moves possible. The timer starts on your first move, and records rank by moves, then by time.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal puzzles have par 7–10 moves, Hard puzzles par 14–20. Records are kept separately for each mode.',
        htpAssistTitle: 'Undo & Hint —',
        htpAssist: 'Each can be used 3 times per game. The hint shows the next slide of a shortest solution.',
        won: 'You escaped!',
        inProgress: 'In Progress',
        noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (moves, par) =>
            `${moves} moves, par ${par}.`,
        vehicleLabel: (index, vehicle) => index === 0
            ? 'Red car'
            : `${vehicle.len === 3 ? 'Truck' : 'Car'} ${index}, ${vehicle.dir === 'h' ? 'horizontal' : 'vertical'}`,
        loading: 'Loading server records…',
        submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        moves: '이동',
        par: '파',
        time: '시간',
        best: '최고',
        mode: '모드',
        modeNormal: '보통',
        modeHard: '어려움',
        newGame: '새 게임',
        records: '기록 보기',
        undo: '되돌리기',
        hint: '힌트',
        hintStatus: n =>
            `힌트: 강조된 차량을 점선 위치로 미세요. 가장 짧은 해법은 ${n}수 더 가면 됩니다.`,
        hintUnavailable: '여기서는 힌트를 줄 수 없습니다. 되돌리기를 써보세요.',
        undoStatus: '마지막 수를 되돌렸습니다.',
        leaderboard: '리더보드',
        movesUnit: '수',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장',
        saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기',
        close: '닫기',
        language: '언어',
        howToPlay: '게임 방법',
        htpBoardTitle: '보드 —',
        htpBoard: '자동차(2칸)와 트럭(3칸)이 빽빽한 6×6 주차장입니다. 모든 퍼즐은 풀 수 있게 만들어집니다.',
        htpSlideTitle: '밀기 —',
        htpSlide: '차량을 방향대로 드래그하거나, 탭해서 선택한 뒤 갈 곳을 탭하세요. 차량은 앞뒤로만 움직이고 옆으로는 못 갑니다. 차량 한 대를 한 번 미는 것이 1수이며, 거리는 상관없습니다.',
        htpGoalTitle: '목표 —',
        htpGoal: '빨간 차를 오른쪽 출구로 빼내는 것입니다. 파(par)는 가능한 가장 적은 이동 수입니다. 타이머는 첫 수를 둘 때 시작하고, 기록은 이동 횟수, 그다음 시간 순으로 매겨집니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통은 파 7~10수, 어려움은 파 14~20수 퍼즐입니다. 기록은 모드별로 따로 저장됩니다.',
        htpAssistTitle: '되돌리기·힌트 —',
        htpAssist: '각각 게임당 3회까지 쓸 수 있습니다. 힌트는 가장 짧은 해법의 다음 한 수를 보여줍니다.',
        won: '탈출 성공!',
        inProgress: '진행 중',
        noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (moves, par) =>
            `${moves}수, 파 ${par}.`,
        vehicleLabel: (index, vehicle) => index === 0
            ? '빨간 차'
            : `${vehicle.len === 3 ? '트럭' : '자동차'} ${index}, ${vehicle.dir === 'h' ? '가로' : '세로'}`,
        loading: '서버 기록을 불러오는 중…',
        submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };

let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try {
            localStorage.removeItem(STORAGE_PREFIX + key);
        } catch (removeError) {
            // storage unavailable
        }
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }

    get enabled() {
        return this.url !== '';
    }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const data = await response.json();
            if (!data || data.ok !== true) {
                throw new Error('Unexpected leaderboard response');
            }
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, moves, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, moves, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }

    load() {
        return normalizeEntries(readStorage('leaderboard'));
    }

    addEntry(name, mode, moves, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode,
            moves,
            seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }

    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class RushHourGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.vehicles = [];
        this.par = null;
        this.moves = 0;
        this.gameStatus = 'playing';
        // Timer: baseSeconds banked so far plus, while startedAt is set, the running stretch.
        // It starts on the first move and freezes when the red car escapes.
        this.baseSeconds = 0;
        this.startedAt = null;
        this.timerId = null;
        this.lastSavedSecond = -1;
        // Snapshots taken before each move (in memory only). Undo restores vehicles and moves.
        this.history = [];
        // Remaining uses per game; saved so a reload cannot refill them.
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.selected = null;
        this.hintVehicle = null;
        this.drag = null;
        this.generation = 0;
        // A won game waits for a player name (submitted === false); a running game counts as submitted.
        this.submitted = true;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.RUSHHOUR_CONFIG || {}).leaderboardApiUrl);
        // Lets a newer server request win over an older one that is still in flight.
        this.remoteToken = 0;

        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        this.loadOrStartGame();
    }

    initElements() {
        this.gameScreen = document.getElementById('gameScreen');
        this.leaderboardScreen = document.getElementById('leaderboardScreen');

        this.boardElement = document.getElementById('board');
        this.movesElement = document.getElementById('moves');
        this.parElement = document.getElementById('par');
        this.timeElement = document.getElementById('time');
        this.bestElement = document.getElementById('best');
        this.statusElement = document.getElementById('status');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];

        this.resultTitle = document.getElementById('resultTitle');
        this.finalMode = document.getElementById('finalMode');
        this.finalMoves = document.getElementById('finalMoves');
        this.finalPar = document.getElementById('finalPar');
        this.finalTime = document.getElementById('finalTime');
        this.topRecordsTitle = document.getElementById('topRecordsTitle');
        this.leaderboardEntries = document.getElementById('leaderboardEntries');
        this.leaderboardStatus = document.getElementById('leaderboardStatus');
        this.nameForm = document.getElementById('nameForm');
        this.playerNameInput = document.getElementById('playerName');
        this.skipScoreBtn = document.getElementById('skipScoreBtn');

        this.newGameBtn = document.getElementById('newGameBtn');
        this.continueBtn = document.getElementById('continueBtn');
        this.restartBtn = document.getElementById('restartBtn');
        this.recordsBtn = document.getElementById('recordsBtn');
        this.undoBtn = document.getElementById('undoBtn');
        this.hintBtn = document.getElementById('hintBtn');
        this.undoCount = document.getElementById('undoCount');
        this.hintCount = document.getElementById('hintCount');

        this.newGameBtn.addEventListener('click', () => this.startNewGame());
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.restartBtn.addEventListener('click', () => this.confirmNewGame());
        this.recordsBtn.addEventListener('click', () => this.showResult());
        this.undoBtn.addEventListener('click', () => this.undo());
        this.hintBtn.addEventListener('click', () => this.showHint());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitScore(this.playerNameInput.value);
        });
        this.skipScoreBtn.addEventListener('click', () => this.submitScore(''));

        // Pointer input on the board: drag a vehicle along its axis, or tap to select
        // and tap a destination. State changes only on release/tap, applied at once.
        this.boardElement.addEventListener('pointerdown', event => this.onPointerDown(event));
        this.boardElement.addEventListener('pointermove', event => this.onPointerMove(event));
        this.boardElement.addEventListener('pointerup', event => this.onPointerUp(event));
        this.boardElement.addEventListener('pointercancel', () => this.cancelDrag());
        this.boardElement.addEventListener('keydown', event => this.onKeyDown(event));
    }

    initLanguage() {
        const saved = readStorage('language');
        language = I18N[saved] ? saved : DEFAULT_LANGUAGE;
        this.howToPlayDialog = document.getElementById('howToPlayDialog');

        document.addEventListener('click', event => {
            const langBtn = event.target.closest('.lang-btn');
            if (langBtn) {
                this.setLanguage(langBtn.dataset.lang);
            } else if (event.target.closest('[data-action="howToPlay"]')) {
                this.howToPlayDialog.showModal();
            }
        });
        document.getElementById('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        // A click on the backdrop targets the dialog element itself.
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) {
                this.howToPlayDialog.close();
            }
        });
        this.applyLanguage();
    }

    setLanguage(lang) {
        if (!I18N[lang] || lang === language) {
            return;
        }
        language = lang;
        writeStorage('language', lang);
        this.applyLanguage();
    }

    // Translates the static markup, then everything the game renders itself.
    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => {
            el.textContent = t(el.dataset.i18n);
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            el.placeholder = t(el.dataset.i18nPlaceholder);
        });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => {
            el.setAttribute('aria-label', t(el.dataset.i18nAria));
        });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });

        if (!this.vehicleElements) {
            return; // first call, before the board exists
        }
        this.vehicleElements.forEach((el, index) => {
            el.setAttribute('aria-label', t('vehicleLabel', index, this.vehicles[index]));
        });
        this.renderResultTitle();
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
    }

    // Vehicle elements are built once per deal; render() only moves them.
    buildBoard() {
        this.boardElement.querySelectorAll('.vehicle, .hint-ghost').forEach(el => el.remove());
        this.vehicleElements = this.vehicles.map((vehicle, index) => {
            const el = document.createElement('div');
            el.className = `vehicle ${vehicle.dir}${index === 0 ? ' red' : ''}`;
            el.dataset.index = index;
            el.tabIndex = 0;
            el.setAttribute('role', 'button');
            el.setAttribute('aria-label', t('vehicleLabel', index, vehicle));
            if (index !== 0) {
                el.style.background = `linear-gradient(135deg, ${VEHICLE_COLORS[(index - 1) % VEHICLE_COLORS.length]} 0%, ${VEHICLE_COLORS[(index - 1) % VEHICLE_COLORS.length]} 100%)`;
                el.style.filter = 'brightness(1.05)';
            }
            const cellPct = 100 / BOARD_SIZE;
            el.style.width = `calc(${vehicle.dir === 'h' ? vehicle.len * cellPct : cellPct}% - 6px)`;
            el.style.height = `calc(${vehicle.dir === 'v' ? vehicle.len * cellPct : cellPct}% - 6px)`;
            this.boardElement.appendChild(el);
            return el;
        });
        this.selected = null;
        this.hintVehicle = null;
        this.drag = null;
    }

    positionVehicle(el, vehicle) {
        const cellPct = 100 / BOARD_SIZE;
        el.style.left = `calc(${vehicle.col * cellPct}% + 3px)`;
        el.style.top = `calc(${vehicle.row * cellPct}% + 3px)`;
    }

    loadOrStartGame() {
        const saved = readStorage('currentGame');

        if (isValidSavedGame(saved)) {
            this.mode = saved.mode;
            this.vehicles = cloneVehicles(saved.vehicles);
            this.par = Number.isInteger(saved.par) ? saved.par : null;
            this.moves = saved.moves;
            this.baseSeconds = saved.seconds;
            this.startedAt = null; // the timer resumes on the next move
            this.gameStatus = saved.gameStatus;
            // Only a won game can be waiting for a name.
            this.submitted = saved.gameStatus === 'playing' || saved.submitted !== false;
            this.history = [];
            this.undoLeft = normalizeAssistCount(saved.undoLeft);
            this.hintLeft = normalizeAssistCount(saved.hintLeft);
            this.buildBoard();
            this.render();

            if (this.gameStatus === 'playing') {
                this.showGameScreen();
            } else {
                this.showResult();
            }
            return;
        }

        this.startNewGame();
    }

    startNewGame(mode = this.mode) {
        // A won game whose name was never entered is still recorded, anonymously and only on this device.
        if (this.gameStatus === 'won' && !this.submitted && this.moves >= 1) {
            this.leaderboard.addEntry('', this.mode, this.moves, this.baseSeconds);
        }
        // Invalidates a pending result screen from the previous game.
        this.generation += 1;
        this.mode = mode;
        this.submitted = true;
        const dealt = dealPuzzle(window.RUSHHOUR_PUZZLES, mode);
        // The bank ships with the game; this fallback only guards a broken deploy.
        this.vehicles = dealt ? dealt.vehicles : [
            { row: 2, col: 0, len: 2, dir: 'h' },
            { row: 1, col: 3, len: 2, dir: 'v' }
        ];
        this.par = dealt ? dealt.par : 2;
        this.moves = 0;
        this.baseSeconds = 0;
        this.stopTimer();
        this.gameStatus = 'playing';
        this.history = [];
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.buildBoard();
        this.showGameScreen();
        this.render();
        this.saveGameState();
    }

    isInProgress() {
        return this.gameStatus === 'playing' && this.moves > 0;
    }

    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) {
            return;
        }
        this.startNewGame();
    }

    changeMode(mode) {
        if (!isMode(mode) || mode === this.mode) {
            return;
        }
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) {
            return;
        }
        this.startNewGame(mode);
    }

    elapsedSeconds() {
        const running = this.startedAt === null ? 0 : Math.floor((Date.now() - this.startedAt) / 1000);
        return this.baseSeconds + running;
    }

    startTimer() {
        if (this.startedAt !== null) {
            return;
        }
        this.startedAt = Date.now();
        this.timerId = setInterval(() => {
            this.renderTime();
            // Persist the clock about once a second so a reload keeps the elapsed time.
            const seconds = this.elapsedSeconds();
            if (seconds !== this.lastSavedSecond) {
                this.lastSavedSecond = seconds;
                this.saveGameState();
            }
        }, 250);
    }

    stopTimer() {
        if (this.timerId !== null) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
        this.startedAt = null;
    }

    renderTime() {
        const text = formatSeconds(this.elapsedSeconds());
        if (this.timeElement.textContent !== text) {
            this.timeElement.textContent = text;
        }
    }

    // Board cell under a pointer event, as [row, col] (may be off-board).
    pointerCell(event) {
        const rect = this.boardElement.getBoundingClientRect();
        const col = Math.floor((event.clientX - rect.left) / rect.width * BOARD_SIZE);
        const row = Math.floor((event.clientY - rect.top) / rect.height * BOARD_SIZE);
        return [row, col];
    }

    onPointerDown(event) {
        if (this.gameStatus !== 'playing' || this.drag) {
            return;
        }
        const el = event.target.closest('.vehicle');
        if (!el) {
            return; // a tap on empty board is handled on pointerup
        }
        const index = Number(el.dataset.index);
        const vehicle = this.vehicles[index];
        this.drag = {
            index,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            range: slideRange(this.vehicles, index),
            cellPx: this.boardElement.getBoundingClientRect().width / BOARD_SIZE,
            offsetPx: 0,
            moved: false
        };
        el.classList.add('dragging');
        this.boardElement.setPointerCapture(event.pointerId);
        event.preventDefault();
    }

    onPointerMove(event) {
        if (!this.drag || event.pointerId !== this.drag.pointerId) {
            return;
        }
        const vehicle = this.vehicles[this.drag.index];
        const raw = vehicle.dir === 'h'
            ? event.clientX - this.drag.startX
            : event.clientY - this.drag.startY;
        const offset = Math.max(this.drag.range.min * this.drag.cellPx,
            Math.min(this.drag.range.max * this.drag.cellPx, raw));
        this.drag.offsetPx = offset;
        if (Math.abs(raw) > 6) {
            this.drag.moved = true;
        }
        const el = this.vehicleElements[this.drag.index];
        el.style.transform = vehicle.dir === 'h'
            ? `translateX(${offset}px)` : `translateY(${offset}px)`;
    }

    onPointerUp(event) {
        if (this.gameStatus !== 'playing') {
            this.cancelDrag();
            return;
        }
        if (this.drag && event.pointerId === this.drag.pointerId) {
            const { index, offsetPx, cellPx, moved } = this.drag;
            const el = this.vehicleElements[index];
            el.classList.remove('dragging');
            el.style.transform = '';
            this.drag = null;
            const delta = Math.round(offsetPx / cellPx);
            if (moved && delta !== 0) {
                // The drag already showed the vehicle near its landing spot; land
                // without the slide transition so it does not snap back first.
                el.style.transition = 'none';
                this.commitMove(index, delta);
                requestAnimationFrame(() => {
                    el.style.transition = '';
                });
            } else if (!moved) {
                this.selectVehicle(this.selected === index ? null : index);
            } else {
                this.render();
            }
            return;
        }
        // Tap on empty board: slide the selected vehicle toward the tapped cell.
        if (!event.target.closest('.vehicle') && this.selected !== null) {
            const [row, col] = this.pointerCell(event);
            const vehicle = this.vehicles[this.selected];
            const range = slideRange(this.vehicles, this.selected);
            let delta = 0;
            if (vehicle.dir === 'h' && row === vehicle.row) {
                if (col > vehicle.col + vehicle.len - 1) {
                    delta = Math.min(range.max, col - (vehicle.col + vehicle.len - 1));
                } else if (col < vehicle.col) {
                    delta = Math.max(range.min, col - vehicle.col);
                }
            } else if (vehicle.dir === 'v' && col === vehicle.col) {
                if (row > vehicle.row + vehicle.len - 1) {
                    delta = Math.min(range.max, row - (vehicle.row + vehicle.len - 1));
                } else if (row < vehicle.row) {
                    delta = Math.max(range.min, row - vehicle.row);
                }
            }
            if (delta !== 0) {
                this.commitMove(this.selected, delta);
            }
        }
    }

    cancelDrag() {
        if (!this.drag) {
            return;
        }
        const el = this.vehicleElements[this.drag.index];
        el.classList.remove('dragging');
        el.style.transform = '';
        this.drag = null;
        this.render();
    }

    selectVehicle(index) {
        this.selected = index;
        this.renderSelection();
    }

    renderSelection() {
        this.vehicleElements.forEach((el, index) => {
            el.classList.toggle('selected', index === this.selected);
        });
    }

    // Arrow keys slide the focused vehicle as far as it can go in that direction
    // (one move, like any slide). Drag/tap gives finer control.
    onKeyDown(event) {
        if (this.gameStatus !== 'playing') {
            return;
        }
        const el = event.target.closest('.vehicle');
        if (!el) {
            return;
        }
        const index = Number(el.dataset.index);
        const vehicle = this.vehicles[index];
        const range = slideRange(this.vehicles, index);
        let delta = 0;
        if (vehicle.dir === 'h' && event.key === 'ArrowLeft') {
            delta = range.min;
        } else if (vehicle.dir === 'h' && event.key === 'ArrowRight') {
            delta = range.max;
        } else if (vehicle.dir === 'v' && event.key === 'ArrowUp') {
            delta = range.min;
        } else if (vehicle.dir === 'v' && event.key === 'ArrowDown') {
            delta = range.max;
        } else {
            return;
        }
        event.preventDefault();
        if (delta !== 0) {
            this.commitMove(index, delta);
        }
    }

    // Applies a slide immediately; the CSS transition only animates around the new
    // state, so input and mode switches are never blocked by an animation.
    async commitMove(index, delta) {
        if (this.gameStatus !== 'playing') {
            return;
        }
        const next = applyMove(this.vehicles, index, delta);
        if (!next) {
            this.render();
            return;
        }
        this.clearHint();
        this.history.push({ vehicles: cloneVehicles(this.vehicles), moves: this.moves });
        this.startTimer();
        this.vehicles = next;
        this.moves += 1;
        this.selected = index;
        this.gameStatus = getStatus(this.vehicles);
        if (this.gameStatus === 'won') {
            this.baseSeconds = this.elapsedSeconds();
            this.stopTimer();
            this.submitted = false;
        }
        this.saveGameState();
        this.render();

        if (this.gameStatus === 'won') {
            // Let the red car drive out through the exit before showing the result.
            const red = this.vehicleElements[0];
            red.style.transition = 'transform 0.55s ease-in';
            red.style.transform = 'translateX(130%)';
            const generation = this.generation;
            await delay(RESULT_DELAY_MS);
            if (generation === this.generation) {
                this.showResult();
            }
        }
    }

    // Takes back the last move (limited uses), restoring vehicles and move count.
    // The clock keeps running.
    undo() {
        if (this.gameStatus !== 'playing' || this.history.length === 0 || this.undoLeft === 0) {
            return;
        }
        this.undoLeft -= 1;
        const { vehicles, moves } = this.history.pop();
        this.vehicles = vehicles;
        this.moves = moves;
        this.clearHint();
        this.saveGameState();
        this.render();
        this.statusElement.textContent = t('undoStatus');
    }

    showHint() {
        // A hint that is already showing is not charged again.
        if (this.gameStatus !== 'playing' || this.hintVehicle !== null || this.hintLeft === 0) {
            return;
        }
        const solution = solve(this.vehicles);
        if (!solution || solution.length === 0) {
            this.statusElement.textContent = t('hintUnavailable');
            return;
        }
        this.hintLeft -= 1;
        this.saveGameState();
        this.updateAssistButtons();
        const { vehicle: index, delta } = solution[0];
        this.hintVehicle = index;
        this.vehicleElements[index].classList.add('hint');
        // Ghost outline at the landing spot.
        const vehicle = this.vehicles[index];
        const target = { ...vehicle };
        if (vehicle.dir === 'h') {
            target.col += delta;
        } else {
            target.row += delta;
        }
        const ghost = document.createElement('div');
        ghost.className = 'hint-ghost';
        const cellPct = 100 / BOARD_SIZE;
        ghost.style.width = `calc(${vehicle.dir === 'h' ? vehicle.len * cellPct : cellPct}% - 6px)`;
        ghost.style.height = `calc(${vehicle.dir === 'v' ? vehicle.len * cellPct : cellPct}% - 6px)`;
        this.positionVehicle(ghost, target);
        this.boardElement.appendChild(ghost);
        this.statusElement.textContent = t('hintStatus', solution.length);
    }

    updateAssistButtons() {
        const locked = this.gameStatus !== 'playing';
        this.undoBtn.disabled = locked || this.history.length === 0 || this.undoLeft === 0;
        this.hintBtn.disabled = locked || this.hintLeft === 0;
        this.undoCount.textContent = this.undoLeft;
        this.hintCount.textContent = this.hintLeft;
    }

    clearHint() {
        if (this.hintVehicle !== null) {
            this.vehicleElements[this.hintVehicle].classList.remove('hint');
            this.hintVehicle = null;
        }
        this.boardElement.querySelectorAll('.hint-ghost').forEach(el => el.remove());
    }

    showResult() {
        this.renderResultTitle();
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalMoves.textContent = this.moves;
        this.finalPar.textContent = this.par === null ? '-' : this.par;
        this.finalTime.textContent = formatSeconds(this.elapsedSeconds());
        this.renderLeaderboard();

        const awaitingName = this.gameStatus === 'won' && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }

        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        // During a game the records screen can be closed; after a win only a new game is offered.
        this.continueBtn.classList.toggle('hidden', this.gameStatus !== 'playing');
        if (awaitingName) {
            this.playerNameInput.focus();
        } else {
            (this.gameStatus === 'playing' ? this.continueBtn : this.newGameBtn).focus();
        }
        this.refreshRemote();
    }

    renderResultTitle() {
        const keys = { won: 'won', playing: 'inProgress' };
        this.resultTitle.textContent = t(keys[this.gameStatus]);
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
    }

    // Takes a translation key (or '' to clear) so the text can be re-translated when the language changes.
    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) {
            this.leaderboardStatus.textContent = text;
        }
    }

    // Loads the server leaderboard; on failure the local records stay on screen.
    async refreshRemote() {
        if (!this.remote.enabled) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) {
                return;
            }
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) {
                return;
            }
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
        this.renderBest();
    }

    // Records the won game under the entered name: always locally, and on the server when configured.
    async submitScore(rawName) {
        if (this.gameStatus !== 'won' || this.submitted) {
            return;
        }
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name,
            mode: this.mode,
            moves: this.moves,
            seconds: this.baseSeconds
        };
        if (name !== DEFAULT_PLAYER_NAME) {
            writeStorage('playerName', name);
        }

        this.submitted = true;
        if (result.moves >= 1) {
            this.leaderboard.addEntry(result.name, result.mode, result.moves, result.seconds);
        }
        this.saveGameState();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();
        this.renderBest();

        if (!this.remote.enabled || result.moves < 1) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) {
            this.renderLeaderboard();
            this.renderBest();
        }
    }

    // Best (fewest moves) record for the current mode, or '-'.
    renderBest() {
        const [topEntry] = this.leaderboard.getTopEntries(this.mode, 1);
        this.bestElement.textContent = topEntry ? topEntry.moves : '-';
    }

    renderLeaderboard() {
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();

        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }

        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;

            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;

            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;

            const details = document.createElement('div');
            details.className = 'entry-details';

            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;

            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = `${entry.moves} ${t('movesUnit')}`;

            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = `${dateStr} · ${formatSeconds(entry.seconds)}`;

            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    render() {
        this.vehicleElements.forEach((el, index) => {
            this.positionVehicle(el, this.vehicles[index]);
        });
        this.renderSelection();
        this.updateAssistButtons();
        this.movesElement.textContent = this.moves;
        this.parElement.textContent = this.par === null ? '-' : this.par;
        this.renderTime();
        this.renderBest();
        this.modeButtons.forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.mode === this.mode));
        });

        const status = t('status', this.moves, this.par === null ? '-' : this.par);
        if (this.statusElement.textContent !== status) {
            this.statusElement.textContent = status;
        }
    }

    saveGameState() {
        writeStorage('currentGame', {
            mode: this.mode,
            vehicles: this.vehicles,
            par: this.par,
            moves: this.moves,
            seconds: this.elapsedSeconds(),
            gameStatus: this.gameStatus,
            submitted: this.submitted,
            undoLeft: this.undoLeft,
            hintLeft: this.hintLeft,
            savedAt: new Date().toISOString()
        });
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new RushHourGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
