import { state, levelsData, loadLevel, findNode, checkCollisions } from "./state.js";
import { updateHUD, drawCanvas, formatTime } from "./render.js";

const SAVE_KEY = "trainSimSave";
const BOARD_KEY = "trainSimBoard";

const screens = document.querySelectorAll(".screen");
const canvas = document.querySelector("#game-canvas");
const ctx = canvas.getContext("2d");
const modal = document.querySelector("#custom-modal");
const modalTitle = document.querySelector("#modal-title");
const modalMessage = document.querySelector("#modal-message");
const pauseButton = document.querySelector("#btn-pause");

const guestView = document.querySelector("#auth-guest-view");
const userView = document.querySelector("#auth-user-view");
const loggedUserName = document.querySelector("#logged-user-name");
const playerNameInput = document.querySelector("#player-name");

let authenticatedUser = null;
let lastTime = 0;
let animationFrameId = 0;

function switchScreen(screenId) {
    for (const screen of screens) {
        screen.classList.remove("active");
    }
    document.querySelector(`#${screenId}`).classList.add("active");
}

function showModal(title, message) {
    modalTitle.textContent = title;
    modalMessage.textContent = message;
    modal.classList.remove("hidden");
}

function updatePauseButton() {
    pauseButton.textContent = state.isRunning ? "Szünet" : "Folytatás";
}

function updateAuthUI() {
    if (authenticatedUser) {
        guestView.classList.add("hidden");
        userView.classList.remove("hidden");
        loggedUserName.textContent = authenticatedUser;
        playerNameInput.value = authenticatedUser;
        playerNameInput.readOnly = true;
    } else {
        guestView.classList.remove("hidden");
        userView.classList.add("hidden");
        loggedUserName.textContent = "";
        playerNameInput.readOnly = false;
    }
}

async function apiRequest(url, options = {}) {
    const config = {
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    };

    const response = await fetch(url, config);
    let data = {};
    try {
        data = await response.json();
    } catch (error) {
        data = {};
    }

    if (!response.ok) {
        const err = new Error(data.hiba || `Szerverhiba (${response.status})`);
        err.status = response.status;
        throw err;
    }
    return data;
}

async function checkSession() {
    try {
        const data = await apiRequest("./api/session.php", { method: "GET" });
        authenticatedUser = data.belepett ? data.diszpecser : null;
    } catch (error) {
        authenticatedUser = null;
    }
    updateAuthUI();
}

function startLoop() {
    cancelAnimationFrame(animationFrameId);
    lastTime = performance.now();
    animationFrameId = requestAnimationFrame(gameLoop);
}

function startLevel(levelId) {
    try {
        loadLevel(levelId);
    } catch (error) {
        showModal("Hiba", error.message);
        return false;
    }
    updatePauseButton();
    return true;
}

function readLocalBoard() {
    try {
        return JSON.parse(localStorage.getItem(BOARD_KEY)) || {};
    } catch (error) {
        return {};
    }
}

function saveLocalResult(entry) {
    const board = readLocalBoard();
    const list = board[state.level] || [];
    list.push(entry);
    list.sort((a, b) => a.errors - b.errors || a.time - b.time);
    board[state.level] = list.slice(0, 10);

    try {
        localStorage.setItem(BOARD_KEY, JSON.stringify(board));
    } catch (error) {
        // Helyi tárhely hiba elnyelése
    }
}

async function submitScoreboardResult() {
    const entry = {
        level: Number(state.level),
        name: state.player,
        time: Math.floor(state.timeElapsed),
        errors: state.errors,
        date: new Date().toLocaleDateString("hu-HU")
    };

    saveLocalResult(entry);

    if (!authenticatedUser) {
        return "Helyi ranglistára mentve (szerveroldali ranglistához jelentkezz be).";
    }

    try {
        await apiRequest("./api/scoreboard.php", {
            method: "POST",
            body: JSON.stringify({
                level: entry.level,
                time: entry.time,
                errors: entry.errors
            })
        });
        return "Eredmény rögzítve a szerveroldali és helyi dicsőséglistán!";
    } catch (error) {
        return `Helyi mentés kész, szerveroldali mentés sikertelen: ${error.message}`;
    }
}

function changeSwitch(node) {
    const directions = state.edges.filter(e => e.from === node.id).map(e => e.direction);
    const index = directions.indexOf(node.activeTarget);
    node.activeTarget = directions[(index + 1) % directions.length];
}

