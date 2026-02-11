const API_URL = "https://script.google.com/macros/s/AKfycbxJ0DeT5BSGyA7Sm4n9oC1FGpVyRbuXbPG4NRj0EN90dF2YdeupI5OaQjyUnT1gRfRT/exec"; // Updated URL

// Global Constants & Helpers
const today = new Date();
const formatDate = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};


const form = document.getElementById("bookingForm");
const dateInput = document.getElementById("dateInput");
const slotSelect = document.getElementById("slotSelect");
const serviceTypeSelect = document.querySelector('select[name="serviceType"]');
const submitBtn = document.getElementById("submitBtn");
const successModal = document.getElementById("successModal");
const bookingIdDisplay = document.getElementById("bookingIdDisplay");
const msgDiv = document.getElementById("msg");

// Booking search elements
const searchMobileInput = document.getElementById("searchMobile");
const searchBtn = document.getElementById("searchBtn");
const bookingDetailsModal = document.getElementById("bookingDetailsModal");
const bookingDetailsContent = document.getElementById("bookingDetailsContent");

// --- Auto-select service from URL parameter ---
document.addEventListener("DOMContentLoaded", () => {
    const params = new URLSearchParams(window.location.search);
    const selectedService = params.get('service');
    if (selectedService && serviceTypeSelect) {
        // Find the option that matches the value (URL encoded)
        serviceTypeSelect.value = selectedService;

        // Manually trigger change event to show/hide pickup-drop section
        const event = new Event('change');
        serviceTypeSelect.dispatchEvent(event);
    }
});

if (dateInput) {
    const todayStr = formatDate(today);
    dateInput.min = todayStr;
    const maxDate = new Date();
    maxDate.setDate(today.getDate() + 7);
    dateInput.max = formatDate(maxDate);

    // Open date picker automatically on click
    dateInput.addEventListener('click', () => {
        try {
            dateInput.showPicker();
        } catch (e) {
            console.log("Browser does not support showPicker()");
        }
    });
}
// -----------------------------------------------

// Modal Close Functions
window.closeModal = function () {
    if (successModal) successModal.classList.remove("active");
};

window.closeBookingDetailsModal = function () {
    if (bookingDetailsModal) bookingDetailsModal.classList.remove("active");
};

const ALL_SLOTS = [
    "Any Time",
    "08:00 AM - 09:00 AM", "09:00 AM - 10:00 AM", "10:00 AM - 11:00 AM",
    "11:00 AM - 12:00 PM", "12:00 PM - 01:00 PM", "01:00 PM - 02:00 PM",
    "02:00 PM - 03:00 PM", "03:00 PM - 04:00 PM", "04:00 PM - 05:00 PM",
    "05:00 PM - 06:00 PM", "06:00 PM - 07:00 PM"
];

const DEEP_CLEANING_SLOT = ["Any Time", "08:00 AM - 07:00 PM"];

// Function to check if Deep Cleaning service is selected
function isDeepCleaningSelected() {
    return serviceTypeSelect && serviceTypeSelect.value.includes("Deep Cleaning");
}

// WhatsApp Bot के साथ तालमेल बिठाने के लिए DD/MM/YYYY फॉर्मेट
function formatToSheetDate(dateStr) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
}

// Service type change listener - reset date and slots when service changes
if (serviceTypeSelect) {
    serviceTypeSelect.addEventListener("change", () => {
        // Reset date and slots when service type changes
        dateInput.value = "";
        slotSelect.innerHTML = '<option value="" disabled selected hidden>First Select Date</option>';
        slotSelect.dataset.status = "active"; // Force label up
        slotSelect.disabled = true;

        // Auto-select Pickup & Drop for specific premium car services
        const selectedService = serviceTypeSelect.value;
        const pickupRadio = document.querySelector('input[name="pickupDrop"][value="Pickup & Drop"]');
        const selfRadio = document.querySelector('input[name="pickupDrop"][value="Self"]');
        const pickupDropSection = document.getElementById('pickupDropSection');

        // List of ONLY the 4 car services that get pickup & drop option
        const carServicesWithPickup = [
            "Normal Washing (Small) ₹250",
            "Normal Washing (Big) ₹350",
            "Premium Washing ₹500",
            "Deep Cleaning (Full Wash) ₹1500"
        ];

        if (carServicesWithPickup.includes(selectedService)) {
            // Show pickup option for these 4 car services
            if (pickupDropSection) pickupDropSection.style.display = 'block';

            // Auto-select Pickup & Drop for these premium services
            if (pickupRadio) pickupRadio.checked = true;
        } else {
            // Hide pickup option for all other services (Half Wash, Bike, Rickshaw, Traveller, Tractor)
            if (pickupDropSection) pickupDropSection.style.display = 'none';

            // Always select Self for non-eligible services
            if (selfRadio) selfRadio.checked = true;
        }
    });
}

