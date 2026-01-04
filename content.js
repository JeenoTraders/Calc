// Periscope Automation Content Script

console.log("🐳 Periscope Bot Content Script Loaded");

// Helper: Sleep function for async delays
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "NAVIGATE_PREV") {
        showToast("Navigate Previous Day");
        navigatePreviousDay();
        sendResponse({ status: "Navigating" });
    } else if (request.action === "CLICK_10AM") {
        showToast("Clicking 10:00 AM");
        clickTime("10:00 AM");
        sendResponse({ status: "Clicked 10AM" });
    } else if (request.action === "CLICK_TIME") {
        const t = request.time || "10:00 AM";
        showToast(`Clicking ${t}`);
        clickTime(t);
        sendResponse({ status: `Clicked ${t}` });
    } else if (request.action === "GET_SELECTED_TIME") {
        const t = getSelectedTime();
        console.log("Found Time:", t);
        sendResponse({ time: t });
    } else if (request.action === "APPLY_SPOILER_LOGIC") {
        showToast("Applying Anti-Spoiler");
        applyAntiSpoiler();
        sendResponse({ status: "Applied" });
    } else if (request.action === "SHOW_TOOLTIP") {
        showTooltip(); // No arguments needed, finds visible candle
        sendResponse({ status: "Tooltip Triggered" });
    } else if (request.action === "RESET") {
        resetVisibility();
        sendResponse({ status: "Reset" });
    } else if (request.action === "GET_CROP_RECT") {
        const rect = getCardRect();
        sendResponse(rect); // Returns {x, y, width, height} relative to viewport
        if (rect) flashCropRect(rect);
    } else if (request.action === "PING") {
        showToast("Bot Connected! 🐳");
        sendResponse({ status: "Pong" });
    } else if (request.action === "SELECT_GREEK") {
        const targetGreek = request.greek || "Gamma";
        console.log(`🛡️ Robust Selection Strategy: ${targetGreek}`);

        (async () => {
            try {
                // Helper: Aggressive Event Dispatch
                const fire = (el) => {
                    if (!el) return;
                    const r = el.getBoundingClientRect();
                    const opts = {
                        bubbles: true, cancelable: true, view: window,
                        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
                    };
                    el.dispatchEvent(new MouseEvent('mousedown', opts));
                    el.dispatchEvent(new MouseEvent('mouseup', opts));
                    el.dispatchEvent(new MouseEvent('click', opts));
                };

                // Helper: Get Current Selected Text
                const getCurrent = () => {
                    const btn = document.querySelector('[data-testid="greek-filter"]');
                    if (!btn) return null;
                    const textSpan = btn.querySelector('span.text-base.font-medium'); // "Gamma", "Vanna", etc.
                    return textSpan ? textSpan.textContent.trim() : null;
                };

                // Helper: Wait for menu to appear (MutationObserver-based)
                const waitForMenu = (timeout = 1500) => {
                    return new Promise((resolve) => {
                        // Immediately check if menu is already open
                        const immediateMenu = findOpenMenu();
                        if (immediateMenu) {
                            resolve(immediateMenu);
                            return;
                        }

                        const observer = new MutationObserver(() => {
                            const menu = findOpenMenu();
                            if (menu) {
                                observer.disconnect();
                                resolve(menu);
                            }
                        });

                        observer.observe(document.body, { childList: true, subtree: true, attributes: true });

                        // Timeout fallback
                        setTimeout(() => {
                            observer.disconnect();
                            resolve(findOpenMenu()); // May be null
                        }, timeout);
                    });
                };

                // Helper: Find open menu container
                const findOpenMenu = () => {
                    // Try Radix UI patterns first (most common for modern React dropdowns)
                    const radixMenu = document.querySelector('[data-radix-popper-content-wrapper]');
                    if (radixMenu && radixMenu.getClientRects().length > 0) return radixMenu;

                    // Try ARIA role patterns
                    const patterns = [
                        '[role="menu"][data-state="open"]',
                        '[role="listbox"][data-state="open"]',
                        '[role="menu"]:not([data-state="closed"])',
                        '[role="listbox"]:not([data-state="closed"])',
                        '[data-state="open"]'
                    ];

                    for (const sel of patterns) {
                        const el = document.querySelector(sel);
                        if (el && el.getClientRects().length > 0) return el;
                    }

                    // Last resort: any visible menu/listbox
                    const allMenus = document.querySelectorAll('[role="menu"], [role="listbox"]');
                    for (const m of allMenus) {
                        if (m.getClientRects().length > 0) return m;
                    }

                    return null;
                };

                // Helper: Find Option scoped to the opened menu (case-insensitive)
                const findOption = (greek) => {
                    const lower = greek.trim().toLowerCase();
                    console.log(`🔍 findOption: Looking for "${lower}"`);

                    // Try to find the open menu
                    const menu = findOpenMenu();
                    const root = menu || document.body;
                    console.log(`   Menu found: ${menu ? (menu.className || menu.tagName) : 'NONE (using body fallback)'}`);

                    // Candidate elements inside the menu (role hints first, then common elements)
                    const candidates = Array.from(root.querySelectorAll(
                        '[role="menuitem"], [role="option"], [role="menuitemradio"], button, li, div, span'
                    ));
                    console.log(`   Candidates: ${candidates.length} elements`);

                    // Visibility test
                    const isVisible = (el) => {
                        try {
                            if (!el) return false;
                            if (el.getClientRects().length === 0) return false;
                            const style = window.getComputedStyle(el);
                            if (style && (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0)) return false;
                            return true;
                        } catch (e) {
                            return false;
                        }
                    };

                    // 1) Exact normalized-text match (highest confidence)
                    for (const el of candidates) {
                        if (!isVisible(el)) continue;
                        const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').toLowerCase();
                        if (txt === lower) {
                            console.log(`   ✅ EXACT match: "${txt}" [${el.tagName}.${el.className}]`);
                            return el;
                        }
                    }

                    // 2) Contains match but prioritize smaller elements (more specific)
                    const containsMatches = [];
                    for (const el of candidates) {
                        if (!isVisible(el)) continue;
                        const txt = (el.textContent || '').toLowerCase();
                        if (txt.includes(lower)) {
                            containsMatches.push({ el, len: txt.length });
                        }
                    }

                    // Sort by text length (shorter = more specific match)
                    if (containsMatches.length > 0) {
                        containsMatches.sort((a, b) => a.len - b.len);
                        const best = containsMatches[0];
                        console.log(`   ✅ CONTAINS match (most specific): "${(best.el.textContent || '').trim()}" [${best.el.tagName}]`);
                        return best.el;
                    }

                    console.warn(`   ❌ No match found for "${lower}"`);
                    // Debug: Log available options
                    const visibleTexts = candidates
                        .filter(isVisible)
                        .map(el => (el.textContent || '').trim())
                        .filter(t => t.length > 0 && t.length < 20);
                    console.log(`   Available visible texts (sample):`, visibleTexts.slice(0, 10));
                    return null;
                };

                // NEW Helper: Force Close Menu
                const forceCloseMenu = async () => {
                    console.log("🧹 Cleaning up menu...");
                    // 1. Click Body
                    const body = document.querySelector('body');
                    if (body) body.click();

                    // 2. Escape Key (Radix UI standard)
                    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
                    await sleep(300);
                };

                // MAIN RETRY LOOP (3 Attempts)
                let success = false;
                for (let attempt = 1; attempt <= 3; attempt++) {
                    console.log(`Attempt ${attempt}: Switching to ${targetGreek}`);

                    // 1. Check if already selected
                    const currentVal = getCurrent();
                    if (currentVal && currentVal.toLowerCase().includes(targetGreek.toLowerCase())) {
                        console.log("✅ Already selected.");
                        success = true;
                        // Still force close just in case
                        await forceCloseMenu();
                        break;
                    }

                    // 2. Open Dropdown (SMART CHECK)
                    const trigger = document.querySelector('[data-testid="greek-filter"]') ||
                        document.querySelector('.dropdown_iconDropdown__We1IV');

                    if (trigger) {
                        const state = trigger.getAttribute('data-state'); // "open" or "closed" (Radix UI)
                        const ariaExpanded = trigger.getAttribute('aria-expanded'); // "true" or "false"

                        console.log(`Drp State: ${state}, Aria: ${ariaExpanded}`);

                        // Only click if strictly closed or undefined
                        if (state === 'open' || ariaExpanded === 'true') {
                            console.log("Menu already open. Skipping click.");
                        } else {
                            // Click trigger only (inner click might cause double-toggle)
                            fire(trigger);
                        }
                    }

                    // Wait for menu to appear (event-driven instead of fixed sleep)
                    console.log("   ⏳ Waiting for menu to open...");
                    const openedMenu = await waitForMenu(1500);
                    if (openedMenu) {
                        console.log(`   ✅ Menu detected: ${openedMenu.className || openedMenu.tagName}`);
                    } else {
                        console.warn("   ⚠️ Menu not detected after timeout, proceeding anyway...");
                    }
                    await sleep(300); // Small stabilization delay

                    // 3. Find & Click Option
                    const option = findOption(targetGreek);
                    if (option) {
                        console.log("Found option:", option);
                        fire(option);
                        // Click parent too if it's a span inside a div item
                        if (option.tagName === 'SPAN' && option.parentElement) fire(option.parentElement);
                    } else {
                        console.warn("Option not found in DOM");
                        // Debug: Log all visible options
                        const allOptions = document.querySelectorAll('[role="menuitem"], [role="option"]');
                        console.log("Available options:", Array.from(allOptions).map(o => o.textContent));
                    }

                    await sleep(1000); // Wait for close/update

                    // 4. Verify & Cleanup
                    // Handle case where getCurrent returns "Gamma" but we selected "Vanna"
                    const verifyVal = getCurrent();
                    if (verifyVal && verifyVal.toLowerCase().includes(targetGreek.toLowerCase())) {
                        success = true;
                        await forceCloseMenu(); // ENSURE CLOSED
                        break; // Done!
                    }

                    console.warn(`❌ Verification failed (Got: ${verifyVal}). Retrying...`);

                    // If failed, force close (click body) to reset state for next attempt
                    await forceCloseMenu(); // Reset state for next attempt
                    await sleep(500);
                }

                if (success) {
                    showToast(`Switched: ${targetGreek}`);
                    sendResponse({ status: "Success", greek: targetGreek });
                } else {
                    showToast(`Failed: ${targetGreek}`);
                    sendResponse({ status: "Error", error: "Failed after 3 attempts" });
                }

            } catch (e) {
                console.error("Error in Robust Strategy:", e);
                sendResponse({ status: "Error", error: e.message });
            }
        })();
        return true; // Keep channel open for async response

    } else if (request.action === "GET_CURRENT_GREEK") {
        // ═══════════════════════════════════════════════════════════════
        // Read the currently selected Greek from the dropdown button
        // ═══════════════════════════════════════════════════════════════
        const dropdownBtn = document.querySelector('[data-testid="greek-filter"]');
        if (dropdownBtn) {
            const greekSpan = dropdownBtn.querySelector('span.text-base.font-medium');
            const greek = greekSpan ? greekSpan.textContent.trim() : "Unknown";
            sendResponse({ greek: greek, success: true });
        } else {
            sendResponse({ greek: "Unknown", success: false });
        }
    } else if (request.action === "CLICK_PREV_TIMEFRAME") {
        // Click the "back" chevron to go back 10 minutes
        const backBtn = document.querySelector('svg[data-sentry-component="ChevronBack"]');
        if (backBtn) {
            const btn = backBtn.closest('button');
            if (btn) {
                btn.click();
                showToast("⏪ Back 10 min");
                sendResponse({ status: "Clicked Back", success: true });
            } else {
                sendResponse({ status: "Button not found", success: false });
            }
        } else {
            sendResponse({ status: "ChevronBack not found", success: false });
        }
    } else if (request.action === "GET_TIMEFRAME") {
        // Read the current timeframe text (e.g., "15:40 - 15:50")
        const tfSpan = document.querySelector('.flex.flex-row.gap-1 span.text-sm:last-child');
        if (tfSpan) {
            const text = tfSpan.textContent.trim(); // e.g., "15:40 - 15:50"
            sendResponse({ timeframe: text, success: true });
        } else {
            // Fallback: look for any span with time pattern
            const allSpans = document.querySelectorAll('span');
            for (const span of allSpans) {
                const txt = span.textContent.trim();
                if (txt.match(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/)) {
                    sendResponse({ timeframe: txt, success: true });
                    return true;
                }
            }
            sendResponse({ timeframe: null, success: false });
        }
    } else if (request.action === "GET_CHART_DATE") {
        // Scrape the chart date from the page header
        // Look for date patterns like "Dec 23, 2025" or "Monday, December 23, 2025"
        let chartDate = null;

        // Try to find date in the page (adjust selector based on Periscope's actual structure)
        const dateElements = document.querySelectorAll('span, div, h1, h2, h3');
        const datePatterns = [
            /(\d{4}-\d{2}-\d{2})/,                           // 2025-12-23
            /(\w{3,9}\s+\d{1,2},?\s+\d{4})/,                 // Dec 23, 2025 or December 23, 2025
            /(\d{1,2}\/\d{1,2}\/\d{4})/,                     // 12/23/2025
            /(\w+,?\s+\w+\s+\d{1,2},?\s+\d{4})/              // Monday, December 23, 2025
        ];

        for (const el of dateElements) {
            const text = el.textContent.trim();
            for (const pattern of datePatterns) {
                const match = text.match(pattern);
                if (match) {
                    // Convert to YYYY-MM-DD format
                    chartDate = parseToYYYYMMDD(match[1]);
                    if (chartDate) break;
                }
            }
            if (chartDate) break;
        }

        // Fallback: Use today's date
        if (!chartDate) {
            const now = new Date();
            chartDate = now.toISOString().split('T')[0]; // YYYY-MM-DD
        }

        sendResponse({ date: chartDate, success: !!chartDate });
    } else if (request.action === "SYNC_EXPIRY") {
        // SYNC_EXPIRY: Click Expiry -> Single -> (0d)
        (async () => {
            try {
                console.log("📅 SYNC_EXPIRY v11 (Simple Flow)...");

                const fire = (el) => {
                    if (!el) return;
                    const r = el.getBoundingClientRect();
                    const opts = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
                    el.dispatchEvent(new MouseEvent('mousedown', opts));
                    el.dispatchEvent(new MouseEvent('mouseup', opts));
                    el.dispatchEvent(new MouseEvent('click', opts));
                };

                // 1. Find & Click Expiry Trigger
                const triggers = Array.from(document.querySelectorAll('div[type="button"]'));
                const trigger = triggers.find(b => b.textContent.includes("Expiry"));

                if (trigger) {
                    if (trigger.textContent.includes("(0d)")) {
                        console.log("✅ Already (0d)");
                        sendResponse({ status: "Success" });
                        return;
                    }
                    if (trigger.getAttribute('data-state') !== 'open') {
                        fire(trigger);
                        await sleep(600);
                    }
                } else {
                    console.error("❌ Trigger not found");
                    sendResponse({ status: "Error" });
                    return;
                }

                // 2. Click "Single"
                const singleBtns = Array.from(document.querySelectorAll('div'));
                const single = singleBtns.find(el => el.textContent.trim() === "Single" && el.offsetParent !== null);
                if (single) {
                    fire(single);
                    await sleep(600);
                } else {
                    console.warn("⚠️ 'Single' not found");
                }

                // 3. Click "(0d)"
                const allElements = Array.from(document.querySelectorAll('*'));
                const zeroDay = allElements.find(el => el.offsetParent !== null && el.textContent.includes("(0d)") && el.children.length === 0);
                if (zeroDay) {
                    console.log("✅ Found (0d):", zeroDay);
                    fire(zeroDay);
                    await sleep(300);
                    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
                    document.body.click();
                    sendResponse({ status: "Success" });
                } else {
                    console.error("❌ (0d) Option not found");
                    document.body.click();
                    sendResponse({ status: "Error", error: "Option not found" });
                }

            } catch (e) {
                console.error("Sync Error:", e);
                sendResponse({ status: "Error", error: e.message });
            }
        })();
        return true;
    } else if (request.action === "DOWNLOAD_IMAGE") {
        // Old method - just download without cropping
        console.log("📥 Content Script Received DOWNLOAD_IMAGE command");
        downloadDataUrl(request.dataUrl, request.filename);
        sendResponse({ status: "Downloaded" });

    } else if (request.action === "GET_CROP_IMAGE") {
        // New method - crop to chart area and return dataUrl to background script
        console.log("📥 Content Script Received GET_CROP_IMAGE command");

        if (!request.dataUrl) {
            console.error("❌ No Data URL received!");
            sendResponse({ status: "Error", error: "No data URL" });
            return;
        }

        try {
            // Get chart bounds (CSS pixels)
            const rect = getCardRect();
            if (!rect) {
                console.warn("⚠️ Could not find chart");
                sendResponse({ status: "Error", error: "Chart not found" });
                return;
            }

            console.log("📐 Chart bounds (CSS):", rect);

            // Visual Debug: Flash the crop area
            flashCropRect(rect);

            // Load the full screenshot into an image
            const img = new Image();
            img.onload = function () {
                // Calculate the TRUE device pixel ratio from the actual image
                // This is more reliable than window.devicePixelRatio
                const actualDpr = img.width / window.innerWidth;
                console.log("📏 Calculated DPR:", actualDpr, "(Image:", img.width, "x", img.height, ", Window:", window.innerWidth, "x", window.innerHeight, ")");

                // Use the calculated DPR for accurate cropping
                const dpr = actualDpr || window.devicePixelRatio || 1;

                // Create canvas for cropping at full resolution
                const cropWidth = Math.round(rect.width * dpr);
                const cropHeight = Math.round(rect.height * dpr);
                const cropX = Math.round(rect.x * dpr);
                const cropY = Math.round(rect.y * dpr);

                console.log("✂️ Crop region (Physical):", { x: cropX, y: cropY, width: cropWidth, height: cropHeight });

                const canvas = document.createElement('canvas');
                canvas.width = cropWidth;
                canvas.height = cropHeight;
                const ctx = canvas.getContext('2d');

                // Crop the image to chart area
                ctx.drawImage(img,
                    cropX, cropY,           // Source x, y (physical pixels)
                    cropWidth, cropHeight,  // Source width, height
                    0, 0,                   // Dest x, y
                    cropWidth, cropHeight   // Dest width, height
                );

                // Send the cropped dataUrl back to the background script
                const croppedData = canvas.toDataURL('image/png');
                console.log("📤 Sending cropped dataUrl back to background...");
                sendResponse({ status: "Success", dataUrl: croppedData });
            };
            img.src = request.dataUrl;
        } catch (e) {
            console.error("❌ Crop failed:", e);
            sendResponse({ status: "Error", error: e.message });
        }
        return true; // Keep channel open for async response
    }
    return true;
});

