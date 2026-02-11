/**
 * MAINTENANCE & HOLIDAY INTEGRATION LAYER
 * ---------------------------------------
 * Include this script in your Booking Form page (index.html).
 * It provides functionality to check if a specific date/time is blocked.
 */

const MAINTENANCE_API_URL = "https://script.google.com/macros/s/AKfycbxJ0DeT5BSGyA7Sm4n9oC1FGpVyRbuXbPG4NRj0EN90dF2YdeupI5OaQjyUnT1gRfRT/exec";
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
        if (result.success && result.slots) {
            maintenanceCache = result.slots;
            console.log("Maintenance slots loaded:", maintenanceCache.length);
        }
    } catch (e) {
        console.warn("Could not load maintenance data. Booking slots will be open by default.", e);
    }
}

/**
 * Check if a specific slot is available.
 * @param {string} dateStr - Date in YYYY-MM-DD format
 * @param {string} startTime - Start time HH:MM (24h)
 * @param {string} endTime - End time HH:MM (24h)
 * @returns {boolean} - Returns TRUE if the slot overlaps with an active maintenance block.
 */
function isSlotBlocked(dateStr, startTime, endTime) {
    if (!maintenanceCache.length) return false;

    // Helper to normalize any date string to YYYY-MM-DD
    const normalizeDate = (d) => {
        if (!d) return "";
        d = d.trim();
        if (d.match(/^\d{4}-\d{2}-\d{2}$/)) return d;
        if (d.match(/^\d{1,2}\/\d{1,2}\/\d{4}$/)) {
            const [day, month, year] = d.split('/');
            return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        }
        return d;
    };

    const targetDate = normalizeDate(dateStr);

    return maintenanceCache.some(slot => {
        if (slot.status !== 'Active') return false;

        const slotDate = normalizeDate(slot.date);
        if (slotDate !== targetDate) return false;

        // If no specifically provided startTime/endTime, it's "Any Time"
        // We only block "Any Time" if the maintenance block covers the center's full business hours (approx 08:00-19:00)
        if (!startTime || !endTime) {
            return doTimesOverlap("08:00", "19:00", slot.startTime, slot.endTime, 0.8); // 80% overlap required to block "Any Time"
        }

        return doTimesOverlap(startTime, endTime, slot.startTime, slot.endTime);
    });
}

/**
 * Check if two time ranges overlap.
 * @param {string} s1 - Range 1 Start HH:MM
 * @param {string} e1 - Range 1 End HH:MM
 * @param {string} s2 - Range 2 Start HH:MM (Block)
 * @param {string} e2 - Range 2 End HH:MM (Block)
 * @param {number} threshold - Optional % of overlap required (0.0 to 1.0)
 */
function doTimesOverlap(s1, e1, s2, e2, threshold = 0.01) {
    if (!s1 || !e1 || !s2 || !e2) return false;

    const parse = t => {
        const [h, m] = t.split(':').map(Number);
        return h * 60 + m;
    };

    const start1 = parse(s1);
    const end1 = parse(e1);
    const start2 = parse(s2);
    const end2 = parse(e2);

    // Calculate overlap range
    const overlapStart = Math.max(start1, start2);
    const overlapEnd = Math.min(end1, end2);

    if (overlapEnd <= overlapStart) return false;

    // Check if overlap meets threshold
    const overlapDuration = overlapEnd - overlapStart;
    const range1Duration = end1 - start1;

    return (overlapDuration / range1Duration) >= threshold;
}

// Auto-init if defer loaded
document.addEventListener('DOMContentLoaded', initMaintenanceCheck);