if (dateInput) {
    dateInput.addEventListener("change", async () => {
        if (!dateInput.value) return;

        // Check if service type is selected
        if (!serviceTypeSelect || !serviceTypeSelect.value) {
            alert("કૃપા કરીને પહેલા સર્વિસ પ્રકાર પસંદ કરો.\n(Please select service type first.)");
            dateInput.value = "";
            return;
        }

        const formattedDate = formatToSheetDate(dateInput.value);

        // Use Deep Cleaning slot if that service is selected, otherwise use regular slots
        let availableSlots = isDeepCleaningSelected() ? [...DEEP_CLEANING_SLOT] : [...ALL_SLOTS];
        const todayStr = formatDate(new Date());

        if (dateInput.value === todayStr) {
            const now = new Date();
            const currentHours = now.getHours();
            const currentMinutes = now.getMinutes();

            availableSlots = availableSlots.filter(slot => {
                if (slot === "Any Time") return true;

                // Slot format: "HH:MM AM - HH:MM PM"
                const startTimeStr = slot.split(" - ")[0]; // e.g. "08:00 AM"
                let [time, modifier] = startTimeStr.split(" ");
                let [hours, minutes] = time.split(":").map(Number);

                if (modifier === "PM" && hours !== 12) hours += 12;
                if (modifier === "AM" && hours === 12) hours = 0;

                // If current time is past the start of the slot, exclude it
                if (currentHours > hours) return false;
                if (currentHours === hours && currentMinutes >= minutes) return false;
                return true;
            });
        }

        if (slotSelect) {
            slotSelect.innerHTML = "<option>Loading Available Slots...</option>";
            slotSelect.dataset.status = "active"; // Move label up for message
            slotSelect.disabled = true;

            try {
                console.log("Fetching slots for date:", formattedDate);
                console.log("API URL:", API_URL);

                const response = await fetch(`${API_URL}?date=${encodeURIComponent(formattedDate)}`);

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const bookedListRaw = await response.json();
                console.log("Fetched Booked Slots (Raw):", bookedListRaw); // Debugging

                // Normalize data: ensure all slots are trimmed substrings
                const bookedList = Array.isArray(bookedListRaw) ? bookedListRaw.map(s => String(s).trim()) : [];

                // Use the locally filtered 'availableSlots' then exclude already booked ones
                // EXCEPTION: Always keep "Any Time" available
                const available = availableSlots.filter(s => {
                    if (s.trim() === "Any Time") return true;
                    return !bookedList.includes(s.trim());
                });

                if (available.length === 0) {
                    slotSelect.innerHTML = '<option value="" disabled selected hidden>No Slots Available</option>';
                    slotSelect.dataset.status = "active";
                } else {
                    slotSelect.innerHTML = '<option value="" disabled selected hidden>Select Time Slot</option>';
                    slotSelect.dataset.status = "active"; // Keep label up for the placeholder
                    available.forEach(s => {
                        let opt = document.createElement("option");
                        opt.value = s; opt.textContent = s;

                        // Integrated Maintenance Block Logic
                        if (typeof isSlotBlocked === "function") {
                            try {
                                if (s === "Any Time") {
                                    // For "Any Time", we pass null and let the integration handle full-day logic
                                    if (isSlotBlocked(dateInput.value, null, null)) {
                                        opt.classList.add('disabled');
                                        opt.disabled = true;
                                        opt.style.display = 'none';
                                    }
                                } else {
                                    // Extract start and end times from range (e.g. "08:00 AM - 09:00 AM")
                                    const parts = s.split(" - ");
                                    if (parts.length === 2) {
                                        const parseTime = (t) => {
                                            let [time, modifier] = t.split(" ");
                                            let [hours, minutes] = time.split(":").map(Number);
                                            if (modifier === "PM" && hours !== 12) hours += 12;
                                            if (modifier === "AM" && hours === 12) hours = 0;
                                            return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
                                        };

                                        const startTime24 = parseTime(parts[0]);
                                        const endTime24 = parseTime(parts[1]);

                                        if (isSlotBlocked(dateInput.value, startTime24, endTime24)) {
                                            opt.classList.add('disabled');
                                            opt.disabled = true;
                                            opt.style.display = 'none';
                                        }
                                    }
                                }
                            } catch (err) {
                                console.warn("Slot block check failed for:", s, err);
                            }
                        }

                        slotSelect.appendChild(opt);
                    });
                    slotSelect.disabled = false;
                }
            } catch (e) {
                console.error("Error fetching slots:", e);
                console.error("Error details:", e.message);
                slotSelect.innerHTML = '<option value="">Error fetching slots</option>';
                slotSelect.dataset.status = "active";

                // Show user-friendly error message
                setTimeout(() => {
                    alert("સ્લોટ લોડ કરવામાં ભૂલ આવી. કૃપા કરીને ફરીથી પ્રયાસ કરો.\n(Error loading slots. Please try again.)");
                    dateInput.value = "";
                    slotSelect.innerHTML = '<option value="" disabled selected hidden>First Select Date</option>';
                    slotSelect.dataset.status = "";
                }, 500);
            }
        }
    });
}

