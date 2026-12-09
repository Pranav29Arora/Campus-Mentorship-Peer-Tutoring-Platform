const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;
let initPromise = null;

/**
 * Creates a Nodemailer-compatible HTTPS API transport for Brevo (port 443).
 * Works on Render Free Tier where outbound SMTP ports (25/465/587) are blocked.
 */
const createBrevoTransport = (apiKey, fromEmail) => ({
  sendMail: async ({ to, replyTo, subject, text, html }) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          sender: { name: 'CampusConnect', email: fromEmail },
          to: [{ email: to }],
          ...(replyTo ? { replyTo: { email: replyTo } } : {}),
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
  }
});

/**
 * Creates a Nodemailer-compatible HTTPS API transport for Resend (port 443).
 * Works on Render Free Tier where outbound SMTP ports (25/465/587) are blocked.
 */
const createResendTransport = (apiKey, fromEmail) => ({
  sendMail: async ({ from, to, replyTo, subject, text, html }) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: from || `"CampusConnect" <${fromEmail}>`,
          to: [to],
          ...(replyTo ? { reply_to: replyTo } : {}),
          subject,
          html,
          text
        }),
        signal: controller.signal
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(`Resend API error (${resp.status}): ${data.message || JSON.stringify(data)}`);
      }
      return { messageId: data.id || `resend_${Date.now()}` };
    } finally {
      clearTimeout(timeout);
    }
  }
});

/**
 * Creates and returns an email transporter.
 * Priority:
 * 1. Brevo / Resend HTTPS API (works on Render Free Tier & all cloud hosts)
 * 2. Gmail SMTP via Nodemailer (works locally & on paid instances with SMTP open)
 * 3. Instant Ethereal test account fallback
 */
const getTransporter = async () => {
  const brevoKey = (env.BREVO_API_KEY || process.env.BREVO_API_KEY || '').trim();
  const resendKey = (env.RESEND_API_KEY || process.env.RESEND_API_KEY || '').trim();
  const user = (env.EMAIL_USER || process.env.EMAIL_USER || '').trim();
  const rawPass = (env.EMAIL_PASS || process.env.EMAIL_PASS || '').trim();
  const customFrom = (env.EMAIL_FROM || process.env.EMAIL_FROM || '').trim();

  // 1a. Brevo HTTPS API (recommended on Render Free Tier)
  if (brevoKey) {
    const fromEmail = customFrom || user;
    if (!fromEmail) {
      console.warn('[Email] BREVO_API_KEY is set but EMAIL_FROM / EMAIL_USER is missing.');
    } else {
      return {
        transporter: createBrevoTransport(brevoKey, fromEmail),
        fromEmail,
        isEthereal: false,
        provider: 'brevo'
      };
    }
  }

  // 1b. Resend HTTPS API (recommended on Render Free Tier with verified domain)
  if (resendKey) {
    const fromEmail = customFrom || 'onboarding@resend.dev';
    return {
      transporter: createResendTransport(resendKey, fromEmail),
      fromEmail,
      isEthereal: false,
      provider: 'resend'
    };
  }

  // 2. Live Gmail SMTP credentials configured in .env (note: Render Free Tier blocks SMTP ports 25/465/587)
  if (user && rawPass) {
    const pass = rawPass.replace(/\s+/g, '');
    return {
      transporter: nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
        family: 4,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
      }),
      fromEmail: customFrom || user,
      isEthereal: false,
      provider: 'gmail-smtp'
    };
  }

  // 2. Return cached Ethereal transporter if already initialized
  if (cachedTransporter) {
    return cachedTransporter;
  }

  // 3. Prevent duplicate simultaneous Ethereal account creations
  if (initPromise) {
    return await initPromise;
  }

  initPromise = (async () => {
    try {
      console.log('[Email] EMAIL_USER / EMAIL_PASS not set in .env -> Initializing instant Ethereal Email test service...');
      const testAccount = await nodemailer.createTestAccount();
      const etherealTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });

      cachedTransporter = {
        transporter: etherealTransporter,
        fromEmail: testAccount.user,
        isEthereal: true
      };
      console.log(`[Email] ✅ Instant Ethereal test inbox ready! Account: ${testAccount.user}`);
      return cachedTransporter;
    } catch (err) {
      console.error('[Email] Failed to initialize Ethereal test account:', err.message || err);
      return null;
    } finally {
      initPromise = null;
    }
  })();

  return await initPromise;
};

/**
 * Optional helper to pre-warm the transporter on server launch for sub-second first-email delivery.
 */
