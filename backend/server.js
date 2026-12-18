require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sgMail = require('@sendgrid/mail');

const app = express();
app.use(cors());
app.use(express.json());

// --- Configuration SendGrid (optionnelle au démarrage) ---
const hasSendGrid = process.env.SENDGRID_API_KEY &&
  process.env.SENDGRID_API_KEY.startsWith('SG.');
if (hasSendGrid) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

// --- Stockage en mémoire des messages / settings ---
let settings = {
  senderName: process.env.HSBC_SENDER_NAME || 'HSBC Bank',
  senderEmail: process.env.SENDGRID_FROM_EMAIL || 'noreply@hsbc-support.com',
  subjectPrefix: process.env.HSBC_SUBJECT_PREFIX || '[HSBC Support]',
  footer: process.env.HSBC_FOOTER || "Ceci est un message automatisé de HSBC Bank. Ne répondez pas directement à cet email."
};

let messages = [];

// --- Route d'accueil ---
app.get('/api/status', (req, res) => {
  res.json({
    status: 'HSBC Support Backend actif',
    sendgridConfigured: hasSendGrid,
    settings
  });
});

// --- Lire les paramètres ---
app.get('/api/settings', (req, res) => {
  res.json({ success: true, settings });
});

// --- Modifier les paramètres (admin) ---
app.post('/api/settings', (req, res) => {
  const { senderName, senderEmail, subjectPrefix, footer } = req.body || {};
  if (senderName) settings.senderName = senderName;
  if (senderEmail) settings.senderEmail = senderEmail;
  if (subjectPrefix) settings.subjectPrefix = subjectPrefix;
  if (footer) settings.footer = footer;
  res.json({ success: true, settings });
});

// --- Envoyer un email ---
app.post('/api/send-email', async (req, res) => {
  const { to, subject, text, html } = req.body || {};

  if (!to || !subject || (!text && !html)) {
    return res.status(400).json({
      success: false,
      error: 'Destinataire, sujet et message sont requis'
    });
  }

  // Construire l'email complet avec HSBC comme initiateur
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

  if (!hasSendGrid) {
    // Mode démo : on accepte quand même et on stocke
    const entry = {
      id: Date.now(),
      to,
      subject: finalSubject,
      text: text || '',
      status: 'sent (demo)',
      date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    return res.json({
      success: true,
      demo: true,
      message: 'Email enregistré en mode démo (SendGrid non configuré)',
      entry
    });
  }

  try {
    const msg = {
      to,
      from: {
        email: settings.senderEmail,
        name: settings.senderName
      },
      replyTo: settings.senderEmail,
      subject: finalSubject,
      text: text || '',
      html: finalHtml
    };

    const result = await sgMail.send(msg);
    const entry = {
      id: Date.now(),
      to,
      subject: finalSubject,
      text: text || '',
      status: 'sent',
      statusCode: result[0].statusCode,
      date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    res.json({ success: true, entry });
  } catch (error) {
    const entry = {
      id: Date.now(),
      to,
      subject: finalSubject,
      text: text || '',
      status: 'failed',
      error: error.message,
      date: new Date().toLocaleString('fr-FR')
    };
    messages.unshift(entry);
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.response?.body || null
    });
  }
});

// --- Historique ---
app.get('/api/messages', (req, res) => {
  res.json({ success: true, messages });
});

// --- Supprimer un message ---
app.delete('/api/messages/:id', (req, res) => {
  messages = messages.filter(m => String(m.id) !== String(req.params.id));
  res.json({ success: true });
});
// --- Servir le frontend HSBC (index.html, manifest.json, sw.js) ---
const path = require('path');
const frontendPath = path.join(__dirname, '..');
app.use(express.static(frontendPath));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`HSBC Support Backend démarré sur le port ${PORT}`);
});