const customerCountEl = document.getElementById("customerCount");
const washCountEl = document.getElementById("washCount");

// Initialize Counters with Base Offsets
const BASE_WASH_OFFSET = 500;
const BASE_CUSTOMER_OFFSET = 300;

// Function to fetch global cumulative counts from Google Sheets
async function fetchGlobalCounts() {
    try {
        const response = await fetch(`${API_URL}?action=get_total_counts`);
        const result = await response.json();

        if (result.success) {
            const totalBookings = result.totalBookings || 0;

            // Calculate final display counts
            const finalWashes = BASE_WASH_OFFSET + totalBookings;
            const finalCustomers = BASE_CUSTOMER_OFFSET + totalBookings;

            // Update DOM elements
            if (washCountEl) washCountEl.innerText = finalWashes + "+";
            if (customerCountEl) customerCountEl.innerText = finalCustomers + "+";

            // Store in localStorage for persistence
            localStorage.setItem('ganesh_wash_count', finalWashes);
            localStorage.setItem('ganesh_customer_count', finalCustomers);
            localStorage.setItem('ganesh_count_timestamp', Date.now());

            console.log('Counter updated:', { washes: finalWashes, customers: finalCustomers });
        }
    } catch (error) {
        console.error("Error fetching global counts:", error);

        // Try to load from localStorage first
        const cachedWashes = localStorage.getItem('ganesh_wash_count');
        const cachedCustomers = localStorage.getItem('ganesh_customer_count');

        if (cachedWashes && cachedCustomers) {
            if (washCountEl) washCountEl.innerText = cachedWashes + "+";
            if (customerCountEl) customerCountEl.innerText = cachedCustomers + "+";
        } else {
            // Fallback to static defaults if API fails and no cache
            if (washCountEl) washCountEl.innerText = BASE_WASH_OFFSET + "+";
            if (customerCountEl) customerCountEl.innerText = BASE_CUSTOMER_OFFSET + "+";
        }
    }
}

// Load cached counts immediately for instant display
if (washCountEl || customerCountEl) {
    const cachedWashes = localStorage.getItem('ganesh_wash_count');
    const cachedCustomers = localStorage.getItem('ganesh_customer_count');

    if (cachedWashes && washCountEl) {
        washCountEl.innerText = cachedWashes + "+";
    }
    if (cachedCustomers && customerCountEl) {
        customerCountEl.innerText = cachedCustomers + "+";
    }
}

// Initial fetch
fetchGlobalCounts();

// Auto-refresh counter every 30 seconds if on homepage
if (washCountEl || customerCountEl) {
    setInterval(() => {
        fetchGlobalCounts();
    }, 30000); // 30 seconds
}

