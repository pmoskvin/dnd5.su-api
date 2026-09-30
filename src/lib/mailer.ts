import {createTransport} from 'nodemailer';

/**
 * Письмо уходит через Resend по RESEND_API_KEY, иначе через SMTP из .env.
 * Если не задано ни то, ни другое (разработка), письмо печатается в консоль API — со ссылкой, по которой можно пройти руками.
 */
export async function sendMail(to: string, subject: string, text: string) {
	if (process.env.RESEND_API_KEY) {
		const response = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
			body: JSON.stringify({from: process.env.MAIL_FROM, to, subject, text}),
		});
		if (!response.ok) throw new Error(`Resend: ${response.status} ${await response.text()}`);
		return;
	}
	if (process.env.SMTP_HOST) {
		const transport = createTransport({
			host: process.env.SMTP_HOST,
			port: Number(process.env.SMTP_PORT) || 587,
			secure: Number(process.env.SMTP_PORT) === 465,
			auth: {user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD},
		});
		await transport.sendMail({from: process.env.MAIL_FROM, to, subject, text});
		return;
	}
	console.log(`[mail] кому: ${to}\n[mail] тема: ${subject}\n${text}`);
}