// Helper: Flash a red box around the capture area for debugging
function flashCropRect(rect) {
    const div = document.createElement('div');
    div.style.position = 'fixed';
    div.style.left = rect.x + 'px';
    div.style.top = rect.y + 'px';
    div.style.width = rect.width + 'px';
    div.style.height = rect.height + 'px';
    div.style.border = '4px solid red';
    div.style.zIndex = '999999';
    div.style.pointerEvents = 'none';
    div.style.boxSizing = 'border-box';
    document.body.appendChild(div);
    setTimeout(() => div.remove(), 1000); // Remove after 1 second
}

function getCardRect() {
    // Strategy: Anchor on the chart container, then find the header above it
    const chart = document.querySelector(".highcharts-container");

    if (chart) {
        let topElement = chart;
        let bottomElement = chart;

        // Try to find the header by walking up the DOM or looking for siblings
        // The header usually contains "SPX" or the Greek dropdown
        const cardSection = chart.closest('section[data-sentry-component="Card"]') || chart.parentElement;

        if (cardSection) {
            // Find a header element OR a div containing "SPX"
            const header = cardSection.querySelector('header') ||
                Array.from(cardSection.querySelectorAll('div')).find(el => el.textContent.includes('SPX') && el.textContent.includes('DTE'));

            if (header) {
                topElement = header;
            }
        }

        const rTop = topElement.getBoundingClientRect();
        const rBottom = bottomElement.getBoundingClientRect();

        // Calculate explicit union
        const x = Math.min(rTop.left, rBottom.left);
        const y = rTop.top;
        const width = Math.max(rTop.width, rBottom.width);
        const height = rBottom.bottom - rTop.top;

        const result = {
            x: x,
            y: y,
            width: width,
            height: height,
            devicePixelRatio: window.devicePixelRatio
        };

        console.log("📐 Calculated Rect (Top:", topElement.tagName, "Bottom:", bottomElement.tagName, ")", result);
        return result;
    }

    // Fallback if chart not found
    return null;
}