// --- Hitelesítési események ---
document.querySelector("#btn-register").addEventListener("click", async () => {
    const username = document.querySelector("#auth-username").value.trim();
    const password = document.querySelector("#auth-password").value;

    try {
        const data = await apiRequest("./api/register.php", {
            method: "POST",
            body: JSON.stringify({ username, password })
        });
        authenticatedUser = data.diszpecser;
        document.querySelector("#auth-password").value = "";
        updateAuthUI();
        showModal("Sikeres regisztráció", `Üdvözlünk a szolgálatban, ${authenticatedUser}!`);
    } catch (error) {
        showModal("Regisztrációs hiba", error.message);
    }
});

document.querySelector("#btn-login").addEventListener("click", async () => {
    const username = document.querySelector("#auth-username").value.trim();
    const password = document.querySelector("#auth-password").value;

    try {
        const data = await apiRequest("./api/login.php", {
            method: "POST",
            body: JSON.stringify({ username, password })
        });
        authenticatedUser = data.diszpecser;
        document.querySelector("#auth-password").value = "";
        updateAuthUI();
        showModal("Sikeres belépés", `Bejelentkezve mint ${authenticatedUser}.`);
    } catch (error) {
        showModal("Bejelentkezési hiba", error.message);
    }
});

document.querySelector("#btn-logout").addEventListener("click", async () => {
    try {
        await apiRequest("./api/logout.php", { method: "POST" });
    } catch (error) {
        // Munkamenet bontása kliensoldalon is
    }
    authenticatedUser = null;
    playerNameInput.value = "";
    updateAuthUI();
    showModal("Kijelentkezve", "A munkamenet sikeresen lezárva.");
});

// --- Főmenü és játékvezérlés ---
document.querySelector("#btn-modal-ok").addEventListener("click", () => {
    modal.classList.add("hidden");
});

document.querySelector("#btn-start").addEventListener("click", () => {
    const name = authenticatedUser || playerNameInput.value.trim();
    if (!name) {
        showModal("Hiba", "Kérlek, jelentkezz be vagy add meg a diszpécserneved!");
        return;
    }

    state.player = name;
    if (startLevel(document.querySelector("#level-select").value)) {
        switchScreen("game-screen");
        startLoop();
    }
});

document.querySelector("#btn-leaderboard").addEventListener("click", async () => {
    const levelId = document.querySelector("#level-select").value;
    let list = [];
    let sourceLabel = "Szerveroldali ranglista";

    try {
        const data = await apiRequest(`./api/scoreboard.php?level=${encodeURIComponent(levelId)}`, {
            method: "GET"
        });
        list = data.results || [];
    } catch (error) {
        list = readLocalBoard()[levelId] || [];
        sourceLabel = "Helyi ranglista (offline tartalék)";
    }

    let text = "Ezen a pályán még nincs eredmény.";
    if (list.length > 0) {
        text = list
            .map((r, i) => `${i + 1}. ${r.name} – ${formatTime(r.time)} – ${r.errors} hiba – ${r.date}`)
            .join("\n");
    }
    showModal(`${sourceLabel} – ${levelsData[levelId].name}`, text);
});

pauseButton.addEventListener("click", () => {
    if (state.isGameOver) {
        return;
    }
    state.isRunning = !state.isRunning;
    updatePauseButton();
});

document.querySelector("#btn-reset").addEventListener("click", () => {
    startLevel(state.level);
});

document.querySelector("#btn-exit").addEventListener("click", () => {
    cancelAnimationFrame(animationFrameId);
    switchScreen("main-menu");
});

document.querySelector("#btn-save").addEventListener("click", async () => {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (error) {
        // Helyi tárhely hiba
    }

    if (!authenticatedUser) {
        showModal("Helyi mentés", "A játékállás elmentve a böngészőbe (szervermentéshez jelentkezz be).");
        return;
    }

    try {
        const res = await apiRequest("./api/state.php", {
            method: "POST",
            body: JSON.stringify({ state })
        });
        showModal("Sikeres mentés", res.uzenet || "A játékállás elmentve a szerverre és helyben is.");
    } catch (error) {
        showModal("Mentési figyelmeztetés", `Helyben mentve, de a szerverhiba miatt nem szinkronizált: ${error.message}`);
    }
});

