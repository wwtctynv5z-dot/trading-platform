require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const hasBrevo = !!process.env.BREVO_API_KEY;

let settings = {
  senderName: process.env.HSBC_SENDER_NAME || 'HSBC Bank',
  senderEmail: process.env.BREVO_SENDER_EMAIL || 'hsbc.support.973@gmail.com',
  subjectPrefix: process.env.HSBC_SUBJECT_PREFIX || '[HSBC Support]',
  footer: process.env.HSBC_FOOTER || "Ceci est un message automatisé de HSBC Bank. Ne répondez pas directement à cet email."
};

let messages = [];

// --- Statut ---
app.get('/api/status', (req, res) => {
  res.json({
    status: 'HSBC Support Backend actif',
    brevoConfigured: hasBrevo,
    settings
  });
});

// --- Lire paramètres ---
app.get('/api/settings', (req, res) => {
  res.json({ success: true, settings });
});

// --- Modifier paramètres ---
app.post('/api/settings', (req, res) => {
  const { senderName, senderEmail, subjectPrefix, footer } = req.body || {};
  if (senderName) settings.senderName = senderName;
  if (senderEmail) settings.senderEmail = senderEmail;
  if (subjectPrefix) settings.subjectPrefix = subjectPrefix;
  if (footer) settings.footer = footer;
  res.json({ success: true, settings });
});

// --- Envoyer email via Brevo ---
app.post('/api/send-email', async (req, res) => {
  const { to, subject, text, html } = req.body || {};

  if (!to || !subject || (!text && !html)) {
    return res.status(400).json({
      success: false,
      error: 'Destinataire, sujet et message sont requis'
    });
  }

  const finalSubject = settings.subjectPrefix + ' ' + subject;
  const finalHtml = html || `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
      <div style="background:#DB0011;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0;font-size:18px;font-weight:800">
        HSBC Bank -- Support
      </div>
      <div style="padding:20px;color:#111827;line-height:1.6">
        <p><strong>${settings.senderName}</strong></p>
        <p>${String(text || '').replace(/\n/g, '<br>')}</p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">
        <p style="font-size:12px;color:#6B7280">${settings.footer}</p>
      </div>
    </div>
  `;

  if (!hasBrevo) {
    const entry = {
      id: Date.now(), to, subject: finalSubject, text: text || '',
      status: 'sent (demo)', date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    return res.json({ success: true, demo: true, entry });
  }

  try {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify({
        sender: { name: settings.senderName, email: settings.senderEmail },
        to: [{ email: to }],
        subject: finalSubject,
        textContent: text || '',
        htmlContent: finalHtml
      })
    });

    const data = await resp.json();

    if (!resp.ok) {
      throw new Error(data.message || 'Erreur Brevo');
    }

    const entry = {
      id: Date.now(), to, subject: finalSubject, text: text || '',
      status: 'sent', messageId: data.messageId,
      date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    res.json({ success: true, entry });

  } catch (error) {
    const entry = {
      id: Date.now(), to, subject: finalSubject, text: text || '',
      status: 'failed', error: error.message,
      date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    res.status(500).json({ success: false, error: error.message });
  }
});

// --- Historique ---
app.get('/api/messages', (req, res) => {
  res.json({ success: true, messages });
});

// --- Supprimer message ---
app.delete('/api/messages/:id', (req, res) => {
  messages = messages.filter(m => String(m.id) !== String(req.params.id));
  res.json({ success: true });
});

// --- Servir le frontend (index.html, manifest.json, sw.js) ---
const frontendPath = path.join(__dirname, '..');
app.use(express.static(frontendPath));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`HSBC Support Backend (Brevo) démarré sur le port ${PORT}`);
});