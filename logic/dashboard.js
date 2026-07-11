// 1. Initialize Supabase
const supabaseUrl = 'https://iqioowswktgwxpgztjai.supabase.co';
const supabaseKey = 'sb_publishable_CfpYICWdJ7JB0A3lX3jq6g_opAAfATL';
const supabase = window.supabase.createClient(supabaseUrl, supabaseKey);

let currentUser = null;

// 2. Auth Guard & Initial Page Setup
async function checkAuth() {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
        // No user logged in? Redirect to login gateway
        window.location.href = 'index.html';
        return;
    }

    currentUser = session.user;

    // Setup default time picker to right now
    setDefaultDateTime();

    // Trigger the initial history load as soon as auth is verified
    await fetchHistory();
}

// Pre-fill the input with local datetime formatted cleanly for HTML5
function setDefaultDateTime() {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('readingDatetime').value = now.toISOString().slice(0, 16);
}

async function fetchHistory() {
    const tbody = document.getElementById('historyTableBody');
    const thead = document.getElementById('historyTableHead');

    // Show a loading state
    tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--text-muted);">Loading history...</td></tr>';

    // 1. Read the filters
    const timeValue = document.getElementById('timeFilter').value;

    // Grab all the checked filter chips and put their values in an array (e.g., ['bp', 'weight'])
    const activeChips = Array.from(document.querySelectorAll('.chip-group input:checked')).map(cb => cb.value);

    // 2. Base Query
    let query = supabase
        .from('vital')
        .select('*')
        .eq('profile_id', currentUser.id)
        .order('reading_datetime', { ascending: false });
    
    // 3. Apply Time Filter
    if (timeValue !== 'all') {
        const cutoffDate = new Date();
        if (timeValue === 'today') {
            cutoffDate.setHours(0, 0, 0, 0); // start of today
        } else {
            cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeValue));
        }
        query = query.gte('reading_datetime', cutoffDate.toISOString());
    }

    // 4. Apply Vital Filter (Only fetch rows that contain the selected data)
    if (activeChips.length > 0) {
        // We build an "OR" string for Supabase so it only returns rows matching the checked chips
        let orConditions = [];
        if (activeChips.includes('bp')) orConditions.push('systolic.not.is.null');
        if (activeChips.includes('pulse')) orConditions.push('pulse.not.is.null');
        if (activeChips.includes('sugar')) orConditions.push('blood_sugar.not.is.null');
        if (activeChips.includes('weight')) orConditions.push('weight.not.is.null');
        if (activeChips.includes('thyroid')) orConditions.push('tsh.not.is.null');

        query = query.or(orConditions.join(','));
    }

    // Execute the query
    const { data, error } = await query;

    if (error) {
        console.error('Error loading history:', error);
        tbody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: #ff6b6b;">Failed to load data.</td></tr>';
        return;
    }

    // Build dynamic headers
    let headerHTML = '<tr><th>Date & Time</th>';

    if (activeChips.length === 0) {
        // If no chips are selected, show a quick summary view
        headerHTML += '<th>Daily Summary</th>';
    } else {
        // Add columns exactly matching what the user selected
        if (activeChips.includes('bp')) headerHTML += '<th>BP (Sys/Dia)</th>';
        if (activeChips.includes('pulse')) headerHTML += '<th>Pulse (bpm)</th>';
        if (activeChips.includes('sugar')) headerHTML += '<th>Blood Sugar</th>';
        if (activeChips.includes('weight')) headerHTML += '<th>Weight (kg)</th>';
        if (activeChips.includes('thyroid')) headerHTML += '<th>Thyroid (TSH)</th>';
    }

    headerHTML += '<th>Notes</th></tr>';
    thead.innerHTML = headerHTML;

    // Render the rows
    tbody.innerHTML = '';

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align: center; color: var(--text-muted);">No readings found for this selection.</td></tr>`;
        return;
    }

    data.forEach(log => {
        const dateObj = new Date(log.reading_datetime);
        const displayDate = dateObj.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
        const displayTime = dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

        let rowHTML = `<td><strong>${displayDate}</strong><br><span style="color: var(--text-muted); font-size: 12px;">${displayTime}</span></td>`;

        if (activeChips.length === 0) {
            // Build a quick text summary of what they logged that day
            let summary = [];
            if (log.systolic) summary.push(`BP: ${log.systolic}/${log.diastolic}`);
            if (log.blood_sugar) summary.push(`Sugar: ${log.blood_sugar}`);
            if (log.weight) summary.push(`Weight: ${log.weight}kg`);
            rowHTML += `<td>${summary.join(' | ') || 'No data'}</td>`;
        } else {
            // Inject specific data points matching the headers
            if (activeChips.includes('bp')) {
                rowHTML += `<td>${log.systolic ? `${log.systolic}/${log.diastolic}` : '--'}</td>`;
            }
            if (activeChips.includes('pulse')) {
                rowHTML += `<td>${log.pulse || '--'}</td>`;
            }
            if (activeChips.includes('sugar')) {
                const context = log.sugar_context ? ` <span style="font-size:11px; color:var(--text-muted);">(${log.sugar_context})</span>` : '';
                rowHTML += `<td>${log.blood_sugar || '--'}${context}</td>`;
            }
            if (activeChips.includes('weight')) {
                rowHTML += `<td>${log.weight || '--'}</td>`;
            }
            if (activeChips.includes('thyroid')) {
                rowHTML += `<td>${log.tsh || '--'}</td>`;
            }
        }

        // Add the notes column
        rowHTML += `<td style="color: var(--text-muted); font-size: 13px;">${log.notes || ''}</td>`;

        const tr = document.createElement('tr');
        tr.innerHTML = rowHTML;
        tbody.appendChild(tr);
    });
}

