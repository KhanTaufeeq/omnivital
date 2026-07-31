// 1. Initialize Supabase (Using your exact keys)
const supabaseUrl = 'https://iqioowswktgwxpgztjai.supabase.co';
const supabaseKey = 'sb_publishable_CfpYICWdJ7JB0A3lX3jq6g_opAAfATL';
const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

let currentUser = null;
let currentVitalsData = []; // Store history globally so the edit modal can access it

// 2. Utility Functions
function showToast(message, isError = false) {
    const toast = document.getElementById('toastBox');
    const msg = document.getElementById('toastMsg');
    msg.textContent = message;
    toast.className = `fixed top-4 left-1/2 transform -translate-x-1/2 transition-all duration-300 z-50 px-6 py-3 rounded-full shadow-lg font-medium text-sm text-white ${isError ? 'bg-red-500' : 'bg-green-500'}`;

    // Slide in
    toast.style.transform = 'translate(-50%, 0)';
    toast.style.opacity = '1';

    // Slide out after 3.5s
    setTimeout(() => {
        toast.style.transform = 'translate(-50%, -100%)';
        toast.style.opacity = '0';
    }, 3500);
}

const getNum = (id) => {
    const val = document.getElementById(id).value;
    return val === '' ? null : parseFloat(val);
};

function setLocalDatetime() {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('vitalDatetime').value = now.toISOString().slice(0, 16);
}

// 3. View Management (The SPA Router)
function toggleAuth(type) {
    if (type === 'signup') {
        document.getElementById('loginSection').classList.add('hidden-view');
        document.getElementById('signupSection').classList.remove('hidden-view');
    } else {
        document.getElementById('signupSection').classList.add('hidden-view');
        document.getElementById('loginSection').classList.remove('hidden-view');
    }
}

function switchView(viewId) {
    ['authView', 'dashboardView', 'profileView'].forEach(id => {
        document.getElementById(id).classList.add('hidden-view');
    });
    document.getElementById(viewId).classList.remove('hidden-view');
    document.getElementById('navbar').classList.toggle('hidden-view', viewId === 'authView');

    if (viewId === 'dashboardView') {
        setLocalDatetime();
        loadHistory();
    } else if (viewId === 'profileView') {
        loadProfile();
    }
}

function toggleExportModal() {
    const modal = document.getElementById('exportModal');
    if (modal.classList.contains('hidden-view')) {
        // Auto-fill dates (last 30 days by default)
        const today = new Date();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(today.getDate() - 30);

        document.getElementById('exportEnd').value = today.toISOString().split('T')[0];
        document.getElementById('exportStart').value = thirtyDaysAgo.toISOString().split('T')[0];

        modal.classList.remove('hidden-view');
    } else {
        modal.classList.add('hidden-view');
    }
}

// 4. Authentication Listener (Fires automatically on login/logout)
supabaseClient.auth.onAuthStateChange((event, session) => {
    if (session) {
        currentUser = session.user;
        switchView('dashboardView');
    } else {
        currentUser = null;
        switchView('authView');
    }
});

// 5. Form Handlers: AUTH
document.getElementById('signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'Creating...'; btn.disabled = true;

    const fName = document.getElementById('signupFirstName').value;
    const lName = document.getElementById('signupLastName').value;
    const gender = document.getElementById('signupGender').value;
    const dob = document.getElementById('signupDob').value;

    // Step A: Create User
    const { data, error } = await supabaseClient.auth.signUp({
        email: document.getElementById('signupEmail').value,
        password: document.getElementById('signupPassword').value,
    });

    if (error) {
        showToast(error.message, true);
        btn.textContent = 'Create Account'; btn.disabled = false;
        return;
    }

    if (!data.session) {
        showToast("Cannot save profile. This email is already registered, or email confirmations are turned on.", true);
        btn.textContent = 'Create Account'; btn.disabled = false;
        return;
    }

    // Step B: Insert into Profile Table strictly matching Schema
    if (data.user) {
        const { error: profileError } = await supabaseClient.from('profile').insert([{
            id: data.user.id,
            first_name: fName,
            last_name: lName,
            gender: gender,
            birth_date: dob
        }]);

        if (profileError) {
            showToast("Account created, but profile data failed to save.", true);
            console.error(profileError);
        } else {
            showToast("Account created successfully!");
        }
    }
    btn.textContent = 'Create Account'; btn.disabled = false;
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'Verifying...'; btn.disabled = true;

    const { error } = await supabaseClient.auth.signInWithPassword({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value,
    });

    if (error) showToast('Invalid email or password.', true);
    btn.textContent = 'Sign In'; btn.disabled = false;
});

