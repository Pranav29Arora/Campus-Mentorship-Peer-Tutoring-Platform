const env = require('../config/env');

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Resolves Brevo configuration from environment variables.
 */
const getBrevoConfig = () => {
  const apiKey = (env.BREVO_API_KEY || process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (
    env.EMAIL_FROM ||
    process.env.EMAIL_FROM ||
    env.EMAIL_USER ||
    process.env.EMAIL_USER ||
    'parthdoomra@gmail.com'
  ).trim();

  if (!apiKey) {
    return null;
  }

  return { apiKey, fromEmail };
};

/**
 * Sends a transactional email directly via Brevo's HTTPS API (port 443).
 */
const sendViaBrevo = async ({ apiKey, fromEmail, to, toName, replyTo, subject, text, html }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const resp = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'CampusConnect', email: fromEmail },
        to: [{ email: to, ...(toName ? { name: toName } : {}) }],
        replyTo: { email: replyTo || fromEmail },
        subject,
        htmlContent: html,
        textContent: text
      }),
      signal: controller.signal
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(`Brevo API error (${resp.status}): ${data.message || JSON.stringify(data)}`);
    }

    return { messageId: data.messageId || `brevo_${Date.now()}` };
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * Logs Brevo configuration status on server launch.
 */
const initEmailService = () => {
  const cfg = getBrevoConfig();
  if (cfg) {
    console.log(`[Email] Brevo API ready (sender: ${cfg.fromEmail})`);
  } else {
    console.warn('[Email] ⚠️ BREVO_API_KEY is not set — booking emails will be skipped.');
  }
};

/**
 * Formats a clean, modern HTML email template for booking notifications.
 */