// Helper function to parse various date formats to YYYY-MM-DD
function parseToYYYYMMDD(dateStr) {
    if (!dateStr) return null;

    // Already in YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return dateStr;
    }

    // Try parsing with Date object
    try {
        const parsed = new Date(dateStr);
        if (!isNaN(parsed.getTime())) {
            const year = parsed.getFullYear();
            const month = String(parsed.getMonth() + 1).padStart(2, '0');
            const day = String(parsed.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }
    } catch (e) {
        console.warn("Date parse error:", e);
    }

    return null;
}

// Helper function to extract time from timeframe string (e.g., "15:40 - 15:50" -> "1540")
function extractTimeFrom(timeframeStr) {
    if (!timeframeStr) return null;
    // Get the start time from "15:40 - 15:50"
    const match = timeframeStr.match(/(\d{1,2}):(\d{2})/);
    if (match) {
        const hours = String(match[1]).padStart(2, '0');
        const mins = match[2];
        return `${hours}${mins}`;
    }
    return null;
}

// Helper function to convert Base64 DataURI to Blob
function dataURLtoBlob(dataurl) {
    var arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)[1],
        bstr = atob(arr[1]), n = bstr.length, u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
}

// Helper function to download a data URL with specific filename
function downloadDataUrl(dataUrl, filename) {
    try {
        const blob = dataURLtoBlob(dataUrl);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
        showToast("💾 Saved: " + filename);
    } catch (e) {
        console.error("❌ Download failed:", e);
        showToast("❌ Download Failed: " + e.message);
    }
}

