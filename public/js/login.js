const form = document.getElementById('login-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (event) => {
  event.preventDefault(); // stop the browser from reloading the page
  message.textContent = '';

  try {
    const data = await postJson('/api/auth/login', {
      email: document.getElementById('email').value,
      password: document.getElementById('password').value,
    });

    Auth.save(data.token, data.user);
    location.href = '/';
  } catch (error) {
    message.textContent = error.message;
  }
});