import nodemailer from 'nodemailer';

export type InviteDeliveryStatus = 'sent' | 'not_configured';

interface WelcomeEmail {
  to: string;
  name: string;
  inviteUrl: string;
  expiresAt: Date;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  from: string;
  auth?: {
    user: string;
    pass: string;
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();

  if (!host) return null;
  if (!from) {
    throw new Error('SMTP_FROM must be configured when SMTP_HOST is set');
  }

  const secure = ['true', '1', 'yes'].includes((process.env.SMTP_SECURE || '').toLowerCase());
  const port = Number(process.env.SMTP_PORT || (secure ? 465 : 587));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid TCP port');
  }

  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  if (Boolean(user) !== Boolean(pass)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must both be configured');
  }

  return {
    host,
    port,
    secure,
    from,
    auth: user && pass ? { user, pass } : undefined,
  };
}

export async function sendWelcomeEmail(email: WelcomeEmail): Promise<InviteDeliveryStatus> {
  const config = getSmtpConfig();
  if (!config) return 'not_configured';

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
  });

  const safeName = escapeHtml(email.name);
  const safeInviteUrl = escapeHtml(email.inviteUrl);
  const expiration = email.expiresAt.toUTCString();

  await transporter.sendMail({
    from: config.from,
    to: email.to,
    subject: 'Welcome to Vaultline — set your password',
    text: [
      `Hello ${email.name},`,
      '',
      'A Vaultline administrator created an account for you.',
      'Set your password using this single-use link:',
      email.inviteUrl,
      '',
      `This link expires on ${expiration}.`,
      'If you were not expecting this invitation, you can ignore this email.',
    ].join('\n'),
    html: [
      `<p>Hello ${safeName},</p>`,
      '<p>A Vaultline administrator created an account for you.</p>',
      `<p><a href="${safeInviteUrl}">Set your Vaultline password</a></p>`,
      `<p>This single-use link expires on ${escapeHtml(expiration)}.</p>`,
      '<p>If you were not expecting this invitation, you can ignore this email.</p>',
    ].join(''),
  });

  return 'sent';
}