function showToast(text) {
    let toast = document.getElementById('periscope-bot-toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'periscope-bot-toast';
        toast.style.cssText = 'position:fixed; top:20px; right:20px; background:#4ecca3; color:#1a1a2e; padding:10px 20px; border-radius:5px; z-index:99999; font-family:sans-serif; font-weight:bold; box-shadow:0 2px 10px rgba(0,0,0,0.3); transition: opacity 0.5s;';
        document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.style.opacity = '1';

    // Hide after 3s
    if (toast.timeout) clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => { toast.style.opacity = '0'; }, 3000);
}

function navigatePreviousDay() {
    const btn = document.querySelector("button[aria-label='Previous day']");
    if (btn) btn.click();
}

function clickTime(targetTime) {
    const links = document.querySelectorAll("a.highcharts-xaxis-label-link");
    let found = false;
    for (let i = 0; i < links.length; i++) {
        // Loose match to handle "10:00" vs "10:00 AM" if needed, but periscope usually has AM/PM
        if (links[i].textContent.trim() === targetTime) {
            links[i].click();
            found = true;
            break;
        }
    }
    if (!found) {
        console.warn(`Time ${targetTime} not found on this day. Defaulting/Skipping.`);
        // Optional: Could fall back to 10:00 AM here if desired, or just do nothing.
    }
}