if (form) {
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (submitBtn) {
            submitBtn.innerText = "Checking...";
        }

        // --- Custom Validation ---
        let isValid = true;
        const requiredInputs = form.querySelectorAll('input[required], select[required]');

        requiredInputs.forEach(input => input.classList.remove('input-error'));
        let firstInvalid = null;

        for (const input of requiredInputs) {
            let isInputValid = true;
            if (input.type === 'checkbox') {
                if (!input.checked) isInputValid = false;
            } else if (!input.value.trim()) {
                isInputValid = false;
            }

            if (!isInputValid) {
                isValid = false;

                if (input.type === 'checkbox') {
                    // Highlight custom checkmark because input is hidden
                    const label = input.closest('label'); // .checkbox-container
                    const checkmark = label ? label.querySelector('.checkmark') : null;

                    if (checkmark) {
                        checkmark.style.borderColor = "#ef4444";
                        checkmark.style.boxShadow = "0 0 0 3px rgba(239, 68, 68, 0.3)";

                        setTimeout(() => {
                            checkmark.style.borderColor = "";
                            checkmark.style.boxShadow = "";
                        }, 3000);
                    } else if (label) {
                        // Fallback to label border if checkmark not found
                        label.style.border = "1px solid #ef4444";
                        label.style.borderRadius = "8px";
                        setTimeout(() => label.style.border = "", 3000);
                    }

                    if (!firstInvalid) {
                        firstInvalid = input;
                        // Scroll to label because input is hidden
                        if (label) label.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                } else {
                    input.classList.add('input-error');
                    if (!firstInvalid) firstInvalid = input;
                }
            }
        }

        if (!isValid) {
            alert("Please fill in all required fields and accept the Terms & Conditions.");
            if (submitBtn) {
                submitBtn.innerText = "Book Now";
                submitBtn.disabled = false; // Re-enable if it was disabled
            }

            if (firstInvalid) {
                if (firstInvalid.type !== 'checkbox') {
                    firstInvalid.focus();
                }
                // If it is a checkbox, we already scrolled to it above
            }
            return;
        }

        if (submitBtn) submitBtn.disabled = true;

        const formattedDate = formatToSheetDate(dateInput.value);
        const selectedSlot = slotSelect.value; // Store user selection

        try {
            // 1. सबमिट करने से पहले दोबारा चेक करें कि स्लॉट खाली है या नहीं
            const checkResponse = await fetch(`${API_URL}?date=${encodeURIComponent(formattedDate)}`);
            const currentBookedSlotsRaw = await checkResponse.json();
            const currentBookedSlots = currentBookedSlotsRaw.map(s => String(s).trim());

            // Check if slot is booked, but EXEMPT "Any Time" from this check
            if (selectedSlot.trim() !== "Any Time" && currentBookedSlots.includes(selectedSlot.trim())) {
                alert("આ સ્લોટ પહેલેથી જ બુક થયેલ છે, કૃપા કરીને આગામી તારીખ તપાસો.\n(This slot is already booked,kindly check next date.)");

                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerText = "Book Now";
                }

                // स्लॉट रिफ्रेश करें
                dateInput.dispatchEvent(new Event('change'));
                return; // बुकिंग रोक दें
            }

            // 2. अगर स्लॉट खाली है, तो बुकिंग आगे बढ़ाएं
            if (submitBtn) submitBtn.innerText = "Finalizing...";
            const formData = new FormData(form);
            formData.set("date", formattedDate);

            const res = await fetch(API_URL, { method: "POST", body: formData });
            const result = await res.json();

            if (result.success) {
                // Trigger global count update to reflect the new booking
                fetchGlobalCounts();

                // Show Success Modal instead of alert
                if (bookingIdDisplay) bookingIdDisplay.innerText = result.bookingId || "#" + Math.floor(Math.random() * 10000); // Fallback ID
                if (successModal) successModal.classList.add("active"); // Show Modal

                form.reset();
                if (slotSelect) slotSelect.innerHTML = '<option value="" disabled selected hidden>Select Date First</option>';
            } else {
                // यहाँ Error मैसेज आएगा अगर WhatsApp Bot ने पहले ही बुक कर लिया हो
                alert("STOP: " + result.message);
                dateInput.dispatchEvent(new Event('change'));
            }
        } catch (err) {
            alert("Booking Recorded!");
            form.reset();
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerText = "Book Now";
            }
        }
    });
}

