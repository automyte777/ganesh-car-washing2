const API_URL = "https://script.google.com/macros/s/AKfycbxJ0DeT5BSGyA7Sm4n9oC1FGpVyRbuXbPG4NRj0EN90dF2YdeupI5OaQjyUnT1gRfRT/exec";

// --- Session Configuration ---
const SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes
let idleTimer;
let currentSessionToken = localStorage.getItem('adminSessionToken');

// Generate or retrieve persistent Client ID for this device/browser
let clientId = localStorage.getItem('adminClientId');
if (!clientId) {
    clientId = 'CID-' + Math.random().toString(36).substring(2) + Date.now().toString(36);
    localStorage.setItem('adminClientId', clientId);
}

// --- Manual Transactions Data ---
let manualTransactions = [];
let filteredTransactions = [];

// --- Maintenance Slots Data ---
let maintenanceSlots = [];

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    if (currentSessionToken) {
        checkExistingSession();
    }
    setupIdleTimer();
    loadTransactions(); // Load offline data
});

async function checkExistingSession() {
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({
                action: 'check_session',
                sessionToken: currentSessionToken,
                clientId: clientId
            })
        });
        const result = await response.json();
        if (result.success) {
            enterDashboard();
        } else {
            clearSession();
        }
    } catch (err) {
        console.error("Session check error:", err);
    }
}

function clearSession() {
    currentSessionToken = null;
    localStorage.removeItem('adminSessionToken');
    document.getElementById('loginSection').classList.remove('hidden');
    document.getElementById('dashboardSection').classList.add('hidden');
    document.body.classList.add('bg-background-light', 'flex', 'items-center', 'justify-center');
}

function setupIdleTimer() {
    const resetTimer = () => {
        if (!currentSessionToken) return;
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
            alert("Session expired due to 5 minutes of inactivity.");
            logout();
        }, SESSION_TIMEOUT);
    };

    window.onload = resetTimer;
    document.onmousemove = resetTimer;
    document.onkeypress = resetTimer;
    document.onclick = resetTimer;
    document.onscroll = resetTimer;
}

const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const adminPasswordInput = document.getElementById('adminPassword');
const loginMsg = document.getElementById('loginMsg');
const datePickerFrom = document.getElementById('filterDateFrom');
const datePickerTo = document.getElementById('filterDateTo');

// DOM elements for Sequential flow
const step1 = document.getElementById('step1_Password');
const step2 = document.getElementById('step2_VerifyOtp');
const viewForgot = document.getElementById('viewForgot');
const otpTimer = document.getElementById('otpTimer');
const resetGroup = document.getElementById('resetGroup');
const forgotBtn = document.getElementById('forgotBtn');

// Date Picker Init
if (datePickerFrom && datePickerTo) {
    const today = new Date();
    datePickerFrom.valueAsDate = today;
    datePickerTo.valueAsDate = today;

    datePickerFrom.addEventListener("change", fetchBookings);
    datePickerTo.addEventListener("change", fetchBookings);
}

let allBookings = []; // Global storage for online bookings


// --- UI Switchers ---

function showForgotPage() {
    step1.classList.add('hidden');
    viewForgot.classList.remove('hidden');
    if (loginMsg) loginMsg.innerText = "";
}

function switchTab(tab) {
    const views = {
        'daily': document.getElementById('viewDaily'),
        'analytics': document.getElementById('viewAnalytics'),
        'transactions': document.getElementById('viewTransactions'),
        'maintenance': document.getElementById('viewMaintenance')
    };

    const navs = {
        'daily': document.getElementById('navDaily'),
        'analytics': document.getElementById('navAnalytics'),
        'transactions': document.getElementById('navTransactions'),
        'maintenance': document.getElementById('navMaintenance')
    };

    // Hide all views
    Object.values(views).forEach(el => el && el.classList.add('hidden'));

    // Reset all nav styles
    Object.values(navs).forEach(el => {
        if (el) {
            el.className = "flex items-center gap-3 px-4 py-3 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg font-medium transition-all";
        }
    });

    // Show selected view and highlight nav
    if (views[tab]) views[tab].classList.remove('hidden');
    if (navs[tab]) {
        navs[tab].className = "sidebar-item-active flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all";
    }

    // specific actions
    if (tab === 'daily') fetchBookings();
    if (tab === 'analytics') fetchAnalytics();
    if (tab === 'transactions') renderTransactionTable();
    if (tab === 'maintenance') loadMaintenanceSlots();
}



// --- Transaction Switcher inside View 3 ---
function switchTransactionTab(tab) {
    const moneyInBtn = document.getElementById('tab-money-in');
    const moneyOutBtn = document.getElementById('tab-money-out');
    const moneyInForm = document.getElementById('form-money-in');
    const moneyOutForm = document.getElementById('form-money-out');

    if (tab === 'money-in') {
        moneyInBtn.classList.add('border-primary', 'text-primary');
        moneyInBtn.classList.remove('border-transparent', 'text-slate-500', 'dark:text-slate-400');

        moneyOutBtn.classList.remove('border-primary', 'text-primary');
        moneyOutBtn.classList.add('border-transparent', 'text-slate-500', 'dark:text-slate-400');

        moneyInForm.classList.remove('hidden');
        moneyOutForm.classList.add('hidden');
    } else {
        moneyOutBtn.classList.add('border-primary', 'text-primary');
        moneyOutBtn.classList.remove('border-transparent', 'text-slate-500', 'dark:text-slate-400');

        moneyInBtn.classList.remove('border-primary', 'text-primary');
        moneyInBtn.classList.add('border-transparent', 'text-slate-500', 'dark:text-slate-400');

        moneyOutForm.classList.remove('hidden');
        moneyInForm.classList.add('hidden');
    }
}


// --- Sequential Flow: Step 1 (Verify Pass & Send OTP) ---

async function verifyPassAndSendOtp() {
    console.log("verifyPassAndSendOtp function called"); // Debug

    const password = document.getElementById('adminPassword').value;
    const btn = document.getElementById('mainSendOtpBtn');
    const loginMsg = document.getElementById('loginMsg');
    const step1 = document.getElementById('step1_Password');
    const step2 = document.getElementById('step2_VerifyOtp');

    if (!password) {
        loginMsg.style.color = "red";
        loginMsg.innerText = "Please enter password";
        return;
    }

    btn.disabled = true;
    btn.innerText = "Verifying...";
    loginMsg.style.color = "#007bff";
    loginMsg.innerText = "Please wait...";

    try {
        // 1. Verify Password
        const pResp = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({ action: 'admin_login_password', password: password })
        });
        const pResult = await pResp.json();

        if (!pResult.success) {
            loginMsg.style.color = "red";
            loginMsg.innerText = "Failed: " + (pResult.message || "Invalid Password");
            btn.disabled = false;
            btn.innerText = "Send Email OTP";
            return;
        }

        // 2. Check if another session is active
        try {
            loginMsg.innerText = "Password Correct! Checking session...";
            const sessionResp = await fetch(API_URL, {
                method: 'POST',
                body: new URLSearchParams({
                    action: 'check_active_session',
                    clientId: clientId
                })
            });
            const sessionResult = await sessionResp.json();

            if (sessionResult.hasActiveSession) {
                loginMsg.style.color = "red";
                loginMsg.innerText = "⚠️ Another device is already logged in. Please logout from the other device first.";
                btn.disabled = false;
                btn.innerText = "Send Email OTP";
                return;
            }
        } catch (sessionErr) {
            console.log("Session check not available, continuing with login");
        }

        // 3. Send OTP
        loginMsg.innerText = "Sending OTP...";
        const oResp = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({ action: 'send_login_otp' })
        });
        const oResult = await oResp.json();
        console.log("Login OTP Response:", oResult); // Debug log

        if (oResult.success) {
            loginMsg.style.color = "green";
            loginMsg.innerText = oResult.message || "OTP Sent! Check your email.";
            step1.classList.add('hidden');
            step2.classList.remove('hidden');
            startTimer();
        } else {
            loginMsg.style.color = "red";
            loginMsg.innerText = "Failed to send OTP: " + (oResult.message || "Unknown error");
            btn.disabled = false;
            btn.innerText = "Send Email OTP";
        }
    } catch (err) {
        loginMsg.style.color = "red";
        loginMsg.innerText = "Connection Error: " + err.message;
        btn.disabled = false;
        btn.innerText = "Send Email OTP";
    }
}

