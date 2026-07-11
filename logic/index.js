// 1. Initialize Supabase
const supabaseUrl = 'https://iqioowswktgwxpgztjai.supabase.co';
const supabaseKey = 'sb_publishable_CfpYICWdJ7JB0A3lX3jq6g_opAAfATL';
const supabase = window.supabase.createClient(supabaseUrl, supabaseKey);

// 2. Grab DOM Elements
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const showSignupBtn = document.getElementById('showSignup');
const showLoginBtn = document.getElementById('showLogin');
const errorMessage = document.getElementById('authErrorMessage');

// 3. UI Toggle Logic (What you already wrote)
showSignupBtn.addEventListener('click', () => {
    loginForm.classList.add('hidden');
    signupForm.classList.remove('hidden');
    errorMessage.textContent = '';
});

showLoginBtn.addEventListener('click', () => {
    signupForm.classList.add('hidden');
    loginForm.classList.remove('hidden');
    errorMessage.textContent = '';
});

// 4. Handle Sign Up
signupForm.addEventListener('submit', async (e) => {
    e.preventDefault(); // Prevent page reload

    const firstName = document.getElementById('signupFirstName').value;
    const lastName = document.getElementById('signupLastName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;

    // Create the user in Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
        email: email,
        password: password,
    });

    if (authError) {
        errorMessage.textContent = authError.message;
        return;
    }

    // If auth succeeds, instantly create their profile record using the returned User ID
    if (authData.user) {
        const { error: profileError } = await supabase
            .from('profile')
            .insert([
                { id: authData.user.id, first_name: firstName, last_name: lastName }
            ]);

        if (profileError) {
            console.error("Profile creation error:", profileError);
        }
    }

    // Redirect to dashboard
    window.location.href = 'dashboard.html';
});

// 5. Handle Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
    });

    if (error) {
        errorMessage.textContent = 'Invalid email or password.';
        return;
    }

    // Redirect to dashboard on success
    window.location.href = 'dashboard.html';
});
