/**
 * MAINTENANCE & HOLIDAY INTEGRATION LAYER
 * ---------------------------------------
 * Include this script in your Booking Form page (index.html).
 * It provides functionality to check if a specific date/time is blocked.
 */

const MAINTENANCE_API_URL = "https://script.google.com/macros/s/AKfycbzXPsITL6s7Zt_nTXYch_YLZIYlXqPKYX-Jss5bUh_J34ZBV2NFv9XU6TCbf0OTeSl6/exec";
let maintenanceCache = [];

/**
 * Initialize by fetching active maintenance slots.
 * Call this when the booking page loads.
 */
async function initMaintenanceCheck() {
    try {
        // Fetch maintenance slots (assuming public read access or specific action)
        const response = await fetch(`${MAINTENANCE_API_URL}?action=get_maintenance`); // Ensure backend supports public read for this
        const result = await response.json();
        if (result.success && result.data) {
            maintenanceCache = result.data;
            console.log("Maintenance slots loaded:", maintenanceCache.length);
        }
    } catch (e) {
        console.warn("Could not load maintenance data. Booking slots will be open by default.", e);
    }
}

/**
 * Check if a specific slot is available.
 * @param {string} date - Date in YYYY-MM-DD format
 * @param {string} time - Time in HH:MM format (24h) or "10:00 AM" if parsed correctly
 * @returns {boolean} - Returns TRUE if the slot is BLOCKED (maintenance active), FALSE otherwise.
 */
function isSlotBlocked(dateStr, timeStr) {
    if (!maintenanceCache.length) return false;

    // Normalize input date (YYYY-MM-DD)
    // maintenanceCache date format depends on admin input (likely YYYY-MM-DD or DD/MM/YYYY)
    // We need to ensure formats match. Admin saves as YYYY-MM-DD from input type='date'.

    return maintenanceCache.some(slot => {
        if (slot.status !== 'Active') return false;

        // Check Date Match
        if (slot.date !== dateStr) return false;

        // Check Time range
        // Time format from input type='time' is "HH:MM" (24h)
        // Assume input timeStr is also "HH:MM"
        return isTimeInRange(timeStr, slot.startTime, slot.endTime);
    });
}

/**
 * Helper to check if checkTime is between start and end.
 * formats: HH:MM
 */
function isTimeInRange(checkTime, start, end) {
    if (!checkTime || !start || !end) return false;

    const parse = t => {
        const [h, m] = t.split(':').map(Number);
        return h * 60 + m;
    };

    const c = parse(checkTime);
    const s = parse(start);
    const e = parse(end);

    return c >= s && c < e; // Block if inside range (exclusive of end time? Standard is inclusive of start, exclusive of end for slots)
}

// Auto-init if defer loaded
document.addEventListener('DOMContentLoaded', initMaintenanceCheck);
