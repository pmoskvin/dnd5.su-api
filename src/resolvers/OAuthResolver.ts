import {randomBytes} from 'crypto';
import {Arg, Authorized, Ctx, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import * as bcrypt from 'bcrypt';
import {Context} from 'vm';

import {User} from '../entity/User';
import {UserIdentity} from '../entity/UserIdentity';
import {buildAuthUrl, fetchProfile, isConfigured, isOAuthProvider, OAuthProvider} from '../lib/oauth';
import {startSession} from '../lib/session';
import {normalizeEmail, userByEmail} from '../lib/user-email';

const PROVIDERS: OAuthProvider[] = ['yandex'];

const publicUser = (user: User) => {
	const {password, createdAt, updatedAt, isDeleted, ...userProps} = user;
	return userProps as User;
};

@Resolver(() => UserIdentity)
@Service()
export class OAuthResolver {
	/** Провайдеры, для которых в .env заданы ключи: кнопки показываем только для них */
	@Query(() => [String])
	oauthProviders(): string[] {
		return PROVIDERS.filter(isConfigured);
	}

	/** Адрес входа у провайдера; состояние запроса запоминается в сессии */
	@Query(() => String)
	async oauthUrl(@Arg('provider') provider: string, @Ctx() context: Context): Promise<string> {
		if (!isOAuthProvider(provider) || !isConfigured(provider)) throw new Error('Вход через этот сервис не настроен');
		const state = randomBytes(24).toString('base64url');
		context.ctx.req.session.oauth = {provider, state};
		return buildAuthUrl(provider, state);
	}

	@Mutation(() => User)
	async oauthLogin(
		@Arg('provider') provider: string,
		@Arg('code') code: string,
		@Arg('state') state: string,
		@Ctx() context: Context,
	): Promise<User> {
		const session = context.ctx.req.session;
		const saved = session.oauth;
		delete session.oauth;
		if (!isOAuthProvider(provider) || !saved || saved.provider !== provider || saved.state !== state) {
			throw new Error('Запрос входа устарел, попробуйте ещё раз');
		}
		const currentUserId: string | undefined = session.userId;

		const profile = await fetchProfile(provider, code);

		const identity = await UserIdentity.findOne({where: {provider, providerUserId: profile.id}});
		if (identity) {
			if (currentUserId && currentUserId !== identity.userId) {
				throw new Error('Этот аккаунт уже привязан к другому пользователю');
			}
			const user = await User.findOne({where: {id: identity.userId, isDeleted: false}});
			if (!user) throw new Error('Пользователь не найден');
			if (!currentUserId) await startSession(context, user.id);
			return publicUser(user);
		}

		if (currentUserId) {
			const user = await User.findOne({where: {id: currentUserId, isDeleted: false}});
			if (!user) throw new Error('Пользователь не найден');
			await UserIdentity.create({userId: user.id, provider, providerUserId: profile.id}).save();
			return publicUser(user);
		}

		const email = normalizeEmail(profile.email);
		if (!email) {
			throw new Error(
				'Сервис не передал адрес почты: добавьте почту в профиль у провайдера или зарегистрируйтесь по паролю',
			);
		}
		if (await userByEmail(email).andWhere('user.isDeleted = 0').getOne()) {
			throw new Error(
				'Пользователь с такой почтой уже есть. Войдите по паролю и привяжите аккаунт в разделе «Вход и безопасность»',
			);
		}

		// пароль случайный и никому не известен: вход у такого пользователя через сервис, ключ или восстановление по почте
		const user = await (
			User.create({
				email,
				password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
				nickname: (profile.nickname || email.split('@')[0]).slice(0, 50),
			} as Partial<User>) as User
		).save();
		await UserIdentity.create({userId: user.id, provider, providerUserId: profile.id}).save();
		await startSession(context, user.id);
		return publicUser(user);
	}

	@Authorized()
	@Query(() => [UserIdentity])
	async myIdentities(@Ctx() {user}: Context) {
		return UserIdentity.find({where: {userId: user.id}, order: {createdAt: 'ASC'}});
	}

	@Authorized()
	@Mutation(() => Boolean)
	async unlinkIdentity(@Arg('id') id: string, @Ctx() {user}: Context) {
		await UserIdentity.delete({id, userId: user.id});
		return true;
	}
}
