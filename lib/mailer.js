const nodemailer = require('nodemailer');
const { MAIL } = require('../config');

// Real SMTP only when SMTP_HOST is set in .env
const transporter = MAIL.host
  ? nodemailer.createTransport({
      host: MAIL.host,
      port: MAIL.port,
      secure: MAIL.port === 465,
      auth: MAIL.user ? { user: MAIL.user, pass: MAIL.pass } : undefined,
    })
  : null;

// Never throws: a broken email must not break an order. Returns { sent, reason? }.
async function sendMail({ to, subject, text, html }) {
  if (!transporter) {
    console.log('\n--- EMAIL (SMTP is not set up, so it is printed here) ---');
    console.log(`To: ${to}\nSubject: ${subject}\n\n${text}`);
    console.log('---------------------------------------------------------\n');
    return { sent: false, reason: 'Email is not set up (printed in the terminal)' };
  }

  try {
    await transporter.sendMail({ from: MAIL.from, to, subject, text, html });
    return { sent: true };
  } catch (error) {
    console.error('Email failed:', error.message);
    return { sent: false, reason: 'The email could not be sent' };
  }
}

module.exports = { sendMail };
