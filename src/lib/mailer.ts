import nodemailer from 'nodemailer';

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env['SMTP_HOST']?.trim() &&
      process.env['SMTP_USER']?.trim() &&
      process.env['SMTP_PASS']?.trim()
  );
}

export async function sendPasswordResetEmail(params: {
  to: string;
  displayName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const host = process.env['SMTP_HOST']!.trim();
  const port = Number(process.env['SMTP_PORT'] || 587);
  const secure = process.env['SMTP_SECURE'] === 'true' || port === 465;
  const user = process.env['SMTP_USER']!.trim();
  const pass = process.env['SMTP_PASS']!.trim();
  const from = process.env['SMTP_FROM']?.trim() || user;

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject: 'Recuperação de senha — Painel do Portal',
      text: [
        `Olá, ${params.displayName || 'gestor'}.`,
        '',
        'Recebemos um pedido para redefinir a senha da sua conta.',
        `Use o link abaixo dentro de ${params.expiresMinutes} minutos (uso único):`,
        '',
        params.resetUrl,
        '',
        'Se você não solicitou essa alteração, pode ignorar este e-mail com segurança.',
      ].join('\n'),
    });

    return { sent: true };
  } catch (error) {
    console.error('SMTP password reset email failed:', error);
    return { sent: false, reason: 'smtp_delivery_error' };
  }
}
