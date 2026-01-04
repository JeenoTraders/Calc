// Popup Script for Periscope Bot Extension

document.addEventListener("DOMContentLoaded", () => {
    const folderInput = document.getElementById("folderName");
    const daysInput = document.getElementById("days");
    const singleShotBtn = document.getElementById("singleShotBtn");
    const singleShotSpoilerBtn = document.getElementById("singleShotSpoilerBtn");
    const eodMorningBtn = document.getElementById("eodMorningBtn");
    const fullDayReplayBtn = document.getElementById("fullDayReplayBtn");
    const statusDiv = document.getElementById("status");

    // Load saved settings
    chrome.storage.local.get(["folderName", "backtestDays"], (result) => {
        if (result.folderName) folderInput.value = result.folderName;
        if (result.backtestDays) daysInput.value = result.backtestDays;
    });

    // Save settings on change
    folderInput.addEventListener("change", () => {
        chrome.storage.local.set({ folderName: folderInput.value });
    });
    daysInput.addEventListener("change", () => {
        chrome.storage.local.set({ backtestDays: parseInt(daysInput.value) });
    });

    // Helper: Get Active Tab
    async function getActiveTab() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        return tab;
    }

    // Helper: Get Selected Greeks from checkboxes
    function getSelectedGreeks() {
        const checkboxes = document.querySelectorAll('.greek-checkboxes input[type="checkbox"]:checked');
        return Array.from(checkboxes).map(cb => cb.value);
    }

    // 📸 Single Shot (captures all selected Greeks)
    singleShotBtn.addEventListener("click", async () => {
        const greeks = getSelectedGreeks();
        if (greeks.length === 0) {
            statusDiv.textContent = "Please select at least one Greek!";
            return;
        }
        statusDiv.textContent = `Capturing ${greeks.join(", ")}...`;
        const tab = await getActiveTab();
        chrome.runtime.sendMessage({
            action: "SINGLE_SHOT",
            tabId: tab.id,
            folderName: folderInput.value,
            greeks: greeks  // Pass array of selected Greeks
        }, (response) => {
            statusDiv.textContent = response?.status || "Sent";
        });
    });

    // 🙈 Anti-Spoiler Shot (Multi-Day, uses your time selection)
    singleShotSpoilerBtn.addEventListener("click", async () => {
        const days = parseInt(daysInput.value) || 1;
        const greeks = getSelectedGreeks(); // Get selected Greeks
        statusDiv.textContent = `Starting Anti-Spoiler for ${days} day(s)...`;
        const tab = await getActiveTab();
        chrome.runtime.sendMessage({
            action: "SINGLE_SHOT_SPOILER",
            tabId: tab.id,
            folderName: folderInput.value,
            daysToCapture: days,
            greeks: greeks // Pass Greeks
        }, (response) => {
            statusDiv.textContent = response?.status || "Sent";
        });
    });

    // 📊 EOD + Morning (Multi-Day, 2 shots/day)
    eodMorningBtn.addEventListener("click", async () => {
        const days = parseInt(daysInput.value) || 1;
        const greeks = getSelectedGreeks(); // Get selected Greeks
        statusDiv.textContent = `Starting EOD + Morning for ${days} day(s)...`;
        const tab = await getActiveTab();
        chrome.runtime.sendMessage({
            action: "START_BACKTEST",
            tabId: tab.id,
            folderName: folderInput.value,
            daysToCapture: days,
            greeks: greeks // Pass Greeks
        }, (response) => {
            statusDiv.textContent = response?.status || "Sent";
        });
    });

    // 🎬 Full Day Replay (Multi-Day, every 10 min)
    fullDayReplayBtn.addEventListener("click", async () => {
        const days = parseInt(daysInput.value) || 1;
        const greeks = getSelectedGreeks(); // Get selected Greeks
        statusDiv.textContent = `Starting Full Day Replay for ${days} day(s)...`;
        const tab = await getActiveTab();
        chrome.runtime.sendMessage({
            action: "FULL_DAY_REPLAY",
            tabId: tab.id,
            folderName: folderInput.value,
            daysToCapture: days,
            greeks: greeks // Pass Greeks
        }, (response) => {
            statusDiv.textContent = response?.status || "Sent";
        });
    });

    // 🛑 Stop Button
    const stopBtn = document.getElementById("stopBtn");
    stopBtn.addEventListener("click", async () => {
        statusDiv.textContent = "Stopping...";
        chrome.runtime.sendMessage({
            action: "STOP_LOOP"
        }, (response) => {
            statusDiv.textContent = response?.status || "Stopped";
        });
    });
});