function startTimer() {
    let timeLeft = 60;
    const interval = setInterval(() => {
        if (timeLeft <= 0) {
            clearInterval(interval);
            otpTimer.innerText = "OTP Expired. Please reload and try again.";
        } else {
            otpTimer.innerText = `Valid for: ${timeLeft--} seconds`;
        }
    }, 1000);
}

// --- Sequential Flow: Step 2 (Verify OTP) ---

async function verifyOtpStep() {
    const otp = document.getElementById('adminOtp').value;
    if (otp.length !== 6) {
        loginMsg.style.color = "red";
        loginMsg.innerText = "Please enter 6-digit OTP";
        return;
    }

    loginMsg.style.color = "#007bff";
    loginMsg.innerText = "Logging in...";

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({
                action: 'verify_login_otp',
                otp: otp,
                clientId: clientId
            })
        });
        const result = await response.json();

        if (result.success) {
            currentSessionToken = result.sessionToken;
            localStorage.setItem('adminSessionToken', result.sessionToken);
            enterDashboard();
        } else {
            loginMsg.style.color = "red";
            const errorMsg = result.message || "Invalid OTP";
            if (errorMsg.toLowerCase().includes("device") || errorMsg.toLowerCase().includes("session")) {
                loginMsg.innerText = "⚠️ Another device is already logged in.";
            } else {
                loginMsg.innerText = errorMsg;
            }
        }
    } catch (err) {
        loginMsg.style.color = "red";
        loginMsg.innerText = "Error verifying OTP";
    }
}

// --- Forgot Password Flow ---

async function requestResetOtp() {
    forgotBtn.disabled = true;
    forgotBtn.innerText = "Sending Reset OTP...";
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({ action: 'forgot_password' })
        });
        const result = await response.json();
        console.log("Reset OTP Response:", result); // Debug log
        if (result.success) {
            resetGroup.classList.remove('hidden');
            forgotBtn.classList.add('hidden');
            // alert(result.message || "6-digit reset OTP sent to your email!");
            loginMsg.style.color = "green";
            loginMsg.innerText = result.message || "OTP Sent";
        } else {
            loginMsg.style.color = "red";
            loginMsg.innerText = "Failed: " + (result.message || "Error sending reset code");
            forgotBtn.disabled = false;
            forgotBtn.innerText = "Send Reset OTP";
        }
    } catch (err) {
        console.error("Reset OTP Error:", err);
        loginMsg.style.color = "red";
        loginMsg.innerText = "Error requesting reset";
        forgotBtn.disabled = false;
        forgotBtn.innerText = "Send Reset OTP";
    }
}

async function resetPassword() {
    const otp = document.getElementById('resetOtp').value;
    const newPass = document.getElementById('newPassword').value;

    if (otp.length !== 6 || !newPass) {
        alert("Enter 6-digit OTP and new password");
        return;
    }

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({
                action: 'reset_password',
                otp: otp,
                newPassword: newPass
            })
        });
        const result = await response.json();
        if (result.success) {
            alert("Password updated successfully! You can now login.");
            location.reload();
        } else {
            alert("Error: " + result.message);
        }
    } catch (err) {
        alert("Reset failed.");
    }
}

// --- General Functions ---

function enterDashboard() {
    loginSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    document.body.classList.remove('bg-background-light', 'flex', 'items-center', 'justify-center');
    loadTransactions(); // Fetch manual entries/expenses
    switchTab('daily');
}

async function logout() {
    try {
        await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({ action: 'logout' })
        });
    } catch (e) { }
    localStorage.removeItem('adminSessionToken');
    location.reload();
}

// --- Daily Bookings Logic ---

async function fetchBookings(customStart = null, customEnd = null) {
    const tableBody = document.getElementById('bookingTableBody');
    const tableLoading = document.getElementById('tableLoading');

    // Retrieve dates
    const dFromInput = document.getElementById('filterDateFrom');
    const dToInput = document.getElementById('filterDateTo');

    // Use custom dates (from Analytics) or Daily View inputs
    const dFrom = customStart || (dFromInput ? dFromInput.value : null);
    const dTo = customEnd || (dToInput ? dToInput.value : null);

    if (!dFrom || !dTo) {
        // Optional: Alert user to select dates? Or just return
        return;
    }

    // Convert YYYY-MM-DD to DD/MM/YYYY
    const [y1, m1, d1] = dFrom.split('-');
    const formattedFrom = `${d1}/${m1}/${y1}`;

    const [y2, m2, d2] = dTo.split('-');
    const formattedTo = `${d2}/${m2}/${y2}`;

    tableBody.innerHTML = '';
    if (tableLoading) tableLoading.classList.remove('hidden');

    try {
        const response = await fetch(`${API_URL}?action=get_bookings&startDate=${encodeURIComponent(formattedFrom)}&endDate=${encodeURIComponent(formattedTo)}&admin=true&sessionToken=${currentSessionToken}&clientId=${clientId}`);
        const result = await response.json();

        if (tableLoading) tableLoading.classList.add('hidden');

        if (result.success && result.bookings) {
            allBookings = result.bookings;
            updateStats(allBookings);
            renderTable(allBookings);
            calculateFinancials(dFrom, dTo);
        } else {
            const errorMsg = result.message || "Unknown error occurred";
            if (errorMsg.toLowerCase().includes("session") || errorMsg.toLowerCase().includes("device")) {
                alert("Auth Error: " + errorMsg);
                logout();
            } else {
                tableBody.innerHTML = `<tr><td colspan="7" class="px-6 py-10 text-center text-red-500 font-bold">Error: ${errorMsg}</td></tr>`;
            }
        }

    } catch (error) {
        console.error("Error fetching bookings:", error);
        if (tableLoading) tableLoading.classList.add('hidden');
        tableBody.innerHTML = `<tr><td colspan="7" class="px-6 py-10 text-center text-red-500 font-bold">Connection Error: ${error.message}</td></tr>`;
    }
}

// Shared Helper for Price Parsing
function parsePrice(serviceString) {
    if (!serviceString) return 0;
    // Match ₹, Rs, INR, MRP followed by optional space and digits/commas
    const match = serviceString.match(/(?:₹|Rs\.?|INR|MRP\.?)\s*([\d,]+)/i);
    if (match) {
        // Remove commas and parse
        const val = parseFloat(match[1].replace(/,/g, ''));
        return isNaN(val) ? 0 : val;
    }
    // Fallback: Check if the string ends with a number (risky but helpful for "Wash 500")
    // Only if it looks like a clean number at the end
    const fallbackMatch = serviceString.match(/(\d+)$/);
    if (fallbackMatch) {
        return parseFloat(fallbackMatch[1]);
    }

    return 0;
}