document.querySelector("#btn-load").addEventListener("click", async () => {
    let loadedState = null;

    if (authenticatedUser) {
        try {
            const res = await apiRequest("./api/state.php", { method: "GET" });
            if (res.state && res.state.nodes) {
                loadedState = res.state;
                localStorage.setItem(SAVE_KEY, JSON.stringify(loadedState));
            }
        } catch (error) {
            if (error.status !== 404) {
                showModal("Betöltési hiba", error.message);
                return;
            }
        }
    }

    if (!loadedState) {
        try {
            const localSaved = JSON.parse(localStorage.getItem(SAVE_KEY));
            if (localSaved && localSaved.nodes) {
                loadedState = localSaved;
            }
        } catch (error) {
            showModal("Hiba", "A mentett játékállás sérült.");
            return;
        }
    }

    if (!loadedState) {
        showModal("Hiba", "Nincs elmentett játékállás.");
        return;
    }

    Object.assign(state, loadedState);
    if (authenticatedUser) {
        state.player = authenticatedUser;
    }

    updatePauseButton();
    switchScreen("game-screen");
    startLoop();
});

// --- Canvas interakciók ---
canvas.addEventListener("contextmenu", e => e.preventDefault());

canvas.addEventListener("mousedown", e => {
    if (!state.isRunning || state.isGameOver) {
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;

    if (e.button === 0) {
        const node = state.nodes.find(n => Math.hypot(n.x - x, n.y - y) < 25);
        if (node && node.type === "signal") {
            node.state = node.state === "green" ? "red" : "green";
        } else if (node && node.type === "switch") {
            changeSwitch(node);
        }
    } else if (e.button === 2) {
        const train = state.trains.find(t => t.isSpawned && !t.isFinished && !t.isCrashed
            && Math.hypot(t.x - x, t.y - y) < 30);
        if (train) {
            train.isBraking = !train.isBraking;
        }
    }
});

function triggerGameOver(reason) {
    state.isGameOver = true;
    state.isRunning = false;
    showModal("Game Over", reason);
}

async function checkWinCondition() {
    if (state.score + state.errors === state.totalTrains) {
        state.isGameOver = true;
        state.isRunning = false;
        const syncMsg = await submitScoreboardResult();
        showModal(
            "Pálya teljesítve!",
            `Célba ért: ${state.score}, Hibák: ${state.errors}, Idő: ${formatTime(state.timeElapsed)}\n${syncMsg}`
        );
    }
}

function updateTrain(train, deltaTime) {
    if (!train.isSpawned && state.timeElapsed >= train.spawnTime) {
        const startNode = findNode(train.currentNode);
        train.isSpawned = true;
        train.x = startNode.x;
        train.y = startNode.y;
    }

    if (!train.isSpawned || train.isFinished || train.isCrashed) {
        return;
    }

    train.isWaiting = false;
    if (train.isBraking) {
        return;
    }

    const from = findNode(train.currentNode);
    const to = findNode(train.targetNode);

    if (to.type === "signal" && to.state === "red" && train.progress >= 0.95) {
        train.isWaiting = true;
        return;
    }

    const length = Math.hypot(to.x - from.x, to.y - from.y);
    train.progress += (train.speed * deltaTime * 20) / length;

    if (train.progress < 1) {
        train.x = from.x + (to.x - from.x) * train.progress;
        train.y = from.y + (to.y - from.y) * train.progress;
        return;
    }

    train.progress = 0;
    train.currentNode = to.id;
    train.x = to.x;
    train.y = to.y;

    if (to.type === "station") {
        train.isFinished = true;
        if (train.color === to.color) {
            state.score++;
        } else {
            state.errors++;
        }
        checkWinCondition();
        return;
    }

    const nextEdge = to.type === "switch"
        ? state.edges.find(e => e.from === to.id && e.direction === to.activeTarget)
        : state.edges.find(e => e.from === to.id);

    if (nextEdge) {
        train.targetNode = nextEdge.to;
    } else {
        train.isCrashed = true;
        state.errors++;
        triggerGameOver("Kisiklás! Egy vonat nyitott vágányvégre futott.");
    }
}

function updateLogic(deltaTime) {
    if (!state.isRunning || state.isGameOver) {
        return;
    }

    state.timeElapsed += deltaTime;

    for (const train of state.trains) {
        updateTrain(train, deltaTime);
    }

    if (!state.isGameOver && checkCollisions()) {
        triggerGameOver("Katasztrófa! Két vonat összeütközött.");
    }
}

function gameLoop(timestamp) {
    try {
        const deltaTime = Math.max(0, Math.min((timestamp - lastTime) / 1000, 0.1));
        lastTime = timestamp;

        updateLogic(deltaTime);
        updateHUD(state);
        drawCanvas(ctx, state);

        animationFrameId = requestAnimationFrame(gameLoop);
    } catch (error) {
        state.isRunning = false;
        showModal("Hiba", "Váratlan hiba történt: " + error.message);
    }
}

// Alkalmazás inicializálása: aktív PHP munkamenet ellenőrzése
checkSession();