const initEmailService = () => {
  getTransporter()
    .then((svc) => {
      if (svc?.provider) {
        console.log(`[Email] Active email provider: ${svc.provider} (from: ${svc.fromEmail})`);
      }
    })
    .catch((err) => {
      console.warn('[Email] Background pre-warm notice:', err.message || err);
    });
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
  const emailService = await getTransporter();
  if (!emailService || !emailService.transporter) {
    console.warn('[Email] Skipping booking emails: Nodemailer transporter is not available.');
    return { success: false, reason: 'transporter_unavailable' };
  }

  const { transporter, fromEmail, isEthereal } = emailService;
  const tasks = [];

  console.log(`[Email] 🚀 Dispatching instant booking emails -> Mentor: "${mentor?.email}", Student: "${student?.email}"`);

  // 1. Task: Send notification to Mentor
  if (mentor && mentor.email && mentor.email.trim()) {
    tasks.push((async () => {
      try {
        const mentorMailOptions = {
          from: `"CampusConnect" <${fromEmail}>`,
          to: mentor.email.trim(),
          replyTo: fromEmail,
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
        };

        const info = await transporter.sendMail(mentorMailOptions);
        const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) : null;

        console.log(`=============================================================`);
        console.log(`📧 [INSTANT EMAIL DISPATCHED] MENTOR Notification Sent!`);
        console.log(`   To: ${mentor.email} (${mentor.name || 'Mentor'})`);
        console.log(`   Message ID: ${info.messageId}`);
        if (previewUrl) {
          console.log(`   🔗 View Rendered Email: ${previewUrl}`);
        }
        console.log(`=============================================================`);

        return { recipient: 'mentor', success: true, id: info.messageId, previewUrl };
      } catch (err) {
        console.error(`[Email Error] ❌ Failed to send email to MENTOR (${mentor.email}):`, err.message || err);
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
          const studentMailOptions = {
            from: `"CampusConnect" <${fromEmail}>`,
            to: student.email.trim(),
            replyTo: fromEmail,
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
          };

          const info = await transporter.sendMail(studentMailOptions);
          const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) : null;

          console.log(`=============================================================`);
          console.log(`📧 [INSTANT EMAIL DISPATCHED] STUDENT Confirmation Sent!`);
          console.log(`   To: ${student.email} (${student.name || 'Student'})`);
          console.log(`   Message ID: ${info.messageId}`);
          if (previewUrl) {
            console.log(`   🔗 View Rendered Email: ${previewUrl}`);
          }
          console.log(`=============================================================`);

          return { recipient: 'student', success: true, id: info.messageId, previewUrl };
        } catch (err) {
          console.error(`[Email Error] ❌ Failed to send email to STUDENT (${student.email}):`, err.message || err);
          return { recipient: 'student', success: false, error: err.message };
        }
      })());
    } else {
      console.warn('[Email] ⚠️ Skipping student confirmation email: Student email address is missing or empty.');
    }
  }

  // 3. Task: Send platform administrator copy if live Gmail is used and admin is not already recipient
  if (!isEthereal && fromEmail && fromEmail !== mentor?.email?.trim() && fromEmail !== student?.email?.trim()) {
    tasks.push((async () => {
      try {
        const adminMailOptions = {
          from: `"CampusConnect Platform" <${fromEmail}>`,
          to: fromEmail,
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
          }),
          headers: {
            'X-Priority': '1 (Highest)',
            'X-MSMail-Priority': 'High',
            'Importance': 'High'
          }
        };

        const adminInfo = await transporter.sendMail(adminMailOptions);
        console.log(`[Email] ✅ Admin copy delivered to: ${fromEmail} (ID: ${adminInfo.messageId})`);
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
    isEthereal,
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
 * Test helper to verify email deliverability directly to any address
 */
const sendTestEmail = async (targetEmail) => {
  const emailService = await getTransporter();
  if (!emailService || !emailService.transporter) throw new Error('Transporter not configured. Check EMAIL_USER and EMAIL_PASS.');
  const { transporter, fromEmail } = emailService;

  const info = await transporter.sendMail({
    from: `"CampusConnect Support" <${fromEmail}>`,
    to: targetEmail,
    subject: 'CampusConnect Test Email Delivery',
    text: `This is a test email sent from CampusConnect to confirm that your SMTP configuration is active and working.\n\nSent at: ${new Date().toISOString()}`,
    html: `
      <div style="font-family: sans-serif; padding: 20px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; max-width: 500px; margin: auto;">
        <h2 style="color: #4f46e5; margin-top: 0;">CampusConnect Test Email</h2>
        <p style="color: #334155; font-size: 14px;">This test confirms that email delivery is active and working correctly.</p>
        <p style="color: #64748b; font-size: 12px;">Sent at: <strong>${new Date().toLocaleString()}</strong></p>
      </div>
    `,
    headers: {
      'X-Priority': '1 (Highest)',
      'X-MSMail-Priority': 'High',
      'Importance': 'High'
    }
  });

  return info;
};

module.exports = {
  sendBookingEmail,
  sendStudentConfirmationEmail,
  initEmailService,
  sendTestEmail
};