function getSelectedTime() {
    let foundTime = null;

    // STRATEGY 1: "Gray Area" / Plot Band (Most Reliable per User)
    // The user selects a range/time, creating a plot band.
    const plotBand = document.querySelector("path.highcharts-plot-band");
    const plotLine = document.querySelector("path.highcharts-plot-line"); // Sometimes a line

    // If we have a visual selection marker
    if (plotBand || plotLine) {
        const marker = plotBand || plotLine;
        const rect = marker.getBoundingClientRect();
        const targetX = rect.left + (rect.width / 2); // Center of selection

        // Find closest X-axis label
        let minDist = 9999;
        let closestLabel = null;

        const labels = document.querySelectorAll(".highcharts-xaxis-labels text, .highcharts-xaxis-labels span");

        labels.forEach(lbl => {
            const lr = lbl.getBoundingClientRect();
            const lx = lr.left + (lr.width / 2);
            const dist = Math.abs(lx - targetX);

            // Check if label text looks like a time
            if (lbl.textContent.trim().match(/(\d{1,2}:\d{2}\s?[AP]M)/)) {
                if (dist < minDist) {
                    minDist = dist;
                    closestLabel = lbl;
                }
            }
        });

        if (closestLabel && minDist < 50) { // Threshold to prevent random matches
            const text = closestLabel.textContent.trim();
            const match = text.match(/(\d{1,2}:\d{2}\s?[AP]M)/);
            if (match) foundTime = match[1];
            console.log("Spatial Match:", foundTime, "Distance:", minDist);
        }
    }

    // STRATEGY 2: Active/Bold Labels (Fallback)
    if (!foundTime) {
        const labels = document.querySelectorAll(".highcharts-xaxis-labels text, .highcharts-xaxis-labels span");
        for (let i = 0; i < labels.length; i++) {
            const style = labels[i].getAttribute("style") || "";
            if (style.includes("bold") || style.includes("700") || labels[i].style.fontWeight === "bold") {
                const text = labels[i].textContent.trim();
                const match = text.match(/(\d{1,2}:\d{2}\s?[AP]M)/);
                if (match) {
                    foundTime = match[1];
                    break;
                }
            }
        }
    }

    // STRATEGY 3: Tooltip Header (Fallback)
    if (!foundTime) {
        const tooltipHeader = document.querySelector(".highcharts-tooltip-header");
        if (tooltipHeader) {
            const text = tooltipHeader.textContent.trim();
            const match = text.match(/(\d{1,2}:\d{2}\s?[AP]M)/);
            if (match) foundTime = match[1];
        }
    }

    if (foundTime) {
        showToast(`✅ Time Locked: ${foundTime}`);
        return foundTime;
    }

    showToast("⚠️ No Time Selection Found! Using 10:00 AM");
    return null;
}