async function handleLogout() {
    await supabaseClient.auth.signOut();
}

// 6. Form Handlers: VITALS (Matches public."Vital" Schema exactly)
document.getElementById('vitalsForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const dtVal = document.getElementById('vitalDatetime').value;

    // Check to ensure they entered at least ONE reading value
    const systolic = getNum('vitalSys');
    const diastolic = getNum('vitalDia');
    const pulse = getNum('vitalPulse');
    const weight = getNum('vitalWeight');
    const fasting = getNum('vitalFasting');
    const random = getNum('vitalRandom');

    if (systolic === null && diastolic === null && pulse === null && weight === null && fasting === null && random === null) {
        showToast("Please enter at least one value to save a reading.", true);
        return;
    }

    const payload = {
        profile_id: currentUser.id,
        reading_date_time: dtVal ? new Date(dtVal).toISOString() : null,
        systolic: systolic,
        diastolic: diastolic,
        pulse_rate: pulse,
        weight: weight,
        fasting_blood_glucose: fasting,
        random_blood_glucose: random
    };

    const { error } = await supabaseClient.from('Vital').insert([payload]);

    if (error) {
        showToast(error.message, true);
        console.error(error);
    } else {
        showToast('Reading saved successfully!');
        document.getElementById('vitalsForm').reset();
        setLocalDatetime();
        loadHistory();
    }
});

