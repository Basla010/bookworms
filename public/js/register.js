const form = document.getElementById('register-form');
const message = document.getElementById('message');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';

  const name = document.getElementById('name').value;
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const confirm = document.getElementById('confirm').value;

  if (password !== confirm) {
    message.textContent = 'Passwords do not match';
    return;
  }

  try {
    await postJson('/api/auth/register', { name, email, password });

    // Log the new user in right away
    const data = await postJson('/api/auth/login', { email, password });
    Auth.save(data.token, data.user);
    location.href = '/';
  } catch (error) {
    message.textContent = error.message;
  }
});