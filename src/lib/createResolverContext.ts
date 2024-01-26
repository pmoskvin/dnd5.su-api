import ResolverContext, {Ctx} from './ResolverContext';

async function createResolverContext(ctx: Ctx) {
	if (ctx.req._resolverContext) {
		return ctx.req._resolverContext;
	}
	const resolverContext = new ResolverContext(ctx);
	await resolverContext.setUser();
	ctx.req._resolverContext = resolverContext;
	return resolverContext;
}

export default createResolverContext;
