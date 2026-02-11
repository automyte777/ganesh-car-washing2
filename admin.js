const API_URL = "https://script.google.com/macros/s/AKfycbzXPsITL6s7Zt_nTXYch_YLZIYlXqPKYX-Jss5bUh_J34ZBV2NFv9XU6TCbf0OTeSl6/exec";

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
        'transactions': document.getElementById('viewTransactions')
    };

    const navs = {
        'daily': document.getElementById('navDaily'),
        'analytics': document.getElementById('navAnalytics'),
        'transactions': document.getElementById('navTransactions')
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

async function fetchBookings() {
    const tableBody = document.getElementById('bookingTableBody');
    const tableLoading = document.getElementById('tableLoading');

    // Retrieve dates
    const dFromInput = document.getElementById('filterDateFrom');
    const dToInput = document.getElementById('filterDateTo');

    if (!dFromInput || !dToInput) {
        console.error("Date inputs not found!");
        return;
    }

    const dFrom = dFromInput.value;
    const dTo = dToInput.value;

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
            calculateFinancials();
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
    try {
        const response = await fetch(`${API_URL}?action=get_analytics&admin=true&sessionToken=${currentSessionToken}&clientId=${clientId}`);
        const result = await response.json();

        if (result.success) {
            // Update UI with Server Data (Online Bookings)
            if (document.getElementById('analyticsTotal')) document.getElementById('analyticsTotal').innerText = (result.totalBookings || 0).toLocaleString();
            if (document.getElementById('analyticsPending')) document.getElementById('analyticsPending').innerText = (result.totalPending || 0).toLocaleString();
            if (document.getElementById('analyticsCompleted')) document.getElementById('analyticsCompleted').innerText = (result.totalCompleted || 0).toLocaleString();

            // Financials
            const onlineRevenue = result.estimatedRevenue || 0; // Currently 0 from backend until price logic is fixed there

            // Calculate ALL TIME Manual Income & Count
            const manualInTrans = manualTransactions.filter(t => t.type === 'IN');
            const manualIn = manualInTrans.reduce((sum, t) => sum + t.amount, 0);
            const manualInCount = manualInTrans.length;

            const onlineCount = result.totalBookings || 0;
            const totalRevenue = onlineRevenue + manualIn;
            const totalBookingsCount = onlineCount + manualInCount;

            if (document.getElementById('finTotalRevenue')) document.getElementById('finTotalRevenue').innerText = '₹' + totalRevenue.toLocaleString();
            if (document.getElementById('finOnlineIncome')) document.getElementById('finOnlineIncome').innerText = '₹' + onlineRevenue.toLocaleString();
            if (document.getElementById('finManualIncome')) document.getElementById('finManualIncome').innerText = '₹' + manualIn.toLocaleString();

            // Update Analytics Breakdown (All Time)
            if (document.getElementById('analyticsTotal')) document.getElementById('analyticsTotal').innerText = totalBookingsCount.toLocaleString();
            if (document.getElementById('analyticsOnlineCount')) document.getElementById('analyticsOnlineCount').innerText = onlineCount.toLocaleString();
            if (document.getElementById('analyticsManualCount')) document.getElementById('analyticsManualCount').innerText = manualInCount.toLocaleString();

            // Just refresh table for whatever is in datepicker for now to avoid empty table
            // Just refresh table for whatever is in datepicker for now to avoid empty table
            const filterDateObj = (datePickerFrom && datePickerFrom.valueAsDate) || new Date();
            const d = String(filterDateObj.getDate()).padStart(2, '0');
            const m = String(filterDateObj.getMonth() + 1).padStart(2, '0');
            const y = filterDateObj.getFullYear();
            const dateStr = `${d} /${m}/${y} `;
            renderConsolidatedTable(dateStr);
        }
    } catch (error) {
        console.error("Error fetching analytics:", error);
    }
}

function calculateFinancials() {
    // 1. Online Revenue (from allBookings which is now fetched for DATE RANGE)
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
    const dFrom = datePickerFrom.valueAsDate;
    const dTo = datePickerTo.valueAsDate;

    // Helper to check range
    const isInRange = (dateStr) => {
        if (!dFrom || !dTo || !dateStr) return true; // Show all if no filter
        const [d, m, y] = dateStr.split('/');
        const checkDate = new Date(`${y} -${m} -${d} `);
        // Normalize time
        checkDate.setHours(0, 0, 0, 0);
        dFrom.setHours(0, 0, 0, 0);
        dTo.setHours(0, 0, 0, 0);

        return checkDate >= dFrom && checkDate <= dTo;
    };

    const manualInTrans = manualTransactions.filter(t => t.type === 'IN' && isInRange(t.date));
    const manualInRevenue = manualInTrans.reduce((sum, t) => sum + t.amount, 0);
    const manualInCount = manualInTrans.length;

    const totalRevenue = onlineRevenue + manualInRevenue;
    const totalBookingsCount = onlineCount + manualInCount;

    // Update Financial Cards if they exist (View 2)
    if (document.getElementById('finTotalRevenue')) document.getElementById('finTotalRevenue').innerText = '₹' + totalRevenue.toLocaleString();
    if (document.getElementById('finOnlineIncome')) document.getElementById('finOnlineIncome').innerText = '₹' + onlineRevenue.toLocaleString();
    if (document.getElementById('finManualIncome')) document.getElementById('finManualIncome').innerText = '₹' + manualInRevenue.toLocaleString();

    // Update Analytics Breakdown (View 2)
    if (document.getElementById('analyticsTotal')) document.getElementById('analyticsTotal').innerText = totalBookingsCount.toLocaleString();
    if (document.getElementById('analyticsOnlineCount')) document.getElementById('analyticsOnlineCount').innerText = onlineCount.toLocaleString();
    if (document.getElementById('analyticsManualCount')) document.getElementById('analyticsManualCount').innerText = manualInCount.toLocaleString();

    renderConsolidatedTable(dFrom, dTo);
}

function renderConsolidatedTable(dFrom, dTo) {
    const tbody = document.getElementById('consolidatedTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    // Helper to check range (scope issue, redefining)
    const isInRange = (dateStr) => {
        if (!dFrom || !dTo || !dateStr) return true;
        const [d, m, y] = dateStr.split('/');
        const checkDate = new Date(`${y} -${m} -${d} `);
        checkDate.setHours(0, 0, 0, 0);
        const from = new Date(dFrom); from.setHours(0, 0, 0, 0);
        const to = new Date(dTo); to.setHours(0, 0, 0, 0);
        return checkDate >= from && checkDate <= to;
    };

    const normalizedOnline = allBookings.map(b => {
        let price = parseFloat(b.parsedPrice) || parseFloat(b.price) || 0;
        if (price === 0 && b.serviceType) {
            const match = b.serviceType.match(/₹(\d+)/);
            if (match) price = parseInt(match[1]);
        }
        return {
            name: b.name,
            date: b.date,
            status: b.status || 'Pending',
            amount: price,
            source: 'Online',
            raw: b
        };
    });

    // Only manual transactions need filtering here as online are already API filtered
    const normalizedManual = manualTransactions
        .filter(t => t.type === 'IN' && isInRange(t.date))
        .map(t => ({
            name: t.name,
            date: t.date,
            status: 'Completed',
            amount: t.amount,
            source: 'Manual',
            raw: t
        }));

    const combined = [...normalizedOnline, ...normalizedManual];

    // Sort combined by date desc (optional) or keep as is

    if (combined.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-10 text-center text-gray-500">No records for this range.</td></tr>';
        return;
    }

    combined.forEach(item => {
        const isOnline = item.source === 'Online';
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors";

        tr.innerHTML = `
    < td class="px-6 py-4" >
        <div class="flex items-center space-x-3">
            <div class="w-8 h-8 rounded-full ${isOnline ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600' : 'bg-orange-100 dark:bg-orange-900/40 text-orange-600'}  flex items-center justify-center text-xs font-bold">
                ${(item.name || "U").substring(0, 2).toUpperCase()}
            </div>
            <span class="font-medium">${item.name || 'Unknown'}</span>
        </div>
            </td >
            <td class="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">${item.date}</td>
            <td class="px-6 py-4">
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${item.status.toLowerCase().includes('complet') ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}">
                    ${item.status}
                </span>
            </td>
            <td class="px-6 py-4 font-bold text-sm">₹${item.amount}</td>
            <td class="px-6 py-4">
                <div class="flex items-center space-x-1.5 text-xs font-medium ${isOnline ? 'text-blue-600 bg-blue-50 dark:bg-blue-900/20' : 'text-slate-600 bg-slate-100 dark:bg-slate-800'} px-2 py-1 rounded w-fit">
                    <span class="material-symbols-outlined text-xs">${isOnline ? 'language' : 'edit_note'}</span>
                    <span>${item.source}</span>
                </div>
            </td>
`;
        tbody.appendChild(tr);
    });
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
