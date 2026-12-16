const { test, expect } = require('@playwright/test');

// Red car blocked by one vertical car at column 4 (index 3): slide the blocker
// down, then drive the red car out. Par 2.
const simpleGame = overrides => JSON.stringify({
    mode: 'normal',
    vehicles: [
        { row: 2, col: 0, len: 2, dir: 'h' },
        { row: 1, col: 3, len: 2, dir: 'v' }
    ],
    par: 2, moves: 0, seconds: 0, gameStatus: 'playing',
    savedAt: new Date().toISOString(), ...overrides
});

const seed = (page, key, value) =>
    page.addInitScript(([k, v]) => {
        if (!sessionStorage.getItem('seeded')) {
            localStorage.setItem(k, v);
            sessionStorage.setItem('seeded', '1');
        }
    }, [key, value]);

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.RUSHHOUR_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

test('starts a new normal game from the puzzle bank', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.vehicle.red')).toHaveCount(1);
    expect(await page.locator('.vehicle').count()).toBeGreaterThanOrEqual(10);
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('#time')).toHaveText('0:00');
    const par = Number(await page.locator('#par').textContent());
    expect(par).toBeGreaterThanOrEqual(7);
    expect(par).toBeLessThanOrEqual(10);
});

test('hard mode deals a par 14-20 puzzle', async ({ page }) => {
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    const par = Number(await page.locator('#par').textContent());
    expect(par).toBeGreaterThanOrEqual(14);
    expect(par).toBeLessThanOrEqual(20);
    await expect(page.locator('.mode-btn[data-mode="hard"]'))
        .toHaveAttribute('aria-pressed', 'true');
});

test('dragging vehicles out wins and saves a record', async ({ page }) => {
    await seed(page, 'rushhour.currentGame', simpleGame());
    await page.goto('/');
    await expect(page.locator('.vehicle')).toHaveCount(2);

    const board = await page.locator('#board').boundingBox();
    const cell = board.width / 6;
    const drag = async (selector, dx, dy) => {
        const box = await page.locator(selector).boundingBox();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 10 });
        await page.mouse.up();
    };

    // Blocker down two cells, then the red car all the way right.
    await drag('.vehicle[data-index="1"]', 0, cell * 2);
    await expect(page.locator('#moves')).toHaveText('1');
    await drag('.vehicle.red', cell * 4, 0);
    await expect(page.locator('#moves')).toHaveText('2');

    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#finalMoves')).toHaveText('2');
    await page.locator('#playerName').fill('tester');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('.entry-name')).toHaveText('tester');
});

test('tap to select, then tap a destination to slide', async ({ page }) => {
    await seed(page, 'rushhour.currentGame', simpleGame());
    await page.goto('/');

    await page.locator('.vehicle[data-index="1"]').click();
    await expect(page.locator('.vehicle[data-index="1"]')).toHaveClass(/selected/);

    const board = await page.locator('#board').boundingBox();
    const cell = board.width / 6;
    // Tap the empty cell two rows below the blocker (column 4, row 5).
    await page.mouse.click(board.x + cell * 3.5, board.y + cell * 4.5);
    await expect(page.locator('#moves')).toHaveText('1');
});

test('hint highlights a vehicle and undo takes a move back', async ({ page }) => {
    await seed(page, 'rushhour.currentGame', simpleGame());
    await page.goto('/');

    await expect(page.locator('#undoBtn')).toBeDisabled();
    await page.locator('#hintBtn').click();
    await expect(page.locator('.vehicle.hint')).toHaveCount(1);
    await expect(page.locator('#hintCount')).toHaveText('2');

    const board = await page.locator('#board').boundingBox();
    const cell = board.width / 6;
    const box = await page.locator('.vehicle[data-index="1"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + cell * 2, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('#moves')).toHaveText('1');

    await page.locator('#undoBtn').click();
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('#undoCount')).toHaveText('2');
});

test('how to play explains the one-slide-one-move rule, language toggles', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('counts as one move');
    await page.locator('#howToPlayClose').click();

    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('.stat-label').first()).toHaveText('이동');
});
