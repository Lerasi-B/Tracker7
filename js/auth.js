const API_URL = 'http://localhost:3000';

const signupForm = document.getElementById('signupForm');
const loginForm = document.getElementById('loginForm');

// SIGNUP
if (signupForm) {
    signupForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const message = document.getElementById('message');

        const firstname = document.getElementById('firstname').value.trim();
        const lastname = document.getElementById('lastname').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        try {
            message.textContent = 'Creating account...';

            const response = await fetch(API_URL + '/api/auth/signup', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    firstname,
                    lastname,
                    email,
                    password
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || result.message || 'Signup failed');
            }

            if (result.session && result.session.access_token) {
                localStorage.setItem('access_token', result.session.access_token);
                localStorage.setItem('user', JSON.stringify(result.user));

                window.location.href = 'dashboard.html';
            } else {
                message.textContent = 'Account created. Check your email if verification is required, then login.';
            }

        } catch (error) {
            message.textContent = error.message;
        }
    });
}


// LOGIN
if (loginForm) {
    loginForm.addEventListener('submit', async function (event) {
        event.preventDefault();

        const message = document.getElementById('message');

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        try {
            message.textContent = 'Logging in...';

            const response = await fetch(API_URL + '/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || result.message || 'Login failed');
            }

            if (!result.session || !result.session.access_token) {
                throw new Error('Login successful, but no access token was returned.');
            }

            localStorage.setItem('access_token', result.session.access_token);
            localStorage.setItem('user', JSON.stringify(result.user));

            window.location.href = 'dashboard.html';

        } catch (error) {
            message.textContent = error.message;
        }
    });
}