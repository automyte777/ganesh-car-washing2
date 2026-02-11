// 🚀 Ganesh Car Washing - Complete Google Apps Script
// This script handles: Authentication, Bookings, Manual Entries (Money In/Out), Analytics

// --- EMAIL AUTHORIZATION FUNCTION ---
// Run this function ONCE to grant email permissions
function authorizeEmail() {
  try {
    MailApp.sendEmail(Session.getActiveUser().getEmail(), "Email Permission Test", "Email access authorized successfully!");
    Logger.log("✅ Email permission granted!");
    return "Success! Email is now authorized.";
  } catch (e) {
    Logger.log("❌ Email authorization failed: " + e.toString());
    return "Failed: " + e.toString();
  }
}

// --- CONFIGURATION ---
const SHEET_ID = "YOUR_SPREADSHEET_ID_HERE";
const SHEET_NAME = "Sheet1"; // Main bookings sheet
const ADMIN_EMAIL = "ganeshcarwashingcenter@gmail.com";

// --- Helper to check/update activity and verify session ---
function checkSession(userToken, clientId) {
  const props = PropertiesService.getScriptProperties();
  const savedToken = props.getProperty('ACTIVE_SESSION_TOKEN');
  const savedClientId = props.getProperty('ACTIVE_CLIENT_ID');
  const lastActivity = parseInt(props.getProperty('LAST_ACTIVITY') || "0");
  const now = new Date().getTime();
  const timeout = 5 * 60 * 1000; // 5 minutes

  if (!savedToken || userToken !== savedToken) return { success: false, message: "Invalid session" };
  if (clientId && savedClientId !== clientId) return { success: false, message: "Logged in on another device" };
  if (now - lastActivity > timeout) {
    props.deleteProperty('ACTIVE_SESSION_TOKEN');
    return { success: false, message: "Session expired due to inactivity" };
  }

  props.setProperty('LAST_ACTIVITY', now.toString());
  return { success: true };
}