function updateStats(bookings) {
    const total = bookings.length;

    // Separate lists
    const completedBookings = bookings.filter(b => {
        const s = (b.status || "").toLowerCase();
        return s.includes("complet") || s.includes("done");
    });

    const pendingBookings = bookings.filter(b => {
        const s = (b.status || "").toLowerCase();
        return !(s.includes("complet") || s.includes("done"));
    });

    const completedCount = completedBookings.length;
    const pendingCount = pendingBookings.length;

    // Calculate Totals using shared helper
    const totalSum = bookings.reduce((sum, b) => sum + parsePrice(b.serviceType), 0);
    const completedSum = completedBookings.reduce((sum, b) => sum + parsePrice(b.serviceType), 0);
    const pendingSum = pendingBookings.reduce((sum, b) => sum + parsePrice(b.serviceType), 0);

    // Calculate Percentages (avoid division by zero)
    const pendingPercent = totalSum > 0 ? ((pendingSum / totalSum) * 100).toFixed(1) : "0";
    const completedPercent = totalSum > 0 ? ((completedSum / totalSum) * 100).toFixed(1) : "0";

    // Update DOM (Counts)
    if (document.getElementById('dailyTotal')) document.getElementById('dailyTotal').innerText = total.toLocaleString();
    if (document.getElementById('dailyPending')) document.getElementById('dailyPending').innerText = pendingCount.toLocaleString();
    if (document.getElementById('dailyCompleted')) document.getElementById('dailyCompleted').innerText = completedCount.toLocaleString();

    // Update DOM (Prices)
    if (document.getElementById('dailyTotalPrice')) document.getElementById('dailyTotalPrice').innerText = '₹' + totalSum.toLocaleString();
    if (document.getElementById('dailyPendingPrice')) document.getElementById('dailyPendingPrice').innerText = '₹' + pendingSum.toLocaleString();
    if (document.getElementById('dailyCompletedPrice')) document.getElementById('dailyCompletedPrice').innerText = '₹' + completedSum.toLocaleString();

    // Update DOM (Percentages)
    if (document.getElementById('dailyPendingPercent')) document.getElementById('dailyPendingPercent').innerText = pendingPercent + '%';
    if (document.getElementById('dailyCompletedPercent')) document.getElementById('dailyCompletedPercent').innerText = completedPercent + '%';
}

function renderTable(bookings) {
    const tableBody = document.getElementById('bookingTableBody');
    tableBody.innerHTML = '';

    if (bookings.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="px-6 py-10 text-center text-gray-500">No bookings found for this date.</td></tr>';
        return;
    }

    bookings.forEach(booking => {
        const tr = document.createElement('tr');
        const status = (booking.status || "Pending").toLowerCase();
        const isCompleted = status.includes("complet") || status.includes("done");

        // Use shared helper
        const serviceName = booking.serviceType || 'Standard Wash';
        const price = parsePrice(serviceName);

        // Store parsed price in booking object for later calc if needed
        booking.parsedPrice = price;

        tr.className = "hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors";
        tr.innerHTML = `
            <td class="px-6 py-5">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center text-blue-600 font-bold text-xs">
                         ${(booking.name || "U").substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                        <p class="font-semibold text-sm">${booking.name || 'Anonymous'}</p>
                        <p class="text-xs text-slate-500">${booking.mobile || 'No Number'}</p>
                        <p class="text-[10px] font-mono text-slate-400 mt-0.5 uppercase">${booking.bookingId || 'GCW-'}</p>
                    </div>
                </div>
            </td>
            <td class="px-6 py-5">
                <p class="text-sm font-medium">${serviceName}</p>
            </td>
             <td class="px-6 py-5">
                <p class="text-sm truncate max-w-[150px]" title="${booking.address || ''}">${booking.address || 'N/A'}</p>
                <p class="text-[10px] text-slate-500 font-bold uppercase mt-1">PICKUP: ${booking.pickupDrop || 'NO'}</p>
            </td>
            <td class="px-6 py-5">
                <div class="flex flex-col items-start gap-1">
                    <span class="text-xs font-semibold text-slate-700 dark:text-slate-300">${booking.date || 'N/A'}</span>
                    <span class="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold px-2 py-1 rounded">${booking.timeSlot || 'Any Time'}</span>
                </div>
            </td>
            <td class="px-6 py-5">
                <span class="text-sm font-bold text-slate-700 dark:text-slate-300">₹${price}</span>
            </td>
           <td class="px-6 py-5">
                <span class="${isCompleted ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400' : 'bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400'} text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wide">
                    ${isCompleted ? 'Completed' : 'Pending'}
                </span>
            </td>
            <td class="px-6 py-5 text-center">
                 ${!isCompleted ? `
                    <button onclick="markComplete('${booking.bookingId}', this)" class="bg-primary hover:bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 mx-auto transition-all">
                        <span class="material-icons-outlined text-sm">check</span>
                         Done
                    </button>
                 ` : `
                    <button class="text-emerald-500 hover:text-emerald-600 transition-colors">
                        <span class="material-symbols-outlined">check_circle</span>
                    </button>
                 `}
            </td>
        `;
        tableBody.appendChild(tr);
    });
}

function filterTable() {
    const query = document.getElementById('searchGuest').value.toLowerCase();
    const filtered = allBookings.filter(b =>
        (b.name || "").toLowerCase().includes(query) ||
        (b.mobile || "").toLowerCase().includes(query) ||
        (b.bookingId || "").toLowerCase().includes(query)
    );
    renderTable(filtered);
    updateStats(filtered); // Ensure stats match the filtered table view
}