async function loadHistory() {
    const tbody = document.getElementById('historyTableBody');
    tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-gray-400">Loading...</td></tr>';

    const { data, error } = await supabaseClient
        .from('Vital')
        .select('*')
        .eq('profile_id', currentUser.id)
        .order('created_at', { ascending: false }) // Sort by newest first
        .limit(20);

    if (error) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-red-400">Error loading history</td></tr>`;
        return;
    }

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-gray-400">No readings found.</td></tr>';
        return;
    }

    currentVitalsData = data; // Save the loaded data for the Edit feature
    tbody.innerHTML = '';

    data.forEach(log => {
        let dDate = '--', dTime = '';
        if (log.reading_date_time) {
            const dateObj = new Date(log.reading_date_time);
            dDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            dTime = `<br><span class="text-xs text-gray-400">${dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>`;
        }

        const sys = log.systolic || '--';
        const dia = log.diastolic || '--';
        const pulse = log.pulse_rate || '--';

        const fasting = log.fasting_blood_glucose ? `${log.fasting_blood_glucose} <span class="text-xs text-gray-500">(F)</span>` : '--';
        const random = log.random_blood_glucose ? `${log.random_blood_glucose} <span class="text-xs text-gray-500">(R)</span>` : '--';
        const glucoseDisplay = (log.fasting_blood_glucose && log.random_blood_glucose) ? `${fasting} / ${random}` : (log.fasting_blood_glucose ? fasting : random);

        // Updated history table colors to match dark theme with Edit button
        const row = `
                    <tr class="hover:bg-gray-700 transition">
                        <td class="p-3 text-gray-200"><strong>${dDate}</strong>${dTime}</td>
                        <td class="p-3 text-red-400 font-medium">${sys} / ${dia}</td>
                        <td class="p-3 text-gray-200">${pulse}</td>
                        <td class="p-3 text-blue-400">${glucoseDisplay}</td>
                        <td class="p-3 text-green-400">${log.weight || '--'}</td>
                        <td class="p-3 text-center">
                            <button onclick="openEditModal('${log.id}')" class="text-gray-400 hover:text-blue-400 transition" title="Edit Reading">
                                <svg class="w-5 h-5 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                            </button>
                        </td>
                    </tr>
                `;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

// 7. Form Handlers: PROFILE
async function loadProfile() {
    const { data, error } = await supabaseClient.from('profile').select('*').eq('id', currentUser.id).single();

    if (data) {
        document.getElementById('profFirstName').value = data.first_name || '';
        document.getElementById('profLastName').value = data.last_name || '';
        document.getElementById('profGender').value = data.gender || '';
        document.getElementById('profBirthDate').value = data.birth_date || '';
        document.getElementById('profBloodGroup').value = data.blood_group || '';
        document.getElementById('profHeight').value = data.height || '';

        document.getElementById('profHba1c').value = data["Hba1c"] || '';
        document.getElementById('profT3').value = data["Thyroid (T3)"] || '';
        document.getElementById('profT4').value = data["Thyroid (T4)"] || '';
        document.getElementById('profTSH').value = data["Thyroid (TSH)"] || '';

        document.getElementById('profTargetWeight').value = data.target_weight || '';
        document.getElementById('profTargetSysMax').value = data.target_systolic_max || '';
        document.getElementById('profTargetDiaMax').value = data.target_diastolic_max || '';
        document.getElementById('profTargetTshMin').value = data.target_tsh_min || '';
        document.getElementById('profTargetTshMax').value = data.target_tsh_max || '';
    }
}

document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const updates = {
        id: currentUser.id,
        first_name: document.getElementById('profFirstName').value,
        last_name: document.getElementById('profLastName').value,
        gender: document.getElementById('profGender').value,
        birth_date: document.getElementById('profBirthDate').value,
        blood_group: document.getElementById('profBloodGroup').value || '',
        height: getNum('profHeight'),
        "Hba1c": getNum('profHba1c'),
        "Thyroid (T3)": getNum('profT3'),
        "Thyroid (T4)": getNum('profT4'),
        "Thyroid (TSH)": getNum('profTSH'),
        target_weight: getNum('profTargetWeight'),
        target_systolic_max: getNum('profTargetSysMax'),
        target_diastolic_max: getNum('profTargetDiaMax'),
        target_tsh_min: getNum('profTargetTshMin'),
        target_tsh_max: getNum('profTargetTshMax'),
        updated_at: new Date().toISOString()
    };

    const { error } = await supabaseClient.from('profile').upsert(updates);

    if (error) {
        showToast("Error updating profile.", true);
        console.error(error);
    } else {
        showToast("Profile updated successfully!");
    }
});

// 8. PDF Export Handler
document.getElementById('exportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('exportBtn');
    btn.textContent = 'Generating...'; btn.disabled = true;

    const startDate = document.getElementById('exportStart').value;
    const endDate = document.getElementById('exportEnd').value;

    // Ensure we cover the full range from 00:00:00 of start to 23:59:59 of end
    const startISO = new Date(`${startDate}T00:00:00`).toISOString();
    const endISO = new Date(`${endDate}T23:59:59`).toISOString();

    // Fetch filtered data
    const { data, error } = await supabaseClient
        .from('Vital')
        .select('*')
        .eq('profile_id', currentUser.id)
        .gte('reading_date_time', startISO)
        .lte('reading_date_time', endISO)
        .order('reading_date_time', { ascending: true }); // Chronological for the report

    if (error) {
        showToast("Failed to fetch data.", true);
        btn.textContent = 'Download PDF'; btn.disabled = false;
        return;
    }

    if (!data || data.length === 0) {
        showToast("No vitals found in that date range.", true);
        btn.textContent = 'Download PDF'; btn.disabled = false;
        return;
    }

    // Generate PDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // Add Header
    doc.setTextColor(0, 0, 0); // Force pure black text for the main heading
    doc.setFontSize(18);
    doc.text('OmniVital Health Report', 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100); // Force dark gray text for the sub-heading
    doc.text(`Date Range: ${startDate} to ${endDate}`, 14, 30);
    doc.text(`Total Readings: ${data.length}`, 14, 36);

    // Prepare Table Data
    const tableRows = data.map(log => {
        const dateObj = new Date(log.reading_date_time);
        const dateStr = dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
        const timeStr = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        const bp = (log.systolic || '--') + ' / ' + (log.diastolic || '--');
        const pulse = log.pulse_rate || '--';
        const fasting = log.fasting_blood_glucose ? `${log.fasting_blood_glucose} (F)` : '--';
        const random = log.random_blood_glucose ? `${log.random_blood_glucose} (R)` : '--';
        const glucose = (log.fasting_blood_glucose && log.random_blood_glucose) ? `${fasting} / ${random}` : (log.fasting_blood_glucose ? fasting : random);
        const weight = log.weight || '--';

        return [`${dateStr}\n${timeStr}`, bp, pulse, glucose, weight];
    });

    // Draw Table
    doc.autoTable({
        startY: 42,
        head: [['Date & Time', 'BP (Sys/Dia)', 'Pulse', 'Glucose', 'Weight']],
        body: tableRows,
        theme: 'striped',
        headStyles: { fillColor: [20, 184, 166] }, // matches teal-500
        styles: { fontSize: 10, cellPadding: 4 },
        bodyStyles: { textColor: 40 }
    });

    // Save File
    doc.save(`OmniVital_Report_${startDate}_to_${endDate}.pdf`);

    showToast("PDF Downloaded Successfully!");
    toggleExportModal();

    btn.textContent = 'Download PDF'; btn.disabled = false;
});

