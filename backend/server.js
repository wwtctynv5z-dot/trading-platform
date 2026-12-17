require('dotenv').config();
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const sgMail = require('@sendgrid/mail');
const webpush = require('web-push');

const app = express();
app.use(cors());
app.use(express.json());

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

webpush.setVapidDetails(
  'mailto:admin@tondomaine.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

let pushSubscriptions = [];

app.get('/', (req, res) => res.json({ status: 'HSBC backend actif' }));

app.post('/api/send-sms', async (req, res) => {
  const { to, body } = req.body;
  if (!to || !body) return res.status(400).json({ success: false, error: 'Destinataire et message requis' });
  try {
    const message = await twilioClient.messages.create({ body, from: process.env.TWILIO_PHONE_NUMBER, to });
    res.json({ success: true, sid: message.sid, status: message.status });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/send-email', async (req, res) => {
  const { to, subject, text, html } = req.body;
  if (!to || !subject || (!text && !html)) return res.status(400).json({ success: false, error: 'Champs manquants' });
  try {
    const result = await sgMail.send({ to, from: process.env.SENDGRID_FROM_EMAIL, subject, text: text || '', html: html || text });
    res.json({ success: true, statusCode: result[0].statusCode });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post('/api/push/subscribe', (req, res) => {
  pushSubscriptions.push(req.body);
  res.json({ success: true, count: pushSubscriptions.length });
});

app.post('/api/push/send', async (req, res) => {
  const { title, body } = req.body;
  if (pushSubscriptions.length === 0) return res.json({ success: false, message: 'Aucun abonné' });
  const payload = JSON.stringify({ title: title || 'HSBC', body: body || 'Notification', icon: '/icon-192.png' });
  let sent = 0, failed = 0;
  for (const sub of pushSubscriptions) {
    try { await webpush.sendNotification(sub, payload); sent++; }
    catch (err) { failed++; if (err.statusCode === 410 || err.statusCode === 404) pushSubscriptions = pushSubscriptions.filter(s => s.endpoint !== sub.endpoint); }
  }
  res.json({ success: true, sent, failed, total: pushSubscriptions.length });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`HSBC backend démarré sur le port ${PORT}`));