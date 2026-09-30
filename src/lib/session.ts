import {Context} from 'vm';

/**
 * Начинает сессию пользователя с новым идентификатором: иначе вошедшим можно стать по заранее подсунутой куке.
 * Значения, которые нужно сохранить (например, challenge), читают до вызова.
 */
export async function startSession(context: Context, userId: string, remember = true) {
	const req = context.ctx.req;
	await new Promise<void>((done, fail) => req.session.regenerate((error: unknown) => (error ? fail(error) : done())));
	req.session.userId = userId;
	if (remember) {
		const month = 30 * 24 * 60 * 60 * 1000;
		req.session.cookie.expires = new Date(Date.now() + month);
		req.session.cookie.maxAge = month;
	}
}
