import {Arg, Ctx, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {User} from '../entity/User';
import {UserInput} from '../inputs/UserInput';
import * as bcrypt from 'bcrypt';
import {Context} from 'vm';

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
		const user = await User.createQueryBuilder('user')
			.where('user.email = :email', {email: email.trim()})
			.andWhere('user.isDeleted = 0')
			.getOne();

		if (user && (await bcrypt.compare(password.trim(), user.password))) {
			// новый идентификатор сессии на вход: иначе вошедшим можно стать по заранее подсунутой куке
			await new Promise<void>((done, fail) =>
				context.ctx.req.session.regenerate((error: unknown) => (error ? fail(error) : done())),
			);
			context.ctx.req.session.userId = user.id;
			if (remember) {
				const month = 30 * 24 * 60 * 60 * 10000;
				context.ctx.req.session.cookie.expires = new Date(Date.now() + month);
				context.ctx.req.session.cookie.maxAge = month;
			}
			const {password, createdAt, updatedAt, isDeleted, ...userProps} = user;
			return userProps as User;
		} else throw new Error('Пользователь с таким логином или паролем не найден');
	}

	@Mutation(() => Boolean)
	async register(@Arg('user') user: UserInput, @Ctx() context: Context): Promise<boolean> {
		const existsUser = await User.findOne({where: {email: user.email.trim()}});
		if (existsUser) {
			throw new Error('Такой E-mail уже кем то используется!');
		}

		const hash = await bcrypt.hash(user.password, 10);

		await User.create({...user, password: hash} as Partial<User>).save();
		context.ctx.req.session.userId = user.id;
		return true;
	}

	@Mutation((returns) => Boolean)
	async logout(@Ctx() context: Context): Promise<boolean> {
		context.ctx.req.session.destroy();
		return true;
	}
}
