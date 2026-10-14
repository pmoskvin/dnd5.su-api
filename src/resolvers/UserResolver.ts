import {Arg, Ctx, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {User} from '../entity/User';
import {UserInput} from '../inputs/UserInput';
import * as bcrypt from 'bcrypt';
import {Context} from 'vm';
import {createHash, randomBytes} from 'crypto';
import {MoreThan} from 'typeorm';
import {PasswordReset} from '../entity/PasswordReset';
import {sendMail} from '../lib/mailer';
import {normalizeEmail, userByEmail} from '../lib/user-email';

const RESET_TTL = 60 * 60 * 1000;
const RESET_LIMIT = 3;
const MIN_PASSWORD_LENGTH = 6;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** запросы сброса за последний час по ключу (почта или IP): держим в памяти, после рестарта счётчик обнуляется */
const resetRequests = new Map<string, number[]>();

/** true, если по ключу уже исчерпан лимит запросов за час; иначе запоминает этот запрос */
function limitReached(key: string) {
	const now = Date.now();
	const recent = (resetRequests.get(key) || []).filter((time) => now - time < RESET_TTL);
	if (recent.length >= RESET_LIMIT) {
		resetRequests.set(key, recent);
		return true;
	}
	resetRequests.set(key, [...recent, now]);
	return false;
}

@Resolver(() => User)
@Service()
export class UserResolver {
	@Query((returns) => User, {nullable: true})
	async currentUser(@Ctx() {user}: Context): Promise<User> {
		return user;
	}

	@Mutation((returns) => User)
	async login(
		@Arg('email') email: string,
		@Arg('password') password: string,
		@Arg('remember', {nullable: true}) remember: boolean,
		@Ctx() context: Context,
	): Promise<User> {
		const candidates = await userByEmail(email).andWhere('user.isDeleted = 0').getMany();
		let user: User | undefined;
		for (const candidate of candidates) {
			if (await bcrypt.compare(password.trim(), candidate.password)) {
				user = candidate;
				break;
			}
		}

		if (user) {
			// новый идентификатор сессии на вход: иначе вошедшим можно стать по заранее подсунутой куке
			await new Promise<void>((done, fail) =>
				context.ctx.req.session.regenerate((error: unknown) => (error ? fail(error) : done())),
			);
			context.ctx.req.session.userId = user.id;
			if (remember) {
				const month = 30 * 24 * 60 * 60 * 1000;
				context.ctx.req.session.cookie.expires = new Date(Date.now() + month);
				context.ctx.req.session.cookie.maxAge = month;
			}
			const {password, createdAt, updatedAt, isDeleted, ...userProps} = user;
			return userProps as User;
		} else throw new Error('Пользователь с таким логином или паролем не найден');
	}

	@Mutation(() => Boolean)
	async register(@Arg('user') user: UserInput, @Ctx() context: Context): Promise<boolean> {
		const email = normalizeEmail(user.email);
		if (!email) throw new Error('Укажите E-mail');
		if (await userByEmail(email).getOne()) {
			throw new Error('Такой E-mail уже кем-то используется!');
		}

		const nickname = (user.nickname || '').trim();
		if (nickname.length < 2 || nickname.length > 50) throw new Error('Ник должен быть от 2 до 50 символов');

		const hash = await bcrypt.hash(user.password, 10);

		const created = await (User.create({...user, nickname, email, password: hash} as Partial<User>) as User).save();
		await new Promise<void>((done, fail) =>
			context.ctx.req.session.regenerate((error: unknown) => (error ? fail(error) : done())),
		);
		context.ctx.req.session.userId = created.id;
		return true;
	}

	/** Всегда отвечает true, чтобы по ответу нельзя было узнать, зарегистрирована ли почта */
	@Mutation(() => Boolean)
	async requestPasswordReset(@Arg('email') email: string, @Ctx() context: Context): Promise<boolean> {
		const normalized = normalizeEmail(email);
		if (!normalized || limitReached(`email:${normalized}`) || limitReached(`ip:${context.ctx.req.ip}`)) return true;

		const user = await userByEmail(normalized).andWhere('user.isDeleted = 0').getOne();
		if (!user) return true;

		const token = randomBytes(32).toString('hex');
		await PasswordReset.create({
			userId: user.id,
			tokenHash: hashToken(token),
			expiresAt: new Date(Date.now() + RESET_TTL),
		}).save();

		const link = `${process.env.SITE_URL || 'http://localhost:3000'}/reset-password?token=${token}`;
		await sendMail(
			user.email,
			'Восстановление пароля',
			`Здравствуйте!

Чтобы задать новый пароль, перейдите по ссылке (действует час):
${link}

Если вы не запрашивали восстановление, просто проигнорируйте это письмо.`,
		);
		return true;
	}

	@Mutation(() => Boolean)
	async resetPassword(@Arg('token') token: string, @Arg('password') password: string): Promise<boolean> {
		const newPassword = (password || '').trim();
		if (newPassword.length < MIN_PASSWORD_LENGTH) {
			throw new Error(`Пароль должен быть не короче ${MIN_PASSWORD_LENGTH} символов`);
		}

		const reset = await PasswordReset.findOne({
			where: {tokenHash: hashToken(token || ''), expiresAt: MoreThan(new Date())},
		});
		if (!reset || reset.usedAt) throw new Error('Ссылка недействительна или устарела');

		const user = await User.findOne({where: {id: reset.userId, isDeleted: false}});
		if (!user) throw new Error('Ссылка недействительна или устарела');

		user.password = await bcrypt.hash(newPassword, 10);
		await user.save();
		// все выданные этому пользователю ссылки гасим: использованной должна остаться только последняя
		await PasswordReset.update({userId: user.id}, {usedAt: new Date()});
		return true;
	}

	@Mutation((returns) => Boolean)
	async logout(@Ctx() context: Context): Promise<boolean> {
		context.ctx.req.session.destroy();
		return true;
	}
}
