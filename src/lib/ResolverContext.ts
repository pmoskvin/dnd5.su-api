import {Request, Response} from 'express';
import {User} from '../entity/User';

export type Ctx = {
	req: Request & {span?: any; _resolverContext?: ResolverContext};
	res: Response;
};

class ResolverContext {
	user: User;
	constructor(public ctx: Ctx) {}

	async setUser() {
		if ((this.ctx.req as any).session.userId) {
			const user = await User.createQueryBuilder('user')
				.where({id: (this.ctx.req as any).session.userId})
				.getOne();

			if (user) {
				user.loginAt = new Date();
				await user.save();
				const {password, createdAt, updatedAt, isDeleted, ...currentUser} = user;

				this.user = currentUser as User;
			} else {
				(this.ctx.req as any).session.destroy(() => {});
			}
		}
	}
}

export {ResolverContext};

export default ResolverContext;