const buildEmailTemplate = ({ recipientRole, recipientName, otherPartyLabel, otherPartyName, slot }) => {
  const isMentor = recipientRole === 'mentor';
  const heading = isMentor ? 'New Tutoring Session Booked!' : 'Session Booking Confirmed!';
  const messageLead = isMentor
    ? `A student has booked an upcoming tutoring session with you on <strong>CampusConnect</strong>.`
    : `Your tutoring session with your mentor has been successfully scheduled and confirmed on <strong>CampusConnect</strong>.`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${heading}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #f8fafc;
      margin: 0;
      padding: 0;
      color: #1e293b;
    }
    .wrapper {
      max-width: 580px;
      margin: 30px auto;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
      border: 1px solid #e2e8f0;
    }
    .header {
      background: linear-gradient(135deg, #4f46e5 0%, #6366f1 100%);
      padding: 32px 28px;
      text-align: center;
      color: #ffffff;
    }
    .header h1 {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .header p {
      margin: 6px 0 0 0;
      font-size: 13px;
      color: #e0e7ff;
    }
    .content {
      padding: 32px 28px;
    }
    .greeting {
      font-size: 16px;
      font-weight: 600;
      color: #0f172a;
      margin-bottom: 12px;
    }
    .lead-text {
      font-size: 14px;
      line-height: 1.6;
      color: #475569;
      margin-bottom: 24px;
    }
    .details-card {
      background-color: #f1f5f9;
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 24px;
      border: 1px solid #cbd5e1;
    }
    .details-row {
      display: flex;
      justify-content: space-between;
      padding: 8px 0;
      border-bottom: 1px dashed #cbd5e1;
      font-size: 13px;
    }
    .details-row:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }
    .details-label {
      font-weight: 600;
      color: #64748b;
    }
    .details-val {
      font-weight: 700;
      color: #0f172a;
      text-align: right;
    }
    .cta-container {
      text-align: center;
      margin-top: 28px;
      margin-bottom: 12px;
    }
    .btn {
      display: inline-block;
      background-color: #4f46e5;
      color: #ffffff !important;
      text-decoration: none;
      padding: 12px 28px;
      border-radius: 10px;
      font-weight: 700;
      font-size: 14px;
      box-shadow: 0 4px 10px rgba(79, 70, 229, 0.25);
    }
    .footer {
      background-color: #f8fafc;
      padding: 20px;
      text-align: center;
      font-size: 11px;
      color: #94a3b8;
      border-top: 1px solid #f1f5f9;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>CampusConnect</h1>
      <p>Academic Peer Mentorship & Tutoring</p>
    </div>

    <div class="content">
      <div class="greeting">Hello ${recipientName || 'there'},</div>
      <p class="lead-text">${messageLead}</p>

      <div class="details-card">
        <div class="details-row">
          <span class="details-label">${otherPartyLabel}</span>
          <span class="details-val">${otherPartyName}</span>
        </div>
        <div class="details-row">
          <span class="details-label">Subject / Topic</span>
          <span class="details-val">${slot.subject || 'General Mentorship'}</span>
        </div>
        <div class="details-row">
          <span class="details-label">Session Date</span>
          <span class="details-val">${slot.date}</span>
        </div>
        <div class="details-row">
          <span class="details-label">Session Time</span>
          <span class="details-val">${slot.startTime} - ${slot.endTime}</span>
        </div>
        <div class="details-row">
          <span class="details-label">Status</span>
          <span class="details-val" style="color: #059669;">Confirmed (Ready)</span>
        </div>
      </div>

      <p class="lead-text" style="font-weight: 500;">
        Please log in to your dashboard to view your booking schedule, prepare for the session, or launch the live video room when it begins.
      </p>

      <div class="cta-container">
        <a href="${env.FRONTEND_URL || env.CORS_ORIGIN || 'http://localhost:5173'}/bookings" class="btn">View Bookings Calendar</a>
      </div>
    </div>

    <div class="footer">
      This is an automated instant notification from CampusConnect. If you did not expect this email, please contact platform support.
    </div>
  </div>
</body>
</html>
`;
};

/**
 * Sends instant booking emails to both mentor and student in parallel.
 *
 * @param {Object} mentor - { name, email }
 * @param {Object} student - { name, email }
 * @param {Object} slot - { date, startTime, endTime, subject }
 * @param {Object} [options] - { sendToStudent: boolean }
 */
const sendBookingEmail = async (mentor, student, slot, options = { sendToStudent: true }) => {
  const brevo = getBrevoConfig();
  if (!brevo) {
    console.warn('[Email] Skipping booking emails: BREVO_API_KEY is not configured.');
    return { success: false, reason: 'missing_brevo_api_key' };
  }

  const { apiKey, fromEmail } = brevo;
  const tasks = [];

  console.log(`[Email] 🚀 Dispatching Brevo booking emails -> Mentor: "${mentor?.email}", Student: "${student?.email}"`);

  // 1. Task: Send notification to Mentor
  if (mentor && mentor.email && mentor.email.trim()) {
    tasks.push((async () => {
      try {
        const info = await sendViaBrevo({
          apiKey,
          fromEmail,
          to: mentor.email.trim(),
          toName: mentor.name || 'Mentor',
          subject: `New Session Booked: ${student?.name || 'A Student'} booked ${slot?.subject || 'Tutoring'} (${slot?.date})`,
          text: `Hello ${mentor.name || 'Mentor'},\n\nA student (${student?.name || 'Student'}) has booked and confirmed a tutoring session with you on CampusConnect.\n\nSession Details:\n- Subject: ${slot?.subject || 'General Mentorship'}\n- Date: ${slot?.date}\n- Time: ${slot?.startTime || slot?.start_time} - ${slot?.endTime || slot?.end_time}\n- Student: ${student?.name || 'Student'}\n- Status: Confirmed\n\nPlease check your CampusConnect dashboard for session details.`,
          html: buildEmailTemplate({
            recipientRole: 'mentor',
            recipientName: mentor.name || 'Mentor',
            otherPartyLabel: 'Student Name',
            otherPartyName: student?.name || 'Junior Student',
            slot: {
              date: slot.date,
              startTime: slot.startTime || slot.start_time,
              endTime: slot.endTime || slot.end_time,
              subject: slot.subject
            }
          })
        });

        console.log(`=============================================================`);
        console.log(`📧 [BREVO EMAIL DISPATCHED] MENTOR Notification Sent!`);
        console.log(`   To: ${mentor.email} (${mentor.name || 'Mentor'})`);
        console.log(`   Message ID: ${info.messageId}`);
        console.log(`=============================================================`);

        return { recipient: 'mentor', success: true, id: info.messageId };
      } catch (err) {
        console.error(`[Email Error] ❌ Failed to send Brevo email to MENTOR (${mentor.email}):`, err.message || err);
        return { recipient: 'mentor', success: false, error: err.message };
      }
    })());
  } else {
    console.warn('[Email] ⚠️ Skipping mentor email: Mentor email address is missing or empty.');
  }

  // 2. Task: Send confirmation to Student
  if (options.sendToStudent !== false) {
    if (student && student.email && student.email.trim()) {
      tasks.push((async () => {
        try {
          const info = await sendViaBrevo({
            apiKey,
            fromEmail,
            to: student.email.trim(),
            toName: student.name || 'Student',
            subject: `Session Confirmed with ${mentor?.name || 'Your Mentor'} (${slot?.date})`,
            text: `Hello ${student.name || 'Student'},\n\nYour tutoring session with ${mentor?.name || 'Mentor'} on CampusConnect has been successfully booked and confirmed.\n\nSession Details:\n- Subject: ${slot?.subject || 'General Mentorship'}\n- Date: ${slot?.date}\n- Time: ${slot?.startTime || slot?.start_time} - ${slot?.endTime || slot?.end_time}\n- Mentor: ${mentor?.name || 'Senior Mentor'}\n- Status: Confirmed\n\nPlease check your CampusConnect dashboard to join the live video session when it begins.`,
            html: buildEmailTemplate({
              recipientRole: 'student',
              recipientName: student.name || 'Student',
              otherPartyLabel: 'Teacher / Mentor Name',
              otherPartyName: mentor?.name || 'Senior Mentor',
              slot: {
                date: slot.date,
                startTime: slot.startTime || slot.start_time,
                endTime: slot.endTime || slot.end_time,
                subject: slot.subject
              }
            })
          });

          console.log(`=============================================================`);
          console.log(`📧 [BREVO EMAIL DISPATCHED] STUDENT Confirmation Sent!`);
          console.log(`   To: ${student.email} (${student.name || 'Student'})`);
          console.log(`   Message ID: ${info.messageId}`);
          console.log(`=============================================================`);

          return { recipient: 'student', success: true, id: info.messageId };
        } catch (err) {
          console.error(`[Email Error] ❌ Failed to send Brevo email to STUDENT (${student.email}):`, err.message || err);
          return { recipient: 'student', success: false, error: err.message };
        }
      })());
    } else {
      console.warn('[Email] ⚠️ Skipping student confirmation email: Student email address is missing or empty.');
    }
  }

  // 3. Task: Send platform administrator copy if sender is not already mentor or student
  if (fromEmail && fromEmail !== mentor?.email?.trim() && fromEmail !== student?.email?.trim()) {
    tasks.push((async () => {
      try {
        const adminInfo = await sendViaBrevo({
          apiKey,
          fromEmail,
          to: fromEmail,
          toName: 'Administrator',
          subject: `[Admin Alert] Booking Scheduled: ${student?.name} with ${mentor?.name} (${slot?.date})`,
          text: `Booking scheduled on CampusConnect:\n\nStudent: ${student?.name} (${student?.email})\nMentor: ${mentor?.name} (${mentor?.email})\nDate: ${slot?.date} ${slot?.startTime || slot?.start_time}\nSubject: ${slot?.subject}`,
          html: buildEmailTemplate({
            recipientRole: 'admin',
            recipientName: 'Administrator',
            otherPartyLabel: 'Session Pair',
            otherPartyName: `${student?.name} & ${mentor?.name}`,
            slot: {
              date: slot.date,
              startTime: slot.startTime || slot.start_time,
              endTime: slot.endTime || slot.end_time,
              subject: slot.subject
            }
          })
        });

        console.log(`[Email] ✅ Admin copy delivered via Brevo to: ${fromEmail} (ID: ${adminInfo.messageId})`);
        return { recipient: 'admin', success: true, id: adminInfo.messageId };
      } catch (err) {
        console.warn(`[Email Admin Copy Notice]`, err.message);
        return { recipient: 'admin', success: false, error: err.message };
      }
    })());
  }

  const results = await Promise.allSettled(tasks);
  return {
    success: true,
    provider: 'brevo',
    results: results.map(r => r.value || { error: r.reason })
  };
};

/**
 * Dedicated helper to send confirmation to student.
 */
const sendStudentConfirmationEmail = async (student, mentor, slot) => {
  return sendBookingEmail(mentor, student, slot, { sendToStudent: true });
};

/**
 * Test helper to verify Brevo email deliverability directly to any address
 */
const sendTestEmail = async (targetEmail) => {
  const brevo = getBrevoConfig();
  if (!brevo) throw new Error('Brevo is not configured. Set BREVO_API_KEY and EMAIL_FROM.');

  return sendViaBrevo({
    apiKey: brevo.apiKey,
    fromEmail: brevo.fromEmail,
    to: targetEmail,
    subject: 'CampusConnect Test Email Delivery',
    text: `This is a test email sent from CampusConnect via Brevo to confirm email delivery is active.\n\nSent at: ${new Date().toISOString()}`,
    html: `
      <div style="font-family: sans-serif; padding: 20px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; max-width: 500px; margin: auto;">
        <h2 style="color: #4f46e5; margin-top: 0;">CampusConnect Test Email</h2>
        <p style="color: #334155; font-size: 14px;">This test confirms that Brevo email delivery is active and working correctly.</p>
        <p style="color: #64748b; font-size: 12px;">Sent at: <strong>${new Date().toLocaleString()}</strong></p>
      </div>
    `
  });
};

module.exports = {
  sendBookingEmail,
  sendStudentConfirmationEmail,
  initEmailService,
  sendTestEmail
};
