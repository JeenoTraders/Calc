// Background Service Worker

let currentState = {
    msg: null,
    dayCount: 0,
    totalDays: 0,
    tabId: null,
    folderName: "Gex_Strategy",
    mode: "BACKTEST", // "BACKTEST" or "SPOILER_LOOP"
    greeks: ["Gamma"], // Default
    stopRequested: false // 🛑 Flag to cancel running loops
};

// ═══════════════════════════════════════════════════════════════
// HELPER: Capture Sequence for List of Greeks (Optimized)
// ═══════════════════════════════════════════════════════════════
async function captureAllGreeks(tabId, greeks, folderName, filenamePrefix) {
    if (!greeks || greeks.length === 0) greeks = ["Gamma"];

    // OPTIMIZATION: Sort "Gamma" to front to hit "Already Selected" check
    greeks.sort((a, b) => {
        if (a === "Gamma") return -1;
        if (b === "Gamma") return 1;
        return 0;
    });

    console.log(`🔄 Processing Greeks: ${greeks.join(", ")}`);

    for (let i = 0; i < greeks.length; i++) {
        // 🛑 CHECK STOP FLAG AT EACH GREEK
        if (currentState.stopRequested) {
            console.log("🛑 Stop requested during Greek loop. Aborting...");
            return false; // Signal that we stopped early
        }

        const greek = greeks[i];
        console.log(`   🔸 [${i + 1}/${greeks.length}] Switching to: ${greek}`);

        // Switch Greek
        const selectResult = await sendMessage(tabId, "SELECT_GREEK", { greek: greek });
        console.log(`   Result:`, selectResult);

        await sleep(1500); // Wait for chart to re-render

        // 🛡️ RE-APPLY ANTI-SPOILER (Chart redraws after Greek change!)
        console.log(`   🛡️ Re-applying anti-spoiler...`);
        await sendMessage(tabId, "APPLY_SPOILER_LOGIC");
        await sleep(300);

        // 🎯 SHOW TOOLTIP on last visible candle
        console.log(`   🎯 Triggering tooltip...`);
        await sendMessage(tabId, "SHOW_TOOLTIP");
        await sleep(400); // Let tooltip render

        // Construct Filename: Prefix_Greek_Timestamp
        const suffix = `${filenamePrefix}_${greek}`;

        // Capture
        await captureAndSave(tabId, suffix, folderName);
        console.log(`   ✅ Captured ${greek}`);

        // Small delay
        if (i < greeks.length - 1) {
            await sleep(1000);
        }
    }
    return true; // Completed normally
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "STOP_LOOP") {
        // 🛑 STOP: Cancel any running loop
        currentState.stopRequested = true;
        console.log("🛑 Stop requested by user!");
        sendResponse({ status: "Stopping..." });
    } else if (request.action === "SINGLE_SHOT") {
        const tabId = request.tabId;
        const folderName = request.folderName || "Gex_Strategy";
        const greeks = request.greeks || ["Gamma"];

        console.log(`📸 Single Shot for Greeks: ${greeks.join(", ")}`);

        (async () => {
            try {
                // Ensure content script
                await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ['content.js'] });

                // Use Helper
                await captureAllGreeks(tabId, greeks, folderName, "SingleShot");

                console.log("✅ Multi-Greek capture complete!");
            } catch (e) {
                console.error("❌ Multi-Greek capture error:", e);
            }
        })();

        sendResponse({ status: `Capturing ${greeks.length} Greek(s)` });
    } else if (request.action === "START_BACKTEST") {
        currentState.tabId = request.tabId;
        currentState.totalDays = request.daysToCapture;
        currentState.folderName = request.folderName || "Gex_Strategy";
        currentState.greeks = request.greeks || ["Gamma"];
        currentState.dayCount = 1;
        currentState.stopRequested = false; // Reset stop flag

        chrome.scripting.executeScript({ target: { tabId: currentState.tabId }, files: ['content.js'] }, () => {
            if (chrome.runtime.lastError) console.error("Script injection failed:", chrome.runtime.lastError);
            chrome.tabs.sendMessage(currentState.tabId, { action: "PING" }, (resp) => {
                console.log(`🚀 Starting Backtest for ${currentState.totalDays} days. Greeks: ${currentState.greeks.join(",")}`);
                processDay();
            });
        });

        sendResponse({ status: "Started" });
    } else if (request.action === "SINGLE_SHOT_SPOILER") {
        currentState.tabId = request.tabId;
        currentState.totalDays = request.daysToCapture || 1;
        currentState.folderName = request.folderName || "Gex_Strategy";
        currentState.greeks = request.greeks || ["Gamma"];
        currentState.dayCount = 1;
        currentState.mode = "SPOILER_LOOP";
        currentState.stopRequested = false; // Reset stop flag

        chrome.scripting.executeScript({ target: { tabId: currentState.tabId }, files: ['content.js'] }, () => {
            if (chrome.runtime.lastError) console.error("Script injection failed:", chrome.runtime.lastError);
            chrome.tabs.sendMessage(currentState.tabId, { action: "PING" }, (resp) => {
                console.log(`🚀 Starting Spoiler Loop. Greeks: ${currentState.greeks.join(",")}`);
                processSpoilerLoop();
            });
        });
        sendResponse({ status: "Started Spoiler Loop" });
    } else if (request.action === "FULL_DAY_REPLAY") {
        currentState.tabId = request.tabId;
        currentState.totalDays = request.daysToCapture || 1;
        currentState.folderName = request.folderName || "Gex_Strategy";
        currentState.greeks = request.greeks || ["Gamma"];
        currentState.dayCount = 1;
        currentState.timeframeStep = 0;
        currentState.mode = "DAY_REPLAY";
        currentState.stopRequested = false; // Reset stop flag

        chrome.scripting.executeScript({ target: { tabId: currentState.tabId }, files: ['content.js'] }, () => {
            if (chrome.runtime.lastError) console.error("Script injection failed:", chrome.runtime.lastError);
            chrome.tabs.sendMessage(currentState.tabId, { action: "PING" }, (resp) => {
                console.log(`🚀 Starting Replay. Greeks: ${currentState.greeks.join(",")}`);
                processDayReplay();
            });
        });
        sendResponse({ status: "Started Full Day Replay" });
    }
    return true;
});