async function markComplete(bookingId, btnElement) {
    if (!confirm("Are you sure you want to mark this service as Completed?")) return;

    btnElement.disabled = true;
    const originalContent = btnElement.innerHTML;
    btnElement.innerHTML = `<div class="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full"></div>`;

    try {
        const formData = new FormData();
        formData.append('action', 'update_status');
        formData.append('bookingId', bookingId);
        formData.append('status', 'Completed');
        formData.append('sessionToken', currentSessionToken);
        formData.append('clientId', clientId);

        const response = await fetch(API_URL, {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (result.success) {
            fetchBookings(); // Refresh grid
        } else {
            alert("Error: " + result.message);
            btnElement.disabled = false;
            btnElement.innerHTML = originalContent;
        }
    } catch (error) {
        console.error("Update error:", error);
        alert("Failed to update status.");
        btnElement.disabled = false;
        btnElement.innerHTML = originalContent;
    }
}


// --- Transaction & Manual Logic ---

// --- Transaction & Manual Logic ---

async function loadTransactions() {
    try {
        const response = await fetch(`${API_URL}?action=get_transactions&admin=true&sessionToken=${currentSessionToken}&clientId=${clientId}`);
        const result = await response.json();
        if (result.success) {
            manualTransactions = result.transactions;
            filteredTransactions = [...manualTransactions]; // Initialize with all data
            renderTransactionTable(); // Render initial table
            updateTransactionStats(); // NEW: Initial stats calculation
            calculateFinancials(); // Update analytics with new data
        }
    } catch (e) {
        console.error("Failed to load transactions", e);
    }
}

function filterManualTransactions() {
    const startInput = document.getElementById('filterStartDate').value;
    const endInput = document.getElementById('filterEndDate').value;

    console.log("Filter dates:", { start: startInput, end: endInput });

    if (!startInput && !endInput) {
        filteredTransactions = [...manualTransactions];
        console.log("No filter applied. Showing all", filteredTransactions.length, "transactions");
        renderTransactionTable();
        updateTransactionStats(); // NEW: Update stats after filter
        return;
    }

    const startDate = startInput ? new Date(startInput) : null;
    const endDate = endInput ? new Date(endInput) : null;

    if (startDate) startDate.setHours(0, 0, 0, 0);
    if (endDate) endDate.setHours(23, 59, 59, 999);

    filteredTransactions = manualTransactions.filter(t => {
        // Parse transaction date (DD/MM/YYYY)
        if (!t.date) return false;
        const [d, m, y] = t.date.split('/').map(Number);
        const tDate = new Date(y, m - 1, d);

        if (startDate && tDate < startDate) return false;
        if (endDate && tDate > endDate) return false;
        return true;
    });

    console.log("Filtered to", filteredTransactions.length, "transactions");
    renderTransactionTable();
    updateTransactionStats(); // NEW: Update stats after filter
}


function customSaveTransaction(e) { /* ... (Existing function, keeping placeholder if needed or just removing if unused in context) ... */ }
// Note: Actual save logic is in handleMoneyIn / handleMoneyOut. 
// We are replacing load/render/export logic here.



function exportToCSV() {
    // Use filteredTransactions to export only what is seen
    if (filteredTransactions.length === 0) {
        alert("No transactions to export");
        return;
    }

    // 1. Filter Data
    const moneyIn = filteredTransactions.filter(t => t.type === 'IN').map(t => {
        let details = {};
        try { details = JSON.parse(t.details || '{}'); } catch (e) { }
        return {
            "Customer Name": t.category || t.name || '-',
            "Mobile Number": details.mobile || t.mobile || '-',
            "Vehicle Number": details.vehicleNo || '-',
            "Vehicle Type": details.vehicleType || '-',
            "Date": t.date || '-',
            "Service Type": t.item || t.service || '-',
            "Payment Method": t.method || '-',
            "Amount (₹)": t.amount || 0,
            "Description": t.description || '-'
        };
    });

    const moneyOut = filteredTransactions.filter(t => t.type === 'OUT').map(t => {
        return {
            "Expense Category": t.category || '-',
            "Supply Item Name": t.item || '-',
            "Payment Method": t.method || '-',
            "Amount (₹)": t.amount || 0,
            "Description": t.description || '-'
        };
    });

    // 2. Generate Worksheets
    const wb = XLSX.utils.book_new();

    if (moneyIn.length > 0) {
        const wsIn = XLSX.utils.json_to_sheet(moneyIn);
        const wscolsIn = Object.keys(moneyIn[0]).map(k => ({ wch: 20 }));
        wsIn['!cols'] = wscolsIn;
        XLSX.utils.book_append_sheet(wb, wsIn, "Money In (Sales)");
    } else {
        const wsIn = XLSX.utils.json_to_sheet([{ "Note": "No Sales Data in Selected Range" }]);
        XLSX.utils.book_append_sheet(wb, wsIn, "Money In (Sales)");
    }

    if (moneyOut.length > 0) {
        const wsOut = XLSX.utils.json_to_sheet(moneyOut);
        const wscolsOut = Object.keys(moneyOut[0]).map(k => ({ wch: 20 }));
        wsOut['!cols'] = wscolsOut;
        XLSX.utils.book_append_sheet(wb, wsOut, "Money Out (Expenses)");
    } else {
        const wsOut = XLSX.utils.json_to_sheet([{ "Note": "No Expense Data in Selected Range" }]);
        XLSX.utils.book_append_sheet(wb, wsOut, "Money Out (Expenses)");
    }

    // 3. Save File
    XLSX.writeFile(wb, "Ganesh_Wash_Data_Export.xlsx");
}

// Old saveTransactions is no longer needed as we save directly to cloud

function toggleExpenseFields() {
    const category = document.getElementById('expense-category').value;

    // Hide all first
    document.getElementById('field-staff-name').classList.add('hidden');
    document.getElementById('field-equipment-name').classList.add('hidden');
    document.getElementById('field-supplies-name').classList.add('hidden');
    document.getElementById('field-utilities-name').classList.add('hidden');
    document.getElementById('field-rent-name').classList.add('hidden');
    document.getElementById('field-other-name').classList.add('hidden');

    if (category === 'Staff Salary' || category === 'Staff Advance') {
        document.getElementById('field-staff-name').classList.remove('hidden');
    } else if (category === 'Maintenance') {
        document.getElementById('field-equipment-name').classList.remove('hidden');
    } else if (category === 'Supplies') {
        document.getElementById('field-supplies-name').classList.remove('hidden');
    } else if (category === 'Utilities') {
        document.getElementById('field-utilities-name').classList.remove('hidden');
    } else if (category === 'Rent') {
        document.getElementById('field-rent-name').classList.remove('hidden');
    } else if (category === 'Other') {
        document.getElementById('field-other-name').classList.remove('hidden');
    }
}

async function handleMoneyIn(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Saving...";

    const formData = new FormData(e.target);

    // Prepare Data for Google Sheet
    const dateVal = formData.get('date');
    const [y, m, d] = dateVal.split('-');
    const formattedDate = `${d}/${m}/${y}`;

    const entry = {
        action: 'log_transaction',
        admin: 'true',
        sessionToken: currentSessionToken,
        clientId: clientId,
        id: 'M-' + Date.now(),
        type: 'IN',
        date: formattedDate,
        category: formData.get('customerName'), // Maps to Col 3 (Category/Name)
        item: formData.get('serviceType'),      // Maps to Col 4 (Item/Service)
        amount: formData.get('amount'),
        method: formData.get('paymentMethod'),
        description: formData.get('description'),
        details: JSON.stringify({
            mobile: formData.get('mobile'),
            vehicleNo: formData.get('vehicleNumber'),
            vehicleType: formData.get('vehicleType')
        })
    };

    try {
        // Convert to URLSearchParams
        const params = new URLSearchParams(entry);
        await fetch(`${API_URL}?${params.toString()}`);

        e.target.reset();
        alert("Sale Recorded Successfully!");
        loadTransactions(); // Refresh list
    } catch (error) {
        alert("Failed to save entry");
        console.error(error);
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

async function handleMoneyOut(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerText;
    btn.disabled = true;
    btn.innerText = "Saving...";

    const formData = new FormData(e.target);
    const category = formData.get('category');

    // Determine specific item name based on category
    let specificItem = "";
    if (category === 'Staff Salary' || category === 'Staff Advance') specificItem = formData.get('staffName');
    else if (category === 'Maintenance') specificItem = formData.get('equipmentName');
    else if (category === 'Supplies') specificItem = formData.get('supplyName');
    else if (category === 'Utilities') specificItem = formData.get('utilityName');
    else if (category === 'Rent') specificItem = formData.get('rentName');
    else if (category === 'Other') specificItem = formData.get('otherName');

    const entry = {
        action: 'log_transaction',
        admin: 'true',
        sessionToken: currentSessionToken,
        clientId: clientId,
        id: 'E-' + Date.now(),
        type: 'OUT',
        date: formData.get('date') ? new Date(formData.get('date')).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
        category: category,
        item: specificItem,
        amount: formData.get('amount'),
        method: formData.get('paymentMethod'),
        description: formData.get('description'),
        details: "{}"
    };

    try {
        const params = new URLSearchParams(entry);
        await fetch(`${API_URL}?${params.toString()}`);

        e.target.reset();
        alert("Expense Recorded Successfully!");
        loadTransactions();
    } catch (error) {
        alert("Failed to save expense");
        console.error(error);
    } finally {
        btn.disabled = false;
        btn.innerText = originalText;
    }
}


function renderTransactionTable() {
    const tbody = document.getElementById('transactionsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    // Use filteredTransactions instead of manualTransactions
    if (filteredTransactions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-10 text-center text-slate-500">No records found for this date range.</td></tr>';
        return;
    }

    // Sort by timestamp desc
    const sorted = [...filteredTransactions].sort((a, b) => b.timestamp - a.timestamp);

    sorted.forEach(t => {
        const isInc = t.type === 'IN';
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors";

        // Parse details if it's a string
        let details = {};
        try {
            details = (typeof t.details === 'string') ? JSON.parse(t.details) : t.details;
        } catch (e) {
            details = {};
        }

        // --- Money In Logic ---
        // Details: Customer Name, Mobile, Date
        // Category/Service: Vehicle Type, Vehicle Number, Service Type
        // Amount: Payment Method, Amount

        // --- Money Out Logic ---
        // Details: Expense Category
        // Category/Service: Name (Item/Staff/etc)
        // Amount: Payment Method, Amount

        let colDetails = "";
        let colService = "";
        let colAmount = "";

        if (isInc) {
            // Money In
            colDetails = `
                <div class="font-medium text-slate-900 dark:text-slate-100">${t.category || 'Customer'}</div>
                <div class="text-xs text-slate-500">${details.mobile || t.mobile || '-'}</div>
                <div class="text-[10px] text-slate-400 mt-0.5">${t.date}</div>
            `;
            colService = `
                <div class="font-medium text-slate-800 dark:text-slate-200">${details.vehicleType || '-'}</div>
                <div class="text-xs text-slate-600 dark:text-slate-400 font-mono uppercase">${details.vehicleNo || '-'}</div>
                <div class="text-[10px] text-primary mt-0.5">${t.item || '-'}</div>
            `;
            colAmount = `
                <div class="font-bold ${isInc ? 'text-green-600' : 'text-red-600'}">₹${t.amount}</div>
                <div class="text-[10px] text-slate-400 uppercase tracking-wide">${t.method || 'Cash'}</div>
            `;
        } else {
            // Money Out
            colDetails = `
                 <div class="font-medium text-slate-900 dark:text-slate-100">${t.category || 'Expense'}</div>
            `;
            colService = `
                <div class="font-medium text-slate-800 dark:text-slate-200">${t.item || '-'}</div>
            `;
            colAmount = `
                <div class="font-bold ${isInc ? 'text-green-600' : 'text-red-600'}">₹${t.amount}</div>
                <div class="text-[10px] text-slate-400 uppercase tracking-wide">${t.method || 'Cash'}</div>
            `;
        }


        tr.innerHTML = `
             <td class="px-6 py-4">
                <span class="px-2 py-1 rounded ${isInc ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'} text-xs font-bold uppercase tracking-wide">
                    ${isInc ? 'Money In' : 'Money Out'}
                </span>
            </td>
            <td class="px-6 py-4">
                ${colDetails}
            </td>
            <td class="px-6 py-4">
                ${colService}
            </td>
             <td class="px-6 py-4">
                ${colAmount}
            </td>
             <td class="px-6 py-4 text-xs text-slate-500">
                ${t.description || '-'}
            </td>
        `;
        tbody.appendChild(tr);
    });
    updateTransactionStats(); // NEW: Update dashboard stats after rendering table
}

// --- NEW: Update Transaction Dashboard Stats ---
function updateTransactionStats() {
    const transNetBalance = document.getElementById('transNetBalance');
    const transInCount = document.getElementById('transInCount');
    const transInAmount = document.getElementById('transInAmount');
    const transInPercent = document.getElementById('transInPercent');
    const transOutCount = document.getElementById('transOutCount');
    const transOutAmount = document.getElementById('transOutAmount');
    const transOutPercent = document.getElementById('transOutPercent');

    if (!transNetBalance) return; // Guard

    let totalIn = 0;
    let totalOut = 0;
    let countIn = 0;
    let countOut = 0;

    filteredTransactions.forEach(t => {
        const amt = parseFloat(t.amount) || 0;
        if (t.type === 'IN') {
            totalIn += amt;
            countIn++;
        } else {
            totalOut += amt;
            countOut++;
        }
    });

    const net = totalIn - totalOut;
    const totalFlow = totalIn + totalOut;

    // Update DOM
    transNetBalance.innerText = '₹' + net.toLocaleString();
    transInCount.innerText = countIn;
    transInAmount.innerText = '₹' + totalIn.toLocaleString();
    transInPercent.innerText = totalFlow > 0 ? ((totalIn / totalFlow) * 100).toFixed(1) + '%' : '0%';

    transOutCount.innerText = countOut;
    transOutAmount.innerText = '₹' + totalOut.toLocaleString();
    transOutPercent.innerText = totalFlow > 0 ? ((totalOut / totalFlow) * 100).toFixed(1) + '%' : '0%';

    // Toggle colors based on profit/loss
    if (net >= 0) {
        transNetBalance.classList.add('text-blue-600');
        transNetBalance.classList.remove('text-red-600');
    } else {
        transNetBalance.classList.remove('text-blue-600');
        transNetBalance.classList.add('text-red-600');
    }
}


// --- Analytics Logic ---

async function fetchAnalytics() {
    // Get dates from the Analytics Header
    const dFromInput = document.getElementById('analyticsDateFrom');
    const dToInput = document.getElementById('analyticsDateTo');

    // Set default if empty (Today?) or leave empty
    if (!dFromInput.value || !dToInput.value) {
        const today = new Date().toISOString().split('T')[0];
        if (!dFromInput.value) dFromInput.value = today;
        if (!dToInput.value) dToInput.value = today;
    }

    const dFrom = dFromInput.value;
    const dTo = dToInput.value;

    try {
        // Reuse fetchBookings logic to get Online Data for this range
        // This updates 'allBookings' global with the filtered set
        await fetchBookings(dFrom, dTo);

        // fetchBookings calls calculateFinancials, but we can call it again if we want to be sure
        // calculateFinancials(dFrom, dTo) is called inside fetchBookings now.

        // We also need to fetch Manual Transactions to ensure we have the latest
        // But loadTransactions() is called on init. 
        // Ideally we should reload them too if we want "Real-time filter refresh"
        // But the prompt says "Data only selected date range pr show thavu joiye."
        // loadTransactions fetches ALL. filtering happens in calculateFinancials.

    } catch (error) {
        console.error("Error fetching analytics:", error);
    }
}

function calculateFinancials(startDateStr, endDateStr) {
    // 1. Online Revenue (from allBookings which is now fetched for DATE RANGE)
    // Note: allBookings is already filtered by the API call in fetchBookings
    const onlineRevenue = allBookings.reduce((sum, b) => {
        let val = parseFloat(b.parsedPrice) || parseFloat(b.price) || 0;
        if (val === 0 && b.serviceType) {
            const match = b.serviceType.match(/₹(\d+)/);
            if (match) val = parseInt(match[1]);
        }
        return sum + val;
    }, 0);
    const onlineCount = allBookings.length;

    // 2. Manual Transactions (Filter by Date Range)
    // Accept YYYY-MM-DD strings
    let dFrom = null;
    let dTo = null;
    if (startDateStr) {
        dFrom = new Date(startDateStr);
        dFrom.setHours(0, 0, 0, 0);
    }
    if (endDateStr) {
        dTo = new Date(endDateStr);
        dTo.setHours(0, 0, 0, 0);
    }

    // Helper to check range
    const isInRange = (dateStr) => {
        if (!dFrom || !dTo || !dateStr) return true; // Show all if no filter
        const [d, m, y] = dateStr.split('/');
        const checkDate = new Date(`${y}-${m}-${d}`);
        // Normalize time
        checkDate.setHours(0, 0, 0, 0);

        return checkDate >= dFrom && checkDate <= dTo;
    };

    const manualInTrans = manualTransactions.filter(t => t.type === 'IN' && isInRange(t.date));
    const manualInRevenue = manualInTrans.reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
    const manualInCount = manualInTrans.length;

    // 3. Manual OUT (Expenses)
    const manualOutTrans = manualTransactions.filter(t => t.type === 'OUT' && isInRange(t.date));
    const manualOutExpense = manualOutTrans.reduce((sum, t) => sum + parseFloat(t.amount || 0), 0);
    const manualOutCount = manualOutTrans.length;

    // 4. Calculate Totals
    const totalBookingsCount = onlineCount + manualInCount;

    // Calculate Pending vs Completed for Online Bookings
    const onlineCompletedList = allBookings.filter(b => {
        const s = (b.status || "").toLowerCase();
        return s.includes("complet") || s.includes("done");
    });
    const onlineCompletedCount = onlineCompletedList.length;
    const onlinePendingCount = onlineCount - onlineCompletedCount;

    // Manual Transactions are treated as completed
    const totalCompletedCount = onlineCompletedCount + manualInCount;
    const totalPendingCount = onlinePendingCount;

    // 5. Calculate Revenue and Percentages
    const totalRevenue = onlineRevenue + manualInRevenue - manualOutExpense;
    const totalIncomeBeforeExpense = onlineRevenue + manualInRevenue;

    const onlinePercent = totalIncomeBeforeExpense > 0
        ? ((onlineRevenue / totalIncomeBeforeExpense) * 100).toFixed(1)
        : '0';
    const manualPercent = totalIncomeBeforeExpense > 0
        ? ((manualInRevenue / totalIncomeBeforeExpense) * 100).toFixed(1)
        : '0';

    // --- DOM Updates ---

    // 1. Financial Cards
    const safeSetText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
    };

    safeSetText('finTotalRevenue', '₹' + totalRevenue.toLocaleString());
    safeSetText('finOnlineIncome', '₹' + onlineRevenue.toLocaleString());
    safeSetText('finManualIncome', '₹' + manualInRevenue.toLocaleString());
    safeSetText('finOfflineExpense', '₹' + manualOutExpense.toLocaleString());
    safeSetText('finOnlinePercent', onlinePercent + '%');
    safeSetText('finManualPercent', manualPercent + '%');

    // 2. Analytics Breakdown
    safeSetText('analyticsTotal', totalBookingsCount.toLocaleString());
    safeSetText('analyticsPending', totalPendingCount.toLocaleString());
    safeSetText('analyticsCompleted', totalCompletedCount.toLocaleString());

    safeSetText('analyticsOnlineCount', onlineCount.toLocaleString());
    safeSetText('analyticsManualCount', manualInCount.toLocaleString());
    safeSetText('analyticsManualOutCount', manualOutCount.toLocaleString());

    // Render consolidated table
    renderConsolidatedTable(startDateStr, endDateStr);
}

// Helper function to format date and time display
function formatDateTime(dateStr, timeStr, timestamp) {
    // Parse DD/MM/YYYY format
    if (!dateStr || dateStr === 'N/A') return 'N/A';

    const parts = dateStr.split('/');
    if (parts.length !== 3) return dateStr;

    const [d, m, y] = parts.map(p => parseInt(p.trim()));
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    let timeDisplay = '';

    // Try to get time from timeStr (for online bookings)
    if (timeStr && timeStr !== 'Any Time' && timeStr !== 'N/A') {
        timeDisplay = timeStr;
    }
    // Try to extract from timestamp (for manual entries)
    else if (timestamp) {
        const date = new Date(timestamp);
        const hours = date.getHours();
        const minutes = date.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        const displayHours = hours % 12 || 12;
        timeDisplay = `${displayHours}:${minutes} ${ampm}`;
    } else {
        timeDisplay = 'Any Time';
    }

    return `${d} ${monthNames[m - 1]} ${y} — ${timeDisplay}`;
}

function renderConsolidatedTable(dFrom, dTo) {
    const tbody = document.getElementById('consolidatedTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    // Get date filters from consolidated date pickers
    const consolidatedFromInput = document.getElementById('consolidatedDateFrom');
    const consolidatedToInput = document.getElementById('consolidatedDateTo');

    // Use consolidated date pickers if available, otherwise fall back to daily booking dates
    let fromDate = null;
    let toDate = null;

    if (consolidatedFromInput && consolidatedFromInput.value) {
        fromDate = new Date(consolidatedFromInput.value);
        fromDate.setHours(0, 0, 0, 0);
    } else if (dFrom) {
        fromDate = new Date(dFrom);
        fromDate.setHours(0, 0, 0, 0);
    }

    if (consolidatedToInput && consolidatedToInput.value) {
        toDate = new Date(consolidatedToInput.value);
        toDate.setHours(23, 59, 59, 999);
    } else if (dTo) {
        toDate = new Date(dTo);
        toDate.setHours(23, 59, 59, 999);
    }

    // Helper to check if date is in range
    const isInRange = (dateStr) => {
        if (!fromDate || !toDate || !dateStr) return true;
        const parts = dateStr.split('/');
        if (parts.length !== 3) return false;
        const [d, m, y] = parts.map(p => p.trim());
        const checkDate = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
        checkDate.setHours(0, 0, 0, 0);
        return checkDate >= fromDate && checkDate <= toDate;
    };

    // Normalize Online Bookings
    const normalizedOnline = allBookings.map(b => {
        let price = parseFloat(b.parsedPrice) || parseFloat(b.price) || 0;
        if (price === 0 && b.serviceType) {
            const match = b.serviceType.match(/₹(\d+)/);
            if (match) price = parseInt(match[1]);
        }
        return {
            name: b.name || 'Anonymous',
            service: b.serviceType || 'Standard Wash',
            address: b.address || 'N/A',
            date: b.date || 'N/A',
            timeSlot: b.timeSlot || 'Any Time',
            amount: price,
            status: b.status || 'Pending',
            source: 'Website Online Booking',
            sourceType: 'online',
            entryType: 'Booking',
            description: b.notes || '-',
            dataOrigin: 'Online System',
            referenceId: b.bookingId || 'N/A',
            timestamp: b.timestamp || Date.now(),
            raw: b
        };
    });

    // Normalize Manual Transactions (Both IN and OUT)
    const normalizedManual = manualTransactions
        .filter(t => isInRange(t.date))
        .map(t => {
            // For Manual IN: use customer name from category
            // For Manual OUT: use category as the "name"
            let displayName = t.category || 'Unknown';

            // Parse details for additional info
            let details = {};
            try {
                details = (typeof t.details === 'string') ? JSON.parse(t.details) : t.details;
            } catch (e) {
                details = {};
            }

            // For IN transactions, try to get customer name
            if (t.type === 'IN' && details.mobile) {
                displayName = t.category || 'Customer';
            }

            // Determine entry type and data origin
            const isIncome = t.type === 'IN';
            const entryType = isIncome ? 'Manual Entry' : 'Expense';

            return {
                name: displayName,
                service: t.item || t.category || 'N/A',
                address: 'Offline Entry',
                date: t.date || 'N/A',
                amount: parseFloat(t.amount) || 0,
                status: t.type, // 'IN' or 'OUT' as status
                source: t.type === 'IN' ? 'Manual IN' : 'Manual OUT',
                sourceType: 'manual',
                entryType: entryType,
                description: t.description || '-',
                dataOrigin: 'Offline Admin Entry',
                referenceId: t.id || 'N/A',
                timestamp: t.timestamp || Date.now(),
                raw: t
            };
        });

    // Combine and sort by date (most recent first)
    const combined = [...normalizedOnline, ...normalizedManual];

    // Sort by timestamp descending
    combined.sort((a, b) => {
        // Parse dates for proper sorting
        const parseDate = (dateStr) => {
            if (!dateStr || dateStr === 'N/A') return 0;
            const parts = dateStr.split('/');
            if (parts.length !== 3) return 0;
            const [d, m, y] = parts.map(p => parseInt(p.trim()));
            return new Date(y, m - 1, d).getTime();
        };

        const dateA = parseDate(a.date);
        const dateB = parseDate(b.date);
        return dateB - dateA; // Descending order
    });

    if (combined.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="px-6 py-10 text-center text-gray-500">No records for this range.</td></tr>';
        return;
    }

    combined.forEach(item => {
        const isOnline = item.sourceType === 'online';
        const isManualIn = item.sourceType === 'manual' && item.status === 'IN';
        const isManualOut = item.sourceType === 'manual' && item.status === 'OUT';

        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all duration-150";

        // Determine status display and color
        let statusDisplay = item.status;
        let statusClass = '';

        if (isOnline) {
            const isCompleted = item.status.toLowerCase().includes('complet') || item.status.toLowerCase().includes('done');
            statusClass = isCompleted
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border border-amber-200 dark:border-amber-800';
            statusDisplay = isCompleted ? 'Completed' : 'Pending';
        } else if (isManualIn) {
            statusClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800';
            statusDisplay = 'Money IN';
        } else if (isManualOut) {
            statusClass = 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800';
            statusDisplay = 'Money OUT';
        }

        // Source badge styling
        let sourceBadgeClass = '';
        let sourceIcon = '';

        if (isOnline) {
            sourceBadgeClass = 'text-blue-700 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-800';
            sourceIcon = 'language';
        } else if (isManualIn) {
            sourceBadgeClass = 'text-orange-700 bg-orange-50 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-200 dark:border-orange-800';
            sourceIcon = 'add_circle';
        } else {
            sourceBadgeClass = 'text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800';
            sourceIcon = 'remove_circle';
        }

        // Format date and time
        const formattedDateTime = formatDateTime(item.date, item.timeSlot, item.timestamp);

        tr.innerHTML = `
            <td class="px-6 py-4">
                <div class="flex items-center space-x-3">
                    <div class="w-9 h-9 rounded-full ${isOnline ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700' : isManualIn ? 'bg-orange-100 dark:bg-orange-900/40 text-orange-700' : 'bg-red-100 dark:bg-red-900/40 text-red-700'} flex items-center justify-center text-xs font-bold shadow-sm">
                        ${(item.name || "U").substring(0, 2).toUpperCase()}
                    </div>
                    <span class="font-semibold text-sm text-slate-800 dark:text-slate-200">${item.name}</span>
                </div>
            </td>
            <td class="px-6 py-4">
                <span class="text-sm font-medium text-slate-700 dark:text-slate-300">${item.service}</span>
            </td>
            <td class="px-6 py-4">
                <span class="text-xs text-slate-600 dark:text-slate-400 ${item.address === 'Offline Entry' ? 'italic font-medium' : ''}">${item.address}</span>
            </td>
            <td class="px-6 py-4">
                <span class="text-sm font-medium text-slate-700 dark:text-slate-300">${formattedDateTime}</span>
            </td>
            <td class="px-6 py-4">
                <span class="font-bold text-sm text-slate-800 dark:text-slate-200">₹${item.amount.toLocaleString()}</span>
            </td>
            <td class="px-6 py-4">
                <span class="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusClass}">
                    ${statusDisplay}
                </span>
            </td>
            <td class="px-6 py-4">
                <div class="flex items-center space-x-1.5 text-xs font-semibold ${sourceBadgeClass} px-2.5 py-1 rounded-md w-fit">
                    <span class="material-symbols-outlined text-sm">${sourceIcon}</span>
                    <span>${item.source}</span>
                </div>
            </td>
            <td class="px-6 py-4">
                <span class="text-xs text-slate-600 dark:text-slate-400 ${item.description === '-' ? 'italic text-slate-400' : ''}">${item.description}</span>
            </td>
            <td class="px-6 py-4">
                <span class="text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">${item.referenceId}</span>
            </td>
        `;
        tbody.appendChild(tr);
    });
}


// Helper function to refresh consolidated table
function refreshConsolidatedTable() {
    // This is called by "Refresh" button in Analytics/Consolidated view
    // Now it should just trigger fetchAnalytics which does everything
    fetchAnalytics();
}

// Helper function to export consolidated data to Excel
function exportConsolidatedToExcel() {
    const consolidatedFromInput = document.getElementById('consolidatedDateFrom');
    const consolidatedToInput = document.getElementById('consolidatedDateTo');

    let fromDate = null;
    let toDate = null;

    if (consolidatedFromInput && consolidatedFromInput.value) {
        fromDate = new Date(consolidatedFromInput.value);
        fromDate.setHours(0, 0, 0, 0);
    }

    if (consolidatedToInput && consolidatedToInput.value) {
        toDate = new Date(consolidatedToInput.value);
        toDate.setHours(23, 59, 59, 999);
    }

    // Helper to check if date is in range
    const isInRange = (dateStr) => {
        if (!fromDate || !toDate || !dateStr) return true;
        const parts = dateStr.split('/');
        if (parts.length !== 3) return false;
        const [d, m, y] = parts.map(p => p.trim());
        const checkDate = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
        checkDate.setHours(0, 0, 0, 0);
        return checkDate >= fromDate && checkDate <= toDate;
    };

    // Prepare Online Bookings Data (All 11 columns)
    const onlineData = allBookings.map(b => {
        let price = parseFloat(b.parsedPrice) || parseFloat(b.price) || 0;
        if (price === 0 && b.serviceType) {
            const match = b.serviceType.match(/₹(\d+)/);
            if (match) price = parseInt(match[1]);
        }
        return {
            "Guest Name": b.name || 'Anonymous',
            "Service / Category": b.serviceType || 'Standard Wash',
            "Address": b.address || 'N/A',
            "Date": b.date || 'N/A',
            "Amount (₹)": price,
            "Status": b.status || 'Pending',
            "Source": "Website Online Booking",
            "Entry Type": "Booking",
            "Description / Notes": b.notes || '-',
            "Data Origin": "Online System",
            "Reference ID": b.bookingId || 'N/A',
            "Mobile": b.mobile || 'N/A',
            "Time Slot": b.timeSlot || 'Any Time',
            "Pickup/Drop": b.pickupDrop || 'NO'
        };
    });

    // Prepare Manual IN Data (All 11 columns)
    const manualInData = manualTransactions
        .filter(t => t.type === 'IN' && isInRange(t.date))
        .map(t => {
            let details = {};
            try {
                details = (typeof t.details === 'string') ? JSON.parse(t.details) : t.details;
            } catch (e) {
                details = {};
            }

            return {
                "Guest Name": t.category || 'Customer',
                "Service / Category": t.item || 'N/A',
                "Address": "Offline Entry",
                "Date": t.date || 'N/A',
                "Amount (₹)": parseFloat(t.amount) || 0,
                "Status": "Money IN",
                "Source": "Manual IN",
                "Entry Type": "Manual Entry",
                "Description / Notes": t.description || '-',
                "Data Origin": "Offline Admin Entry",
                "Reference ID": t.id || 'N/A',
                "Mobile": details.mobile || 'N/A',
                "Vehicle Number": details.vehicleNo || 'N/A',
                "Vehicle Type": details.vehicleType || 'N/A',
                "Payment Method": t.method || 'Cash'
            };
        });

    // Prepare Manual OUT Data (All 11 columns)
    const manualOutData = manualTransactions
        .filter(t => t.type === 'OUT' && isInRange(t.date))
        .map(t => {
            return {
                "Guest Name": t.category || 'Expense',
                "Service / Category": t.item || t.category || 'N/A',
                "Address": "Offline Entry",
                "Date": t.date || 'N/A',
                "Amount (₹)": parseFloat(t.amount) || 0,
                "Status": "Money OUT",
                "Source": "Manual OUT",
                "Entry Type": "Expense",
                "Description / Notes": t.description || '-',
                "Data Origin": "Offline Admin Entry",
                "Reference ID": t.id || 'N/A',
                "Expense Category": t.category || 'N/A',
                "Payment Method": t.method || 'Cash'
            };
        });

    // Create workbook
    const wb = XLSX.utils.book_new();

    // Add Online Bookings Sheet
    if (onlineData.length > 0) {
        const wsOnline = XLSX.utils.json_to_sheet(onlineData);
        const wscolsOnline = Object.keys(onlineData[0]).map(k => ({ wch: 20 }));
        wsOnline['!cols'] = wscolsOnline;
        XLSX.utils.book_append_sheet(wb, wsOnline, "Online Bookings");
    } else {
        const wsOnline = XLSX.utils.json_to_sheet([{ "Note": "No Online Bookings in Selected Range" }]);
        XLSX.utils.book_append_sheet(wb, wsOnline, "Online Bookings");
    }

    // Add Manual IN Sheet
    if (manualInData.length > 0) {
        const wsManualIn = XLSX.utils.json_to_sheet(manualInData);
        const wscolsManualIn = Object.keys(manualInData[0]).map(k => ({ wch: 20 }));
        wsManualIn['!cols'] = wscolsManualIn;
        XLSX.utils.book_append_sheet(wb, wsManualIn, "Manual IN (Sales)");
    } else {
        const wsManualIn = XLSX.utils.json_to_sheet([{ "Note": "No Manual IN entries in Selected Range" }]);
        XLSX.utils.book_append_sheet(wb, wsManualIn, "Manual IN (Sales)");
    }

    // Add Manual OUT Sheet
    if (manualOutData.length > 0) {
        const wsManualOut = XLSX.utils.json_to_sheet(manualOutData);
        const wscolsManualOut = Object.keys(manualOutData[0]).map(k => ({ wch: 20 }));
        wsManualOut['!cols'] = wscolsManualOut;
        XLSX.utils.book_append_sheet(wb, wsManualOut, "Manual OUT (Expenses)");
    } else {
        const wsManualOut = XLSX.utils.json_to_sheet([{ "Note": "No Manual OUT entries in Selected Range" }]);
        XLSX.utils.book_append_sheet(wb, wsManualOut, "Manual OUT (Expenses)");
    }

    // Generate filename with date range
    let filename = "Consolidated_Bookings";
    if (fromDate && toDate) {
        const formatDate = (date) => {
            const d = String(date.getDate()).padStart(2, '0');
            const m = String(date.getMonth() + 1).padStart(2, '0');
            const y = date.getFullYear();
            return `${d}-${m}-${y}`;
        };
        filename += `_${formatDate(fromDate)}_to_${formatDate(toDate)}`;
    }
    filename += ".xlsx";

    // Save file
    XLSX.writeFile(wb, filename);
}

// Initialize consolidated date pickers when analytics tab is loaded
function initConsolidatedDatePickers() {
    const consolidatedFromInput = document.getElementById('consolidatedDateFrom');
    const consolidatedToInput = document.getElementById('consolidatedDateTo');

    if (consolidatedFromInput && consolidatedToInput) {
        const today = new Date();
        consolidatedFromInput.valueAsDate = today;
        consolidatedToInput.valueAsDate = today;

        // Auto-refresh on date change
        consolidatedFromInput.addEventListener('change', refreshConsolidatedTable);
        consolidatedToInput.addEventListener('change', refreshConsolidatedTable);
    }
}



// Event Listeners for Sequential Flow (Login)
if (adminPasswordInput) {
    adminPasswordInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter") verifyPassAndSendOtp();
    });
}

document.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
        const otpInput = document.getElementById('adminOtp');
        if (otpInput && document.activeElement === otpInput) {
            verifyOtpStep();
        }
    }
});