function applyAntiSpoiler() {
    // 1. Hide SPX Header Price & Change
    document.querySelectorAll("div.flex.items-center").forEach(el => {
        const s = el.querySelector("span.pr-2");
        if (s && s.textContent.trim() === "SPX") {
            const c = el.querySelector(".text-danger,.text-success");
            if (c) c.style.visibility = "hidden";
            el.childNodes.forEach(n => {
                if (n.nodeType === 3 && n.textContent.trim().match(/[0-9,]+[.][0-9]{2}/)) {
                    n.textContent = "";
                }
            });
        }
    });

    // 2. Hide Dotted Lines (Red/Green)
    document.querySelectorAll("path").forEach(el => {
        const d = el.getAttribute("stroke-dasharray");
        const s = el.getAttribute("stroke") || "";
        if (d && d !== "none" && (s.includes("success") || s.includes("danger"))) {
            el.style.opacity = "0";
        }
    });

    // 3. Hide Colored Price Labels
    document.querySelectorAll("span").forEach(el => {
        const st = el.getAttribute("style") || "";
        const t = el.textContent.trim();
        if ((st.includes("var(--danger)") || st.includes("var(--success)")) && t.match(/^[0-9,]+[.][0-9]{2}$/)) {
            el.style.visibility = "hidden";
        }
    });

    // 4. Find Cutoff & Hide Future Candles
    let cx = 0;
    const g = document.querySelector("path.highcharts-plot-band");
    if (g) {
        cx = g.getBoundingClientRect().right;
    } else {
        // Fallback
        const links = document.querySelectorAll("a.highcharts-xaxis-label-link");
        for (let i = 0; i < links.length; i++) {
            if (links[i].textContent.trim() === "10:00 AM") {
                cx = links[i].getBoundingClientRect().right;
                break;
            }
        }
    }

    let gx = 0;
    const gxEl = document.querySelector(".highcharts-xrange-series");
    if (gxEl) { gx = gxEl.getBoundingClientRect().left; } else { gx = window.innerWidth * 0.65; }

    if (cx > 0) {
        document.querySelectorAll(".highcharts-point").forEach(el => {
            if (el.closest(".highcharts-xrange-series")) return;
            const r = el.getBoundingClientRect();
            if (r.left > cx && r.left < gx) {
                el.style.visibility = "hidden";
            }
        });
    }
}

