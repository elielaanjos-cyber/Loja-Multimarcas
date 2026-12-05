import "server-only";
import nodemailer from "nodemailer";

export class MailNotConfiguredError extends Error {
  readonly name = "MailNotConfiguredError";
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Envio de e-mail.
 *  - SMTP_URL definido (ex.: smtp://usuario:senha@host:587) => envia via SMTP (nodemailer). MAIL_FROM = remetente.
 *  - Sem SMTP_URL em desenvolvimento => escreve o e-mail no console (para ver o link de recuperação).
 *  - Sem SMTP_URL em produção => FALHA de forma explícita. Nunca "finge" que enviou e nunca registra o link em log.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const url = process.env.SMTP_URL;
  if (url) {
    const from = process.env.MAIL_FROM;
    if (!from) throw new MailNotConfiguredError("MAIL_FROM não está definido.");
    await nodemailer.createTransport(url).sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text });
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    console.info(`[mail:dev] Para: ${mail.to}\n[mail:dev] Assunto: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  throw new MailNotConfiguredError("SMTP_URL não está configurado: e-mail não enviado.");
}