// 9. Edit Vitals Handler
function openEditModal(vitalId) {
    // Find the exact log in our globally saved data array
    const vital = currentVitalsData.find(v => String(v.id) === String(vitalId));
    if (!vital) {
        console.error("Could not find vital reading with ID:", vitalId);
        return;
    };

    document.getElementById('editVitalId').value = vital.id;

    // Format datetime for the input box
    if (vital.reading_date_time) {
        const d = new Date(vital.reading_date_time);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        document.getElementById('editDatetime').value = d.toISOString().slice(0, 16);
    } else {
        document.getElementById('editDatetime').value = '';
    }

    // Populate other fields
    document.getElementById('editSys').value = vital.systolic || '';
    document.getElementById('editDia').value = vital.diastolic || '';
    document.getElementById('editPulse').value = vital.pulse_rate || '';
    document.getElementById('editWeight').value = vital.weight || '';
    document.getElementById('editFasting').value = vital.fasting_blood_glucose || '';
    document.getElementById('editRandom').value = vital.random_blood_glucose || '';

    // Show the modal
    document.getElementById('editModal').classList.remove('hidden-view');
}

function closeEditModal() {
    document.getElementById('editModal').classList.add('hidden-view');
    document.getElementById('editForm').reset();
}

document.getElementById('editForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('editBtn');
    btn.textContent = 'Updating...'; btn.disabled = true;

    const vitalId = document.getElementById('editVitalId').value;
    const dtVal = document.getElementById('editDatetime').value;

    const systolic = getNum('editSys');
    const diastolic = getNum('editDia');
    const pulse = getNum('editPulse');
    const weight = getNum('editWeight');
    const fasting = getNum('editFasting');
    const random = getNum('editRandom');

    if (systolic === null && diastolic === null && pulse === null && weight === null && fasting === null && random === null) {
        showToast("Please enter at least one value.", true);
        btn.textContent = 'Update Reading'; btn.disabled = false;
        return;
    }

    const payload = {
        reading_date_time: dtVal ? new Date(dtVal).toISOString() : null,
        systolic: systolic,
        diastolic: diastolic,
        pulse_rate: pulse,
        weight: weight,
        fasting_blood_glucose: fasting,
        random_blood_glucose: random
    };

    // Update database where id matches the hidden ID field
    const { error } = await supabaseClient.from('Vital').update(payload).eq('id', vitalId);

    if (error) {
        showToast(error.message, true);
        console.error(error);
    } else {
        showToast('Reading updated successfully!');
        closeEditModal();
        loadHistory(); // Instantly refresh the table
    }

    btn.textContent = 'Update Reading'; btn.disabled = false;
});