// 3. Handle Vitals Form Submission
document.getElementById('vitalsForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const statusMessage = document.getElementById('statusMessage');
    statusMessage.style.color = 'var(--text-muted)';
    statusMessage.textContent = 'Saving reading...';

    // Helper: Convert blank input values to null so the database doesn't complain
    const getNum = (id) => {
        const val = document.getElementById(id).value;
        return val === '' ? null : parseFloat(val);
    };

    const vitalPayload = {
        profile_id: currentUser.id, // Links this entry to the authenticated user
        reading_datetime: document.getElementById('readingDatetime').value,

        // Cardiovascular inputs
        systolic: getNum('systolic'),
        diastolic: getNum('diastolic'),
        pulse: getNum('pulse'),

        // Metabolic & Body inputs
        blood_sugar: getNum('bloodSugar'),
        sugar_context: document.getElementById('sugarContext').value || null,
        weight: getNum('weight'),

        // Thyroid panel inputs
        tsh: getNum('tsh'),
        free_t3: getNum('ft3'),
        free_t4: getNum('ft4'),

        // Subjective notes
        notes: document.getElementById('notes').value || null
    };

    // Execute the database insert operation
    const { error } = await supabase
        .from('vital')
        .insert([vitalPayload]);

    if (error) {
        statusMessage.style.color = '#ff6b6b';
        statusMessage.textContent = 'Error saving log. Please try again.';
        console.error(error);
    } else {
        statusMessage.style.color = '#51cf66';
        statusMessage.textContent = 'Log saved successfully!';

        // Reset everything except the date/time picker
        document.getElementById('vitalsForm').reset();
        setDefaultDateTime();

        // Clear success message after 3 seconds
        setTimeout(() => { statusMessage.textContent = ''; }, 3000);

        // Note: Later, we will trigger a history table refresh function right here!
    }
    await fetchHistory();
});

document.getElementById('timeFilter').addEventListener('change', fetchHistory);

const filterChips = document.querySelectorAll('.chip-group input[type="checkbox"]');
filterChips.forEach(chip => {
    chip.addEventListener('change', fetchHistory);
});

// Run the security check instantly when the page loads
checkAuth();
