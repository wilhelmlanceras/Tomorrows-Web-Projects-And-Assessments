const timerElem = document.getElementById("timer");
const statusElem = document.getElementById("status");
const notifyElem = document.getElementById("notifyMsg");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const minutesInput = document.getElementById("minutes");

let wakeLock = null;
let userWantsLock = false;
let countdownId = null;
let endTime = 0;

try {
    const saved = localStorage.getItem("studyMinutes");
    if (saved) { minutesInput.value = saved; }
} catch (e) { }

function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
}
timerElem.textContent = formatTime(Number(minutesInput.value) * 60);
minutesInput.addEventListener("input", () => {
    if (!countdownId) { timerElem.textContent = formatTime((Number(minutesInput.value) || 1) * 60); }
});

function showState(running, message) {
    startBtn.disabled = running;
    stopBtn.disabled = !running;
    minutesInput.disabled = running;
    statusElem.textContent = message;
}

async function requestWakeLock() {
    try {
        wakeLock = await navigator.wakeLock.request("screen");
        statusElem.textContent = "Wake lock is active. Your screen will stay on.";
        wakeLock.addEventListener("release", () => {
            if (userWantsLock) {
                statusElem.textContent = "Wake lock released. It returns when this page is visible again.";
            }
        });
    } catch (err) {
        statusElem.textContent = "Could not keep the screen awake: " + err.name + ". " + err.message;
    }
}

async function releaseWakeLock() {
    userWantsLock = false;
    if (wakeLock) {
        try { await wakeLock.release(); } catch (e) { }
        wakeLock = null;
    }
}

document.addEventListener("visibilitychange", () => {
    if (userWantsLock && document.visibilityState === "visible") { requestWakeLock(); }
});

async function askNotifyPermission() {
    if (!("Notification" in window)) { return "unsupported"; }
    try {
        return await Notification.requestPermission();
    } catch (e) {
        return "default";
    }
}

function describePermission(p) {
    if (p === "granted") { notifyElem.className = "line"; notifyElem.textContent = "Notifications are on."; }
    else if (p === "unsupported") { notifyElem.className = "line warn"; notifyElem.textContent = "Notifications are not supported here. A message will show on this page instead."; }
    else { notifyElem.className = "line warn"; notifyElem.textContent = "Notifications are blocked. A message will show on this page instead."; }
}

function notifyDone() {
    if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Time is up! Take a break.");
    } else {
        statusElem.textContent = "Time is up! (Notifications are blocked.)";
    }
}

function startCountdown(seconds) {
    clearInterval(countdownId);
    endTime = Date.now() + seconds * 1000;
    timerElem.textContent = formatTime(seconds);
    countdownId = setInterval(() => {
        const left = Math.max(0, Math.round((endTime - Date.now()) / 1000));
        timerElem.textContent = formatTime(left);
        if (left <= 0) { finishSession(); }
    }, 250);
}

async function finishSession() {
    clearInterval(countdownId);
    countdownId = null;
    await releaseWakeLock();
    showState(false, "Time is up! Wake lock released.");
    notifyDone();
}

async function stopSession() {
    clearInterval(countdownId);
    countdownId = null;
    await releaseWakeLock();
    timerElem.textContent = formatTime((Number(minutesInput.value) || 1) * 60);
    showState(false, "Timer stopped. Wake lock is off.");
}

let lockSupported = true;
if (!window.isSecureContext) {
    lockSupported = false;
    statusElem.textContent = "This page needs https or localhost. Run a local server.";
} else if (!("wakeLock" in navigator)) {
    lockSupported = false;
    statusElem.textContent = "Wake lock is not supported here. Try a current version of Chrome or Edge.";
}

if ("Notification" in window) {
    describePermission(Notification.permission === "default" ? "default" : Notification.permission);
    if (Notification.permission === "default") { notifyElem.textContent = "Notifications will be requested when you press Start."; notifyElem.className = "line"; }
} else {
    describePermission("unsupported");
}

if (!lockSupported) {
    startBtn.disabled = true;
} else {
    if (!statusElem.textContent) { statusElem.textContent = "Ready. Press Start to begin a session."; }
    startBtn.addEventListener("click", async () => {
        const minutes = Math.min(180, Math.max(1, Number(minutesInput.value) || 1));
        minutesInput.value = minutes;
        try { localStorage.setItem("studyMinutes", String(minutes)); } catch (e) { }

        userWantsLock = true;
        showState(true, "Starting...");
        const permission = await askNotifyPermission();
        describePermission(permission);
        await requestWakeLock();
        startCountdown(minutes * 60);
    });
    stopBtn.addEventListener("click", stopSession);
}