// --- Booking Search Functionality ---
if (searchBtn && searchMobileInput) {
    searchBtn.addEventListener("click", async () => {
        const mobile = searchMobileInput.value.trim();
        const bIdInput = document.getElementById("searchBookingId");
        const bookingId = bIdInput ? bIdInput.value.trim() : "";

        if (!mobile && !bookingId) {
            alert("કૃપા કરીને બુકિંગ આઈડી અથવા મોબાઈલ નંબર દાખલ કરો.\n(Please enter Booking ID or Mobile Number.)");
            return;
        }

        if (mobile && (mobile.length !== 10 || !/^\d{10}$/.test(mobile))) {
            alert("કૃપા કરીને માન્ય 10 અંકનો મોબાઇલ નંબર દાખલ કરો.\n(Please enter a valid 10-digit mobile number.)");
            return;
        }

        searchBtn.disabled = true;
        searchBtn.innerText = "Searching...";

        try {
            console.log("Starting search for:", mobile || bookingId);
            // Fetch booking data by mobile number or booking ID
            const response = await fetch(`${API_URL}?action=search&mobile=${encodeURIComponent(mobile)}&bookingId=${encodeURIComponent(bookingId)}`);
            const rawText = await response.text();
            console.log("DEBUG: Raw Server Response:", rawText);

            let result;
            try {
                result = JSON.parse(rawText);
            } catch (e) {
                console.error("JSON Parse Error. Server returned:", rawText);
                throw new Error("Invalid Server Response. Check Console for details.");
            }

            // Safety Check for DOM Elements
            const pendingContainer = document.getElementById("pendingBookings");
            const completedContainer = document.getElementById("completedBookings");

            if (!pendingContainer || !completedContainer) {
                console.error("CRITICAL ERROR: 'pendingBookings' or 'completedBookings' elements not found in HTML.");
                alert("Website Error: Missing Tab Elements. Please refresh the page.");
                return;
            }

            if (result.success && result.bookings && result.bookings.length > 0) {
                // Separate bookings by status
                const pendingBookings = [];
                const completedBookings = [];

                result.bookings.forEach((booking, index) => {
                    // Normalize status
                    const status = (booking.status || "Pending").toLowerCase();
                    const bookingWithIndex = { ...booking, index: index + 1 };

                    if (status.includes("complet") || status.includes("done")) {
                        completedBookings.push(bookingWithIndex);
                    } else {
                        pendingBookings.push(bookingWithIndex);
                    }
                });

                // Function to generate HTML for a list of bookings
                const generateBookingListHTML = (list) => {
                    if (list.length === 0) return '';

                    return list.map((booking, i) => {
                        const isCompleted = (booking.status || "").toLowerCase().includes("complet");
                        const statusBadgeClass = isCompleted ? "status-completed" : "status-pending";
                        const statusText = isCompleted ? "Service Completed" : "Service Pending";

                        return `
                        <div class="receipt-card">
                            <div class="receipt-divider top-divider"></div>
                            <div class="receipt-header">Booking ${i + 1}</div>
                            
                            <div class="receipt-row">
                                <span class="receipt-label">Booking ID:</span>
                                <span class="receipt-value highlight-blue">${booking.bookingId || 'N/A'}</span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Status:</span>
                                <span class="receipt-value"><span class="status-badge ${statusBadgeClass}">${statusText}</span></span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Name:</span>
                                <span class="receipt-value">${booking.name || 'N/A'}</span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Car Number:</span>
                                <span class="receipt-value">${booking.carNumber || 'N/A'}</span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Service:</span>
                                <span class="receipt-value">${booking.serviceType || 'N/A'}</span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Date:</span>
                                <span class="receipt-value">${booking.date || 'N/A'}</span>
                            </div>
                            <div class="receipt-row">
                                <span class="receipt-label">Time Slot:</span>
                                <span class="receipt-value">${booking.timeSlot || 'N/A'}</span>
                            </div>
                            
                            <div class="receipt-divider bottom-divider"></div>
                        </div>
                        `;
                    }).join('');
                };

                // Render lists
                pendingContainer.innerHTML = generateBookingListHTML(pendingBookings) || '<p class="empty-msg">No pending bookings found.</p>';
                completedContainer.innerHTML = generateBookingListHTML(completedBookings) || '<p class="empty-msg">No completed service history.</p>';

                // UPDATE COUNTS
                const totalCount = result.bookings.length;
                const pCount = pendingBookings.length;
                const cCount = completedBookings.length;

                const totalEl = document.getElementById("totalBookingCount");
                const pEl = document.getElementById("pendingCount");
                const cEl = document.getElementById("completedCount");

                if (totalEl) totalEl.innerText = totalCount;
                if (pEl) pEl.innerText = pCount;
                if (cEl) cEl.innerText = cCount;

                // Switch to Pending tab by default
                if (pendingBookings.length > 0) {
                    switchTab('pending');
                } else {
                    switchTab('completed');
                }

                bookingDetailsModal.classList.add("active");
                searchMobileInput.value = "";
            } else {
                alert("આ મોબાઇલ નંબર માટે કોઈ બુકિંગ મળી નથી (No booking found).\nEnsure the number in the sheet is Text, not Number format.");
            }
        } catch (error) {
            console.error("Search error object:", error);
            alert("બુકિંગ શોધવામાં ભૂલ આવી (Error searching). \nCheck Console for 'DEBUG: Raw Server Response'.\nLikely issue: 'Who has access' is NOT 'Anyone' or URL is outdated.");
        } finally {
            searchBtn.disabled = false;
            searchBtn.innerText = "Search Booking";
        }
    });

    // Allow Enter key to trigger search
    searchMobileInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter") {
            searchBtn.click();
        }
    });
}

