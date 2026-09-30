import {Arg, Authorized, Ctx, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Context} from 'vm';
import {GraphQLError} from 'graphql';
import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from '@simplewebauthn/server';

import {Any} from '../Any';
import {User} from '../entity/User';
import {UserPasskey} from '../entity/UserPasskey';
import {startSession} from '../lib/session';

const siteUrl = () => process.env.SITE_URL || 'http://localhost:3000';
const rpID = () => process.env.WEBAUTHN_RP_ID || new URL(siteUrl()).hostname;
const rpName = () => process.env.WEBAUTHN_RP_NAME || 'D&D 5e';
const origin = () => new URL(siteUrl()).origin;

const toBase64Url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const fromBase64Url = (value: string) => new Uint8Array(Buffer.from(value, 'base64url'));

@Resolver(() => UserPasskey)
@Service()
export class PasskeyResolver {
	@Authorized()
	@Query(() => [UserPasskey])
	async myPasskeys(@Ctx() {user}: Context) {
		return UserPasskey.find({where: {userId: user.id}, order: {createdAt: 'ASC'}});
	}

	@Authorized()
	@Mutation(() => Any)
	async passkeyRegistrationOptions(@Ctx() context: Context) {
		const user: User = context.user;
		const existing = await UserPasskey.find({where: {userId: user.id}});
		const options = await generateRegistrationOptions({
			rpName: rpName(),
			rpID: rpID(),
			userName: user.email,
			userID: new TextEncoder().encode(user.id),
			attestationType: 'none',
			excludeCredentials: existing.map((key) => ({id: key.id, transports: (key.transports || undefined) as any})),
			authenticatorSelection: {residentKey: 'required', userVerification: 'preferred'},
			preferredAuthenticatorType: 'localDevice',
		});
		context.ctx.req.session.webauthnChallenge = options.challenge;
		return options;
	}

	@Authorized()
	@Mutation(() => UserPasskey)
	async passkeyRegister(
		@Arg('response', () => Any) response: any,
		@Arg('name', {nullable: true}) name: string | undefined,
		@Ctx() context: Context,
	) {
		const expectedChallenge = context.ctx.req.session.webauthnChallenge;
		delete context.ctx.req.session.webauthnChallenge;
		if (!expectedChallenge) throw new Error('Запрос устарел, попробуйте ещё раз');

		let reason = '';
		const verification = await verifyRegistrationResponse({
			response,
			expectedChallenge,
			expectedOrigin: origin(),
			expectedRPID: rpID(),
		}).catch((error) => {
			reason = error?.message || '';
			return null;
		});
		if (!verification?.verified) throw new Error(`Не удалось проверить ключ${reason ? `: ${reason}` : ''}`);

		const {credential} = verification.registrationInfo;
		return UserPasskey.create({
			id: credential.id,
			userId: context.user.id,
			publicKey: toBase64Url(credential.publicKey),
			counter: credential.counter,
			transports: credential.transports || null,
			name: (name || '').trim().slice(0, 100) || 'Ключ доступа',
		}).save();
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deletePasskey(@Arg('id') id: string, @Ctx() {user}: Context) {
		await UserPasskey.delete({id, userId: user.id});
		return true;
	}

	/** Вход без ввода почты: ключ сам подскажет, чей он */
	@Mutation(() => Any)
	async passkeyLoginOptions(@Ctx() context: Context) {
		const options = await generateAuthenticationOptions({rpID: rpID(), userVerification: 'preferred'});
		context.ctx.req.session.webauthnChallenge = options.challenge;
		return options;
	}

	@Mutation(() => User)
	async passkeyLogin(@Arg('response', () => Any) response: any, @Ctx() context: Context): Promise<User> {
		const expectedChallenge = context.ctx.req.session.webauthnChallenge;
		delete context.ctx.req.session.webauthnChallenge;
		const fail = new Error('Не удалось войти по ключу');
		if (!expectedChallenge || typeof response?.id !== 'string') throw fail;

		const passkey = await UserPasskey.findOne({where: {id: response.id}});
		if (!passkey) {
			throw new GraphQLError('Этот ключ удалён с сайта. Удалите его на устройстве и войдите по паролю', {
				extensions: {code: 'PASSKEY_UNKNOWN'},
			});
		}

		const verification = await verifyAuthenticationResponse({
			response,
			expectedChallenge,
			expectedOrigin: origin(),
			expectedRPID: rpID(),
			credential: {
				id: passkey.id,
				publicKey: fromBase64Url(passkey.publicKey),
				counter: Number(passkey.counter),
				transports: (passkey.transports || undefined) as any,
			},
		}).catch(() => null);
		if (!verification?.verified) throw fail;

		const user = await User.findOne({where: {id: passkey.userId, isDeleted: false}});
		if (!user) throw fail;

		passkey.counter = verification.authenticationInfo.newCounter;
		passkey.lastUsedAt = new Date();
		await passkey.save();

		await startSession(context, user.id);
		const {password, createdAt, updatedAt, isDeleted, ...userProps} = user;
		return userProps as User;
	}
}