async function processDay() {
    // 🛑 Check for stop request
    if (currentState.stopRequested) {
        console.log("🛑 Loop stopped by user.");
        return;
    }

    if (currentState.dayCount > currentState.totalDays) {
        console.log("✅ Backtest Complete!");
        return;
    }

    const tabId = currentState.tabId;
    console.log(`📅 Processing Day ${currentState.dayCount}/${currentState.totalDays}`);

    try {
        // 📅 FIRST DAY: Stay on current chart position, only sync expiry
        // SUBSEQUENT DAYS: Navigate to previous day
        if (currentState.dayCount === 1) {
            console.log("   📅 Day 1: Starting from current chart position...");
            await sendMessage(tabId, "SYNC_EXPIRY");
            await sleep(1500);
        } else {
            // Navigate to Previous Day
            await sendMessage(tabId, "NAVIGATE_PREV");
            await sleep(4000); // Wait for load

            // 🟢 SYNC EXPIRY (Important: Match Expiry to New Date)
            await sendMessage(tabId, "SYNC_EXPIRY");
            await sleep(1500);
        }

        // ═══════════════════════════════════════════
        // SCREENSHOT 1: END OF DAY (Full day view)
        // ═══════════════════════════════════════════

        // Show tooltip (Last candle - visible)
        await sendMessage(tabId, "SHOW_TOOLTIP");
        await sleep(1000);

        // Get Chart Date for filenames
        const dateResp = await sendMessage(tabId, "GET_CHART_DATE");
        const chartDate = (dateResp && dateResp.date) ? dateResp.date : "unknown";

        // Capture EOD (Loop Greeks)
        await captureAllGreeks(tabId, currentState.greeks, currentState.folderName, `${chartDate}_EOD`);

        // ═══════════════════════════════════════════
        // SCREENSHOT 2: 10:00 AM (Anti-spoiler view)
        // ═══════════════════════════════════════════

        // Click 10:00 AM
        await sendMessage(tabId, "CLICK_10AM");
        await sleep(2000);

        // Apply Anti-Spoiler
        await sendMessage(tabId, "APPLY_SPOILER_LOGIC");

        // Show tooltip (Last visible candle)
        await sendMessage(tabId, "SHOW_TOOLTIP");
        await sleep(1000);

        // Capture Morning (Loop Greeks)
        await captureAllGreeks(tabId, currentState.greeks, currentState.folderName, `${chartDate}_1000_Morning`);

        // Reset
        await sendMessage(tabId, "RESET");
        await sleep(1000);

        // Next Iteration
        currentState.dayCount++;
        processDay();

    } catch (e) {
        console.error("❌ Error during processing:", e);
    }
}