function showTooltip() {
    let candles = [];
    const candleSeries = document.querySelector(".highcharts-candlestick-series");

    // Find the rightmost VISIBLE candle
    if (candleSeries) {
        candleSeries.querySelectorAll(".highcharts-point").forEach(el => {
            // Check visibility (native style property, not computed style for perf, assuming we set 'hidden' directly)
            if (el.style.visibility !== "hidden" && el.style.opacity !== "0") {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                    candles.push({ el: el, x: r.right, rect: r });
                }
            }
        });
    }

    if (candles.length > 0) {
        // Sort by X descending (rightmost first)
        candles.sort((a, b) => b.x - a.x);

        const lastCandle = candles[0];
        const el = lastCandle.el;
        const r = lastCandle.rect;
        const centerX = r.left + r.width / 2;
        const centerY = r.top + r.height / 2;

        const pointerOpts = {
            bubbles: true, cancelable: true, view: window,
            clientX: centerX, clientY: centerY,
            pointerId: 1, pointerType: "mouse"
        };

        // Dispatch events to trigger Highcharts tooltip
        el.dispatchEvent(new PointerEvent("pointerenter", pointerOpts));
        el.dispatchEvent(new PointerEvent("pointermove", pointerOpts));
        el.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true, clientX: centerX, clientY: centerY }));
        el.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, clientX: centerX, clientY: centerY }));
        el.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, clientX: centerX, clientY: centerY }));
    }
}

function resetVisibility() {
    document.querySelectorAll("*").forEach(el => {
        if (el.style.visibility === "hidden") el.style.visibility = "";
        if (el.style.opacity === "0") el.style.opacity = "";
    });
}