// --- POST HANDLER ---
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);

  try {
    const sheet = namingStrategy();
    const action = e.parameter.action;

    // --- ADMIN AUTH ACTIONS ---
    
    // 0. Check Active Session (Pre-Login check)
    if (action === "check_active_session") {
      const clientId = e.parameter.clientId;
      const props = PropertiesService.getScriptProperties();
      const lastActivity = parseInt(props.getProperty('LAST_ACTIVITY') || "0");
      const activeToken = props.getProperty('ACTIVE_SESSION_TOKEN');
      const activeClientId = props.getProperty('ACTIVE_CLIENT_ID');
      const now = new Date().getTime();

      if (activeToken && activeClientId !== clientId && (now - lastActivity < 5 * 60 * 1000)) {
        return ContentService.createTextOutput(JSON.stringify({ hasActiveSession: true }))
          .setMimeType(ContentService.MimeType.JSON);
      }
      return ContentService.createTextOutput(JSON.stringify({ hasActiveSession: false }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 1. Send Login OTP (6-digit)
    if (action === "send_login_otp") {
      const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
      const props = PropertiesService.getScriptProperties();
      props.setProperty('ADMIN_OTP', otp);
      props.setProperty('OTP_TIME', new Date().getTime().toString());
      
      try {
        MailApp.sendEmail(ADMIN_EMAIL, "Ganesh Car Washing - Admin Login OTP", 
          "Your 6-digit Admin Login OTP is: " + otp + "\n\nThis OTP is valid for 1 minute.");
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "OTP Sent to " + ADMIN_EMAIL }))
          .setMimeType(ContentService.MimeType.JSON);
      } catch (emailError) {
        // If email fails, still return success with OTP for debugging
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Email failed but OTP generated. | Error: " + emailError.toString() }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // 2. Verify Login OTP -> Generates Session Token
    if (action === "verify_login_otp") {
      const userOtp = e.parameter.otp;
      const clientId = e.parameter.clientId;
      const props = PropertiesService.getScriptProperties();
      
      const lastActivity = parseInt(props.getProperty('LAST_ACTIVITY') || "0");
      const activeToken = props.getProperty('ACTIVE_SESSION_TOKEN');
      const activeClientId = props.getProperty('ACTIVE_CLIENT_ID');
      const now = new Date().getTime();

      if (activeToken && activeClientId !== clientId && (now - lastActivity < 5 * 60 * 1000)) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Admin is already logged in on another device." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      const savedOtp = props.getProperty('ADMIN_OTP');
      const savedTime = parseInt(props.getProperty('OTP_TIME'));

      if (userOtp === savedOtp && (now - savedTime) <= 60000) {
        const sessionToken = "ST-" + Math.random().toString(36).substring(2) + Date.now().toString(36);
        props.setProperty('ACTIVE_SESSION_TOKEN', sessionToken);
        props.setProperty('ACTIVE_CLIENT_ID', clientId);
        props.setProperty('LAST_ACTIVITY', now.toString());

        return ContentService.createTextOutput(JSON.stringify({ success: true, sessionToken: sessionToken }))
          .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Invalid or Expired OTP" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // 2.1 Check Existing Session (for refresh)
    if (action === "check_session") {
      const token = e.parameter.sessionToken;
      const clientId = e.parameter.clientId;
      const result = checkSession(token, clientId);
      return ContentService.createTextOutput(JSON.stringify(result))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 2.2 Logout
    if (action === "logout") {
      const props = PropertiesService.getScriptProperties();
      props.deleteProperty('ACTIVE_SESSION_TOKEN');
      props.deleteProperty('ACTIVE_CLIENT_ID');
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 3. Password Login
    if (action === "admin_login_password") {
      const password = e.parameter.password;
      const props = PropertiesService.getScriptProperties();
      let savedPass = props.getProperty('ADMIN_PASS');
      if (!savedPass) {
        savedPass = "Ganesh@123"; // Initial Default
        props.setProperty('ADMIN_PASS', savedPass);
      }

      if (password === savedPass) {
        return ContentService.createTextOutput(JSON.stringify({ success: true }))
          .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Invalid Password" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // 4. Forgot Password (6-digit OTP)
    if (action === "forgot_password") {
      const resetOtp = Math.floor(100000 + Math.random() * 900000).toString(); // 6 digits
      const props = PropertiesService.getScriptProperties();
      props.setProperty('RESET_OTP', resetOtp);
      props.setProperty('RESET_TIME', new Date().getTime().toString());

      try {
        MailApp.sendEmail(ADMIN_EMAIL, "Ganesh Car Washing - Password Reset OTP", 
          "Your 6-digit Password Reset OTP is: " + resetOtp + "\n\nUse this to set a new password.");
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Reset OTP Sent to " + ADMIN_EMAIL }))
          .setMimeType(ContentService.MimeType.JSON);
      } catch (emailError) {
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Email failed but OTP generated. | Error: " + emailError.toString() }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // 5. Reset Password
    if (action === "reset_password") {
      const userOtp = e.parameter.otp;
      const newPass = e.parameter.newPassword;
      const props = PropertiesService.getScriptProperties();
      const savedOtp = props.getProperty('RESET_OTP');

      if (userOtp === savedOtp) {
        props.setProperty('ADMIN_PASS', newPass);
        props.deleteProperty('RESET_OTP');
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Password Updated" }))
          .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Invalid Reset OTP" }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // --- STANDARD BOOKING ACTIONS ---
    if (!action) {
      const data = e.parameter;
      const bookingId = "GCW" + Math.floor(10000 + Math.random() * 90000).toString();
      const status = "Pending";

      let cleanPhone = (data.phone || "").toString().replace(/\D/g, '');
      if (cleanPhone.length > 10) cleanPhone = cleanPhone.substring(cleanPhone.length - 10);

      sheet.appendRow([
        data.fullName, data.address, "'" + cleanPhone, data.pickupDrop, data.carNumber,
        data.serviceType, data.date, data.timeSlot, new Date(), bookingId, status
      ]);

      try {
        const emailSubject = "🚗 New Car Wash Booking: " + bookingId;
        const emailBody = 
          "Hello Admin,\n\n" +
          "A new car wash booking has been received!\n\n" +
          "--- CUSTOMER DETAILS ---\n" +
          "Booking ID: " + bookingId + "\n" +
          "Customer Name: " + data.fullName + "\n" +
          "Phone Number: " + cleanPhone + "\n" +
          "Address: " + data.address + "\n\n" +
          "--- SERVICE DETAILS ---\n" +
          "Car Number: " + data.carNumber + "\n" +
          "Service Requested: " + data.serviceType + "\n" +
          "Preferred Date: " + data.date + "\n" +
          "Time Slot: " + data.timeSlot + "\n" +
          "Pickup/Drop: " + data.pickupDrop + "\n\n" +
          "Check your Google Sheet for full details.\n\n" +
          "Safe washing!";

        MailApp.sendEmail(ADMIN_EMAIL, emailSubject, emailBody);
      } catch (emailErr) {
        Logger.log("Failed to send booking email: " + emailErr.toString());
      }

      return ContentService.createTextOutput(JSON.stringify({ success: true, bookingId: bookingId }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "update_status") {
      const bookingId = e.parameter.bookingId;
      const newStatus = e.parameter.status;
      const sessionToken = e.parameter.sessionToken;
      const clientId = e.parameter.clientId;

      const auth = checkSession(sessionToken, clientId);
      if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);

      const data = sheet.getDataRange().getDisplayValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][9]).trim() === String(bookingId).trim()) {
          sheet.getRange(i + 1, 11).setValue(newStatus);
          return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Status Updated" }))
            .setMimeType(ContentService.MimeType.JSON);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Booking ID not found" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // --- MAINTENANCE ACTIONS (POST) ---
    if (action === "add_maintenance") {
       const sessionToken = e.parameter.sessionToken;
       const clientId = e.parameter.clientId;
       const auth = checkSession(sessionToken, clientId);
       if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);

       const sheetName = "Maintenance";
       let sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
       if (!sheet) {
           sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet(sheetName);
           sheet.appendRow(["ID", "Date", "Start Time", "End Time", "Description", "Status", "Timestamp"]);
       }
       if (sheet.getLastRow() === 0) {
           sheet.appendRow(["ID", "Date", "Start Time", "End Time", "Description", "Status", "Timestamp"]);
       }

       const id = "MINT-" + Date.now().toString(36) + Math.random().toString(36).substring(2, 5);
       const timestamp = new Date().toISOString();
       
       sheet.appendRow([
           id,
           e.parameter.date,
           e.parameter.startTime,
           e.parameter.endTime,
           e.parameter.description,
           'Active',
           timestamp
       ]);

       return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Maintenance slot added" }))
           .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "toggle_maintenance_status") {
       const sessionToken = e.parameter.sessionToken;
       const clientId = e.parameter.clientId;
       const auth = checkSession(sessionToken, clientId);
       if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);

       const id = e.parameter.id;
       const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Maintenance");
       if (!sheet) return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Maintenance sheet not found" })).setMimeType(ContentService.MimeType.JSON);

       const data = sheet.getDataRange().getDisplayValues(); 
       let found = false;
       for (let i = 1; i < data.length; i++) {
           if (data[i][0] === id) {
               const currentStatus = data[i][5];
               const newStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
               sheet.getRange(i + 1, 6).setValue(newStatus);
               found = true;
               break;
           }
       }

       if (found) {
           return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Status updated" })).setMimeType(ContentService.MimeType.JSON);
       } else {
           return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Slot not found" })).setMimeType(ContentService.MimeType.JSON);
       }
    }

  } catch (e) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, message: e.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

// --- GET HANDLER ---
function doGet(e) {
  try {
    const sheet = namingStrategy();
    const params = e.parameter;
    const action = params.action;
    const data = sheet.getDataRange().getDisplayValues();
    const rows = data.slice(1);

    if (!action && params.date) {
      const requestedDate = params.date;
      const bookedSlots = rows.filter(r => r[6] === requestedDate).map(r => r[7]);
      return ContentService.createTextOutput(JSON.stringify(bookedSlots)).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "search" && params.mobile) {
      const searchMobile = String(params.mobile).replace(/\D/g, '');
      const bookings = rows.filter(r => {
        const rowMobile = String(r[2] || "").replace(/\D/g, '');
        return rowMobile.length > 5 && (rowMobile.includes(searchMobile) || searchMobile.includes(rowMobile));
      }).map(r => ({
        name: r[0], mobile: r[2], carNumber: r[4], serviceType: r[5], date: r[6], timeSlot: r[7], bookingId: r[9], status: r[10] || "Pending"
      }));
      return ContentService.createTextOutput(JSON.stringify({ success: true, bookings: bookings })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "get_bookings") {
      const startDateStr = e.parameter.startDate;
      const endDateStr = e.parameter.endDate;
      const isAdmin = e.parameter.admin === "true";

      if (isAdmin) {
        const auth = checkSession(e.parameter.sessionToken, e.parameter.clientId);
        if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);
      }

      let filteredRows = rows;

      if (startDateStr && endDateStr) {
        const getRowDateStr = (val) => {
          if (!val) return "";
          if (val instanceof Date) {
            const d = String(val.getDate()).padStart(2, '0');
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const y = val.getFullYear();
            return `${d}/${m}/${y}`;
          }
          return String(val).trim();
        };

        if (startDateStr === endDateStr) {
          filteredRows = rows.filter(r => getRowDateStr(r[6]) === startDateStr);
        } else {
          const parseDate = (dStr) => {
            if (!dStr) return null;
            if (dStr instanceof Date) return dStr;

            if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
              const [y, m, d] = dStr.split('-').map(Number);
              return new Date(y, m - 1, d);
            }

            const parts = String(dStr).split(/[\/\-]/);
            if (parts.length === 3) {
              const [p1, p2, p3] = parts.map(Number);
              if (!isNaN(p1) && !isNaN(p2) && !isNaN(p3)) {
                if (p3 > 1900) return new Date(p3, p2 - 1, p1);
                if (p1 > 1900) return new Date(p1, p2 - 1, p3);
              }
            }

            const t = Date.parse(dStr);
            if (!isNaN(t)) return new Date(t);

            return null;
          };

          const start = parseDate(startDateStr);
          const end = parseDate(endDateStr);

          if (start && end) {
            start.setHours(0, 0, 0, 0);
            end.setHours(0, 0, 0, 0);

            filteredRows = rows.filter(r => {
              const rowDate = parseDate(r[6]);
              if (!rowDate) return false;

              rowDate.setHours(0, 0, 0, 0);
              return rowDate.getTime() >= start.getTime() && rowDate.getTime() <= end.getTime();
            });
          }
        }
      } else if (e.parameter.date) {
        filteredRows = rows.filter(r => r[6] === e.parameter.date);
      }

      const bookings = filteredRows.map(r => ({
        bookingId: r[9], name: r[0], address: r[1], mobile: r[2], pickupDrop: r[3], carNumber: r[4], serviceType: r[5], date: r[6], timeSlot: r[7], status: r[10] || "Pending"
      })).reverse();
      return ContentService.createTextOutput(JSON.stringify({ success: true, bookings: bookings })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "get_analytics") {
      const isAdmin = e.parameter.admin === "true";
      if (isAdmin) {
        const auth = checkSession(e.parameter.sessionToken, e.parameter.clientId);
        if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);
      }

      let totalBookings = 0;
      let pendingCount = 0;
      let completedCount = 0;
      let totalRevenue = 0;

      rows.forEach(r => {
        const status = (r[10] || "Pending").toLowerCase();
        let price = 0;
        const serviceStr = r[5] || "";
        const priceMatch = serviceStr.match(/₹(\d+)/);
        if (priceMatch) {
          price = parseInt(priceMatch[1]);
        }

        totalRevenue += price;

        totalBookings++;
        if (status.includes("complet") || status.includes("done")) {
          completedCount++;
        } else {
          pendingCount++;
        }
      });

      return ContentService.createTextOutput(JSON.stringify({
        success: true,
        totalBookings: totalBookings,
        totalPending: pendingCount,
        totalCompleted: completedCount,
        estimatedRevenue: totalRevenue
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // --- MANUAL ENTRY & EXPENSES API ---
    if (action === "log_transaction") {
      const isAdmin = e.parameter.admin === "true";
      if (isAdmin) {
        const auth = checkSession(e.parameter.sessionToken, e.parameter.clientId);
        if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);
      }

      const type = e.parameter.type; // 'IN' or 'OUT'
      let targetSheetName = "Money Out";
      if (type === 'IN') {
        targetSheetName = "Money In";
      }

      const targetSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(targetSheetName) || SpreadsheetApp.getActiveSpreadsheet().insertSheet(targetSheetName);

      // Ensure Header
      if (targetSheet.getLastRow() === 0) {
        if (type === 'IN') {
          targetSheet.appendRow(["Customer Name", "Mobile Number", "Vehicle Number", "Vehicle Type", "Date", "Service Type", "Payment Method", "Amount", "Description", "Transaction ID", "Timestamp"]);
        } else {
          targetSheet.appendRow(["Expense Category", "Supply Item Name", "Payment Method", "Amount", "Date", "Description", "Transaction ID", "Timestamp"]);
        }
      }

      const p = e.parameter;

      if (type === 'IN') {
        const details = JSON.parse(p.details || '{}');
        targetSheet.appendRow([
          p.category,             // Customer Name
          details.mobile || '',   // Mobile Number
          details.vehicleNo || '',// Vehicle Number
          details.vehicleType || '', // Vehicle Type
          p.date,                 // Date
          p.item,                 // Service Type
          p.method,               // Payment Method
          p.amount,               // Amount
          p.description,          // Description
          p.id,                   // Transaction ID
          new Date()              // Timestamp
        ]);
      } else {
        targetSheet.appendRow([
          p.category,           // Expense Category
          p.item,               // Supply Item Name
          p.method,             // Payment Method
          p.amount,             // Amount
          p.date,               // Date
          p.description,        // Description
          p.id,                 // Transaction ID
          new Date()            // Timestamp
        ]);
      }

      return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Entry Saved to " + targetSheetName })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "get_transactions") {
      const isAdmin = e.parameter.admin === "true";
      if (isAdmin) {
        const auth = checkSession(e.parameter.sessionToken, e.parameter.clientId);
        if (!auth.success) return ContentService.createTextOutput(JSON.stringify(auth)).setMimeType(ContentService.MimeType.JSON);
      }

      const getSheetData = (sheetName) => {
        const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
        if (!sh) return [];
        const r = sh.getDataRange().getDisplayValues();
        if (r.length < 2) return [];
        return r.slice(1);
      };

      const dataIn = getSheetData("Money In");
      const dataOut = getSheetData("Money Out");

      const allData = [...dataIn, ...dataOut];

      const transactions = [];

      // Process Money In
      dataIn.forEach(r => {
        transactions.push({
          id: r[9],
          date: r[4],
          type: 'IN',
          category: r[0],
          item: r[5],
          amount: r[7],
          method: r[6],
          description: r[8],
          details: JSON.stringify({ mobile: r[1], vehicleNo: r[2], vehicleType: r[3] }),
          timestamp: r[10]
        });
      });

      // Process Money Out
      dataOut.forEach(r => {
        transactions.push({
          id: r[6],
          date: r[4],
          type: 'OUT',
          category: r[0],
          item: r[1],
          amount: r[3],
          method: r[2],
          description: r[5],
          details: "{}",
          timestamp: r[7]
        });
      });

      // Sort by Timestamp Descending (Newest First)
      transactions.sort((a, b) => {
        const tA = new Date(a.timestamp).getTime();
        const tB = new Date(b.timestamp).getTime();
        return tB - tA;
      });

      return ContentService.createTextOutput(JSON.stringify({ success: true, transactions: transactions })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === "get_maintenance") {
        const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Maintenance");
        if (!sheet) {
             return ContentService.createTextOutput(JSON.stringify({ success: true, slots: [] })).setMimeType(ContentService.MimeType.JSON);
        }
        
        const data = sheet.getDataRange().getDisplayValues();
        const slots = [];
        if (data.length > 1) {
            for (let i = 1; i < data.length; i++) {
                const r = data[i];
                slots.push({
                    id: r[0],
                    date: r[1],
                    startTime: r[2],
                    endTime: r[3],
                    description: r[4],
                    status: r[5],
                    timestamp: r[6]
                });
            }
        }
        
        return ContentService.createTextOutput(JSON.stringify({ success: true, slots: slots })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Invalid Action" })).setMimeType(ContentService.MimeType.JSON);
  } catch (e) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: e.toString() })).setMimeType(ContentService.MimeType.JSON);
  }
}

function namingStrategy() {
  try {
    return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME) || SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  } catch (e) {
    return SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET_NAME);
  }
}