async function captureAndSave(tabId, filenamePrefix, folderName = "Gex_Strategy") {
    // 1. Capture Visible Tab directly (full tab screenshot)
    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: "png" });

    // 2. Request cropped image from content script
    const response = await sendMessage(tabId, "GET_CROP_IMAGE", { dataUrl: dataUrl });

    // 3. Create short capture timestamp: T<HHMMSS>
    const now = new Date();
    const captureTime = 'T' +
        String(now.getHours()).padStart(2, '0') +
        String(now.getMinutes()).padStart(2, '0') +
        String(now.getSeconds()).padStart(2, '0');

    // 4. Folder path handling
    const cleanFolder = folderName.replace(/[^a-zA-Z0-9_-]/g, ""); // Sanitize
    const filename = `${cleanFolder}/${filenamePrefix}_${captureTime}.png`;

    // 5. Download logic
    let downloadUrl = dataUrl; // Fallback to full screenshot
    if (response && response.status === "Success" && response.dataUrl) {
        // console.log("✂️ Cropping successful...");
        downloadUrl = response.dataUrl;
    }

    // Use chrome.downloads to ensure subfolders work
    chrome.downloads.download({
        url: downloadUrl,
        filename: filename,
        conflictAction: 'uniquify',
        saveAs: false
    });
    console.log(`💾 Queued: ${filename}`);
}