// Tab Switching Logic
window.switchTab = function (tabName) {
    // Buttons
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    // Content
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    // Activate selected
    if (tabName === 'pending') {
        const pendingBtn = document.querySelector('.tab-btn:nth-child(1)');
        const pendingBookings = document.getElementById('pendingBookings');
        if (pendingBtn) pendingBtn.classList.add('active'); // First button
        if (pendingBookings) pendingBookings.classList.add('active');
    } else {
        const completedBtn = document.querySelector('.tab-btn:nth-child(2)');
        const completedBookings = document.getElementById('completedBookings');
        if (completedBtn) completedBtn.classList.add('active'); // Second button
        if (completedBookings) completedBookings.classList.add('active');
    }
};

// --- Interactive Service Slider Logic ---
const servicesWrapper = document.querySelector('.services-wrapper');
const servicesTrack = document.querySelector('.services-track');

if (servicesWrapper && servicesTrack) {
    let isDown = false;
    let startX;
    let scrollLeft;
    let scrollSpeed = 0.5; // Pixels per frame
    let isInteracting = false;
    let isCategoryMode = false; // Add this variable to control slider pause
    let interactionTimeout;

    // Support for direct category links (e.g., index.html?category=bike)
    const urlParams = new URLSearchParams(window.location.search);
    const urlCategory = urlParams.get('category');
    if (urlCategory) {
        // Small delay to ensure DOM and functions are ready
        setTimeout(() => {
            if (typeof window.filterServices === 'function') {
                window.filterServices(urlCategory);
            }
        }, 300);
    }

    const startAutoScroll = () => {
        if (!isInteracting && !isCategoryMode) { // Pause if in category mode
            servicesWrapper.scrollLeft += scrollSpeed;

            // Reset for infinite loop
            // Since we duplicated cards, we loop back to 0 when we reach half the track width
            const halfTrackWidth = servicesTrack.scrollWidth / 2;
            if (servicesWrapper.scrollLeft >= halfTrackWidth) {
                servicesWrapper.scrollLeft = 0;
            }
        }
        requestAnimationFrame(startAutoScroll);
    };

    // Manual Dragging Logic
    const startDragging = (e) => {
        isDown = true;
        isInteracting = true;
        clearTimeout(interactionTimeout);
        servicesWrapper.classList.add('active');
        startX = (e.pageX || (e.touches && e.touches[0].pageX)) - servicesWrapper.offsetLeft;
        scrollLeft = servicesWrapper.scrollLeft;
    };

    const stopDragging = () => {
        isDown = false;
        servicesWrapper.classList.remove('active');

        // Resume auto-scroll after a short delay
        interactionTimeout = setTimeout(() => {
            isInteracting = false;
        }, 3000);
    };

    const moveDragging = (e) => {
        if (!isDown) return;
        e.preventDefault();
        const x = (e.pageX || (e.touches && e.touches[0].pageX)) - servicesWrapper.offsetLeft;
        const walk = (x - startX) * 2; // Scroll-fast
        servicesWrapper.scrollLeft = scrollLeft - walk;
    };

    // Mouse Events
    servicesWrapper.addEventListener('mousedown', startDragging);
    servicesWrapper.addEventListener('mouseleave', stopDragging);
    servicesWrapper.addEventListener('mouseup', stopDragging);
    servicesWrapper.addEventListener('mousemove', moveDragging);

    // Touch Events
    servicesWrapper.addEventListener('touchstart', startDragging, { passive: true });
    servicesWrapper.addEventListener('touchend', stopDragging);
    servicesWrapper.addEventListener('touchmove', moveDragging, { passive: false });

    // Pause auto-scroll on hover
    servicesWrapper.addEventListener('mouseenter', () => {
        isInteracting = true;
        clearTimeout(interactionTimeout);
    });

    servicesWrapper.addEventListener('mouseleave', () => {
        if (!isDown) {
            interactionTimeout = setTimeout(() => {
                isInteracting = false;
            }, 1000);
        }
    });

    // --- Category Selection Logic (Tabs) ---
    window.filterServices = function (category) {
        const allCards = document.querySelectorAll('#servicesDisplay .card');
        const tabButtons = document.querySelectorAll('.tab-item');

        // Update Active Tab UI
        tabButtons.forEach(btn => {
            if (btn.getAttribute('onclick').includes(category)) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        // Filtering Logic
        allCards.forEach(card => {
            if (card.dataset.category === category) {
                card.style.display = '';
                card.classList.remove('hidden-card');
                card.classList.add('visible-card');
                // Trigger animation reset
                card.style.animation = 'none';
                card.offsetHeight; /* trigger reflow */
                card.style.animation = 'fadeInUp 0.5s ease-out forwards';
            } else {
                card.style.display = 'none';
                card.classList.add('hidden-card');
                card.classList.remove('visible-card');
            }
        });
    };

    // Initialize Default View (Car)
    setTimeout(() => {
        if (typeof window.filterServices === 'function') {
            const urlParams = new URLSearchParams(window.location.search);
            const category = urlParams.get('category') || 'car';
            window.filterServices(category);
        }
    }, 100);

    window.showCategories = function () {
        const categorySection = document.getElementById('categorySection');
        const servicesDisplay = document.getElementById('servicesDisplay');
        const servicesContainer = document.querySelector('.services-container');
        const allCards = document.querySelectorAll('#servicesDisplay .card');

        // Reset category mode
        isCategoryMode = false;

        // Fade out services
        servicesDisplay.classList.remove('active');

        setTimeout(() => {
            servicesDisplay.style.display = 'none';
            categorySection.style.display = 'block';
            servicesContainer.classList.remove('services-grid-mode');

            // Remove body class to show homepage content
            document.body.classList.remove('services-view-active');

            setTimeout(() => {
                categorySection.classList.remove('hidden');

                // Smooth scroll back to services section
                servicesContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 10);
        }, 300);
    };
}
// --- Theme Toggle Logic ---
window.initThemeToggle = function () {
    const themeToggle = document.getElementById('themeToggle');
    const body = document.body;
    const themeIcon = themeToggle ? themeToggle.querySelector('.theme-icon') : null;

    // Check for saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'light') {
        body.classList.add('light-theme');
        if (themeIcon) themeIcon.innerText = '☀️';
    } else {
        body.classList.remove('light-theme');
        if (themeIcon) themeIcon.innerText = '🌙';
    }

    if (themeToggle) {
        // Remove existing listener to avoid duplicates if called multiple times
        const newToggle = themeToggle.cloneNode(true);
        themeToggle.parentNode.replaceChild(newToggle, themeToggle);

        newToggle.addEventListener('click', () => {
            body.classList.toggle('light-theme');
            const isLight = body.classList.contains('light-theme');
            localStorage.setItem('theme', isLight ? 'light' : 'dark');
            const icon = newToggle.querySelector('.theme-icon');
            if (icon) icon.innerText = isLight ? '☀️' : '🌙';
        });
    }
};

// Initial call for static pages
document.addEventListener('DOMContentLoaded', initThemeToggle);

// --- Back to Top Logic ---
const backToTopBtn = document.getElementById('backToTop');
if (backToTopBtn) {
    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            backToTopBtn.classList.add('active');
        } else {
            backToTopBtn.classList.remove('active');
        }
    });

    backToTopBtn.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}