// ========================================
// MAINTENANCE DASHBOARD FUNCTIONS
// ========================================

// Load maintenance slots from Google Sheets
async function loadMaintenanceSlots() {
    try {
        const response = await fetch(`${API_URL}?action=get_maintenance&admin=true&sessionToken=${currentSessionToken}&clientId=${clientId}`);
        const result = await response.json();
        if (result.success) {
            maintenanceSlots = result.slots || [];
            renderMaintenanceTable();
        }
    } catch (e) {
        console.error("Failed to load maintenance slots", e);
    }
}

// Handle maintenance form submission
async function handleMaintenanceAdd(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);

    const data = {
        action: 'add_maintenance',
        date: formData.get('date'),
        startTime: formData.get('startTime'),
        endTime: formData.get('endTime'),
        description: formData.get('description'),
        status: 'Active',
        sessionToken: currentSessionToken,
        clientId: clientId
    };

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams(data)
        });
        const result = await response.json();

        if (result.success) {
            alert('✅ Maintenance slot added successfully!');
            form.reset();
            loadMaintenanceSlots();
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error adding maintenance:', error);
        alert('❌ Failed to add maintenance slot');
    }
}

// Render maintenance table
function renderMaintenanceTable() {
    const tbody = document.getElementById('maintenanceTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (maintenanceSlots.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="px-6 py-10 text-center text-slate-500">No maintenance slots scheduled</td></tr>';
        return;
    }

    // Sort by date descending (latest first)
    const sorted = [...maintenanceSlots].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    sorted.forEach(slot => {
        const isActive = slot.status === 'Active';
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors";

        // Format date for display
        const displayDate = slot.date || 'N/A';
        const displayTime = `${slot.startTime || 'N/A'} - ${slot.endTime || 'N/A'}`;
        const displayCreated = slot.timestamp ? new Date(slot.timestamp).toLocaleString() : 'N/A';

        tr.innerHTML = `
            <td class="px-6 py-4 font-medium text-slate-800 dark:text-slate-200">${displayDate}</td>
            <td class="px-6 py-4 text-slate-700 dark:text-slate-300">${displayTime}</td>
            <td class="px-6 py-4 text-slate-600 dark:text-slate-400">${slot.description || '-'}</td>
            <td class="px-6 py-4">
                <span class="px-2.5 py-1 rounded-full text-xs font-bold uppercase ${isActive ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-800' : 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400 border border-gray-200 dark:border-gray-800'}">
                    ${slot.status}
                </span>
            </td>
            <td class="px-6 py-4 text-xs text-slate-500 dark:text-slate-400">${displayCreated}</td>
            <td class="px-6 py-4 text-center">
                ${isActive ? `
                    <button onclick="toggleMaintenanceStatus('${slot.id}')" 
                        class="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 font-semibold text-xs transition-colors">
                        Deactivate
                    </button>
                ` : `
                    <button onclick="toggleMaintenanceStatus('${slot.id}')" 
                        class="text-green-600 hover:text-green-700 dark:text-green-400 dark:hover:text-green-300 font-semibold text-xs transition-colors">
                        Activate
                    </button>
                `}
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Toggle maintenance status
async function toggleMaintenanceStatus(id) {
    if (!confirm('Are you sure you want to change the status of this maintenance slot?')) {
        return;
    }

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            body: new URLSearchParams({
                action: 'toggle_maintenance_status',
                id: id,
                sessionToken: currentSessionToken,
                clientId: clientId
            })
        });
        const result = await response.json();

        if (result.success) {
            loadMaintenanceSlots();
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error toggling status:', error);
        alert('❌ Failed to update status');
    }
}

// Toggle maintenance form visibility
function toggleMaintenanceForm() {
    const container = document.getElementById('maintenanceFormContainer');
    if (container) {
        if (container.classList.contains('hidden')) {
            container.classList.remove('hidden');
        } else {
            container.classList.add('hidden');
        }
    }
}

// ========================================
// SIDEBAR TOGGLE
// ========================================

function toggleSidebar() {
    const sidebar = document.getElementById('adminSidebar');
    const mainContent = document.getElementById('mainContent');
    const overlay = document.getElementById('sidebarOverlay');
    const isMobile = window.innerWidth < 768; // Tailwind md breakpoint

    if (isMobile) {
        // Mobile Logic
        const isOpen = sidebar.style.transform === 'translateX(0px)' || sidebar.classList.contains('translate-x-0');

        // We use classes for simpler Tailwind integration
        // Default state (hidden): -translate-x-full
        // Open state: translate-x-0

        if (sidebar.classList.contains('-translate-x-full')) {
            // OPEN
            sidebar.classList.remove('-translate-x-full');
            sidebar.classList.add('translate-x-0');
            overlay.classList.remove('hidden');
            setTimeout(() => overlay.classList.remove('opacity-0'), 10);
            setTimeout(() => overlay.classList.add('opacity-100'), 10);
        } else {
            // CLOSE
            sidebar.classList.remove('translate-x-0');
            sidebar.classList.add('-translate-x-full');
            overlay.classList.remove('opacity-100');
            overlay.classList.add('opacity-0');
            setTimeout(() => overlay.classList.add('hidden'), 300);
        }
    } else {
        // Desktop Logic
        // By default sidebar has 'md:translate-x-0' and main has 'md:ml-64'
        // To close, we override these.

        if (sidebar.classList.contains('md:translate-x-0')) {
            // It's OPEN (default), so CLOSE it
            sidebar.classList.remove('md:translate-x-0');
            sidebar.classList.add('-translate-x-full');

            mainContent.classList.remove('md:ml-64');
            mainContent.classList.add('ml-0');
        } else {
            // It's CLOSED, so OPEN it
            sidebar.classList.remove('-translate-x-full');
            sidebar.classList.add('md:translate-x-0');

            mainContent.classList.remove('ml-0');
            mainContent.classList.add('md:ml-64');
        }
    }
}