function sendMessage(tabId, action, data = {}) {
    return new Promise((resolve) => {
        chrome.tabs.sendMessage(tabId, { action: action, ...data }, (response) => {
            if (chrome.runtime.lastError) resolve(null);
            else resolve(response);
        });
    });
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function processSpoilerLoop() {
    // 🛑 Check for stop request
    if (currentState.stopRequested) {
        console.log("🛑 Loop stopped by user.");
        return;
    }

    if (currentState.dayCount > currentState.totalDays) {
        console.log("✅ Spoiler Loop Complete!");
        return;
    }

    const tabId = currentState.tabId;
    console.log(`🙈 Spoiler Loop: Day ${currentState.dayCount}/${currentState.totalDays}`);

    try {
        // 0. Determine Target Time (First Iteration Only)
        if (currentState.dayCount === 1) {
            const resp = await sendMessage(tabId, "GET_SELECTED_TIME");
            currentState.selectedTime = (resp && resp.time) ? resp.time : "10:00 AM";
            console.log("🔒 Locked Dynamic Time:", currentState.selectedTime);
        }

        // 1. Click Target Time
        await sendMessage(tabId, "CLICK_TIME", { time: currentState.selectedTime });
        await sleep(1500);

        // 2. Apply Anti-Spoiler Logic
        await sendMessage(tabId, "APPLY_SPOILER_LOGIC");

        // 3. Show Tooltip
        await sendMessage(tabId, "SHOW_TOOLTIP");
        await sleep(1000);

        // 4. Get Chart Date
        const dateResp = await sendMessage(tabId, "GET_CHART_DATE");
        const chartDate = (dateResp && dateResp.date) ? dateResp.date : "unknown";

        let chartTime = "1000";
        const timeMatch = currentState.selectedTime.match(/(\d{1,2}):(\d{2})/);
        if (timeMatch) chartTime = String(timeMatch[1]).padStart(2, '0') + timeMatch[2];

        // 5. Loop Capture (All Greeks)
        await captureAllGreeks(tabId, currentState.greeks, currentState.folderName, `${chartDate}_${chartTime}_AntiSpoiler`);

        // 6. Reset View
        await sendMessage(tabId, "RESET");
        await sleep(500);

        // 7. Navigate Previous (if more days needed)
        if (currentState.dayCount < currentState.totalDays) {
            await sendMessage(tabId, "NAVIGATE_PREV");
            await sleep(4000); // Wait for load

            // 🟢 SYNC EXPIRY
            await sendMessage(tabId, "SYNC_EXPIRY");
            await sleep(1500);
        }

        currentState.dayCount++;
        processSpoilerLoop();

    } catch (e) {
        console.error("❌ Error in Spoiler Loop:", e);
    }
}

async function processDayReplay() {
    // 🛑 Check for stop request
    if (currentState.stopRequested) {
        console.log("🛑 Loop stopped by user.");
        return;
    }

    if (currentState.dayCount > currentState.totalDays) {
        console.log("✅ Full Day Replay Complete!");
        return;
    }

    const tabId = currentState.tabId;
    const MAX_STEPS = 45;

    console.log(`🎬 Day Replay: Day ${currentState.dayCount}/${currentState.totalDays}, Step ${currentState.timeframeStep}`);

    try {
        // 📅 FIRST ITERATION: Only sync expiry (don't auto-navigate - start from current chart position)
        if (currentState.dayCount === 1 && currentState.timeframeStep === 0) {
            console.log("   📅 Syncing expiry for first-time setup...");
            await sendMessage(tabId, "SYNC_EXPIRY");
            await sleep(1500);
        }

        // Check if we've reached the end of day (9:30 AM)
        const tfResp = await sendMessage(tabId, "GET_TIMEFRAME");
        if (tfResp && tfResp.timeframe && (tfResp.timeframe.includes("9:30") || tfResp.timeframe.includes("09:30"))) {
            await finishDayAndContinue();
            return;
        }

        if (currentState.timeframeStep >= MAX_STEPS) {
            await finishDayAndContinue();
            return;
        }

        // Apply anti-spoiler and show tooltip
        await sendMessage(tabId, "APPLY_SPOILER_LOGIC");
        await sendMessage(tabId, "SHOW_TOOLTIP");
        await sleep(800);

        // Get chart info
        const dateResp = await sendMessage(tabId, "GET_CHART_DATE");
        const chartDate = (dateResp && dateResp.date) ? dateResp.date : "unknown";

        let chartTime = "0000";
        if (tfResp && tfResp.timeframe) {
            const match = tfResp.timeframe.match(/(\d{1,2}):(\d{2})/);
            if (match) chartTime = String(match[1]).padStart(2, '0') + match[2];
        }

        // 🔄 CAPTURE ALL SELECTED GREEKS (uses built-in anti-spoiler + tooltip)
        const filenamePrefix = `${chartDate}_${chartTime}_Replay`;
        await captureAllGreeks(tabId, currentState.greeks, currentState.folderName, filenamePrefix);

        await sendMessage(tabId, "RESET");
        await sleep(300);

        // Navigate to previous timeframe
        const clickResp = await sendMessage(tabId, "CLICK_PREV_TIMEFRAME");
        if (!clickResp || !clickResp.success) {
            await finishDayAndContinue();
            return;
        }
        await sleep(1500);

        currentState.timeframeStep++;
        processDayReplay();

    } catch (e) {
        console.error("❌ Error in Day Replay:", e);
    }
}

async function finishDayAndContinue() {
    const tabId = currentState.tabId;
    if (currentState.dayCount < currentState.totalDays) {
        await sendMessage(tabId, "NAVIGATE_PREV");
        await sleep(4000);

        // 🟢 SYNC EXPIRY
        await sendMessage(tabId, "SYNC_EXPIRY");
        await sleep(1500);
    }
    currentState.dayCount++;
    currentState.timeframeStep = 0;
    processDayReplay();
}
