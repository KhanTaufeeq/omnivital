// 1. Initialize Supabase
const supabaseUrl = 'https://iqioowswktgwxpgztjai.supabase.co';
const supabaseKey = 'sb_publishable_CfpYICWdJ7JB0A3lX3jq6g_opAAfATL';
const supabase = window.supabase.createClient(supabaseUrl, supabaseKey);

let currentUser = null;

// 2. The Auth Guard & Initial Load
async function initializePage() {
    // Check if there is an active login session
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
        // If no session exists, boot them back to the login page
        window.location.href = 'index.html';
        return;
    }

    currentUser = session.user;
    await loadProfileData();
}

// 3. Fetch Data to Pre-fill the Form
async function loadProfileData() {
    const { data, error } = await supabase
        .from('profile')
        .select('*')
        .eq('id', currentUser.id)
        .single(); // We only expect one row per user

    if (error) {
        console.error('Error loading profile:', error);
        return;
    }

    if (data) {
        // Populate the inputs with the database values
        document.getElementById('firstName').value = data.first_name || '';
        document.getElementById('lastName').value = data.last_name || '';
        document.getElementById('dob').value = data.dob || '';
        document.getElementById('gender').value = data.gender || '';
        document.getElementById('bloodGroup').value = data.blood_group || '';
        document.getElementById('height').value = data.height || '';
        document.getElementById('diabeticStatus').value = data.diabetic_status || 'None';
        document.getElementById('thyroidStatus').value = data.thyroid_status || 'None';

        // Populate Targets
        document.getElementById('targetWeight').value = data.target_weight || '';
        document.getElementById('targetSystolicMax').value = data.target_systolic_max || '';
        document.getElementById('targetDiastolicMax').value = data.target_diastolic_max || '';
        document.getElementById('targetSugarMin').value = data.target_sugar_min || '';
        document.getElementById('targetSugarMax').value = data.target_sugar_max || '';
        document.getElementById('targetTshMin').value = data.target_tsh_min || '';
        document.getElementById('targetTshMax').value = data.target_tsh_max || '';
    }
}

// 4. Handle Form Submission (Save Data)
document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusMessage = document.getElementById('statusMessage');
    statusMessage.style.color = 'var(--text-muted)';
    statusMessage.textContent = 'Saving changes...';

    // Helper function to convert empty strings to null for numeric fields
    const getNum = (val) => val === '' ? null : parseFloat(val);

    const updates = {
        id: currentUser.id, // Supabase requires the ID to know which row to update
        first_name: document.getElementById('firstName').value,
        last_name: document.getElementById('lastName').value,
        dob: document.getElementById('dob').value || null,
        gender: document.getElementById('gender').value || null,
        blood_group: document.getElementById('bloodGroup').value || null,
        height: getNum(document.getElementById('height').value),
        diabetic_status: document.getElementById('diabeticStatus').value,
        thyroid_status: document.getElementById('thyroidStatus').value,

        target_weight: getNum(document.getElementById('targetWeight').value),
        target_systolic_max: getNum(document.getElementById('targetSystolicMax').value),
        target_diastolic_max: getNum(document.getElementById('targetDiastolicMax').value),
        target_sugar_min: getNum(document.getElementById('targetSugarMin').value),
        target_sugar_max: getNum(document.getElementById('targetSugarMax').value),
        target_tsh_min: getNum(document.getElementById('targetTshMin').value),
        target_tsh_max: getNum(document.getElementById('targetTshMax').value)
    };

    // Use "upsert" to update the existing row
    const { error } = await supabase
        .from('profile')
        .upsert(updates);

    if (error) {
        statusMessage.style.color = '#ff6b6b';
        statusMessage.textContent = 'Error saving profile.';
        console.error(error);
    } else {
        statusMessage.style.color = '#51cf66'; // Success green
        statusMessage.textContent = 'Profile updated successfully!';

        // Clear message after 3 seconds
        setTimeout(() => { statusMessage.textContent = ''; }, 3000);
    }
});

// Handle Logout
document.getElementById('logoutBtn').addEventListener('click', async () => {
    // 1. Tell Supabase to clear the active tokens and kill the session
    const { error } = await supabase.auth.signOut();

    if (error) {
        console.error('Error logging out:', error);
        alert('Failed to log out cleanly.');
        return;
    }

    // 2. Boot them instantly back to the login screen
    window.location.href = 'index.html';
});

// Run the initialization sequence as soon as the script loads
initializePage();
