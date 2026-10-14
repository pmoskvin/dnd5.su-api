import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {WikiArticle, WikiNavbox} from '../entity/WikiArticle';
import {WikiArticleInput} from '../inputs/WikiArticleInput';
import {Any} from '../Any';
import {GameMap} from '../entity/map/GameMap';

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const MAX_DEPTH = 20;
const SHORT = ['wikiArticle.id', 'wikiArticle.title', 'wikiArticle.originalTitle', 'wikiArticle.types'];
const HIDDEN_TYPE = 'concept';
const NAVBOX_SCOPE: Record<string, string[] | null> = {
	god: null,
	pantheon: null,
	person: null,
	organization: null,
	race: null,
	world: null,
	continent: null,
	region: ['continent'],
	realm: ['continent'],
	island: ['continent'],
	city: ['region'],
	fortress: ['region'],
	forest: ['region'],
	hills: ['region'],
	mountains: ['region'],
	swamp: ['region'],
	water: ['region'],
	place: ['region'],
	district: ['city', 'fortress'],
	street: ['city', 'fortress'],
	building: ['city', 'fortress'],
};
const NAVBOX_EXTRA: Record<string, string[]> = {street: ['district'], building: ['district']};

@Resolver(() => WikiArticle)
@Service()
export class WikiResolver {
	@Query(() => [WikiArticle])
	async wikiArticles(
		@Arg('tag', () => String, {nullable: true}) tag?: string | null,
		@Arg('ids', () => [String], {nullable: true, description: 'только эти статьи, вместе с карточкой'})
		ids?: string[] | null,
	) {
		const query = WikiArticle.createQueryBuilder('wikiArticle')
			.select([...SHORT, 'wikiArticle.tags', 'wikiArticle.updatedAt'])
			.orderBy('wikiArticle.title', 'ASC');
		if (tag) query.where('FIND_IN_SET(:tag, wikiArticle.tags)', {tag});
		if (ids) {
			if (!ids.length) return [];
			query.addSelect('wikiArticle.infobox').andWhereInIds(ids);
		}
		return query.getMany();
	}

	@Query(() => WikiArticle)
	async wikiArticle(@Arg('id') id: string) {
		return WikiArticle.findOne({where: {id}});
	}

	@FieldResolver(() => Any, {nullable: true})
	infobox(@Root() article: WikiArticle) {
		return article.infobox;
	}

	/** цепочка родителей от самого верхнего до непосредственного: хлебные крошки */
	@FieldResolver(() => [WikiArticle])
	async ancestors(@Root() article: WikiArticle) {
		const chain: WikiArticle[] = [];
		const seen = new Set([article.id]);
		let parentId = article.parentId;
		while (parentId && !seen.has(parentId) && chain.length < MAX_DEPTH) {
			seen.add(parentId);
			const parent = await WikiArticle.findOne({
				where: {id: parentId},
				select: ['id', 'title', 'originalTitle', 'types', 'parentId'],
			});
			if (!parent) break;
			chain.unshift(parent);
			parentId = parent.parentId;
		}
		return chain;
	}

	/** интерактивная карта с тем же id, что у статьи: Вотердип, Врата Балдура, Фейрун */
	@FieldResolver(() => GameMap, {nullable: true})
	async gameMap(@Root() article: WikiArticle) {
		return GameMap.findOne({where: {id: article.id}, select: ['id', 'title']});
	}

	@FieldResolver(() => [WikiArticle])
	async children(@Root() article: WikiArticle) {
		return this.childrenOf(article.id, true);
	}

	@FieldResolver(() => [WikiNavbox], {
		description:
			'Списки статей того же типа в конце статьи: государства Фейруна, города региона, улицы и районы города, все боги',
	})
	async navboxes(@Root() article: WikiArticle): Promise<WikiNavbox[]> {
		const type = (article.types || []).find((item) => item !== HIDDEN_TYPE) || '';
		const ancestors = await this.ancestors(article);
		const parent = ancestors[ancestors.length - 1] || null;
		const scopeTypes = type in NAVBOX_SCOPE ? NAVBOX_SCOPE[type] : undefined;
		const scope =
			scopeTypes === null
				? null
				: scopeTypes
					? [...ancestors].reverse().find((item) => item.types?.some((t) => scopeTypes.includes(t))) || parent
					: parent;
		if (scopeTypes !== null && !scope) return [];

		const navboxes: WikiNavbox[] = [];
		for (const listType of [type, ...(NAVBOX_EXTRA[type] || [])]) {
			const articles = await this.articlesOfType(listType, scope?.id ?? null, !!scopeTypes);
			if (articles.length > 1) navboxes.push({type: listType, scope, articles});
		}
		return navboxes;
	}

	/** союзы и организации из карточки статьи: infobox.memberOf */
	@FieldResolver(() => [WikiArticle])
	async memberOf(@Root() article: WikiArticle) {
		const ids = (article.infobox as {memberOf?: unknown} | null)?.memberOf;
		if (!Array.isArray(ids) || !ids.length) return [];
		const found = await WikiArticle.createQueryBuilder('wikiArticle').select(SHORT).whereInIds(ids).getMany();
		return ids.map((id) => found.find((item) => item.id === id)).filter(Boolean);
	}

	/** статьи, у которых эта указана в «Входит в»: города Альянса лордов */
	@FieldResolver(() => [WikiArticle])
	async members(@Root() article: WikiArticle) {
		return WikiArticle.createQueryBuilder('wikiArticle')
			.select(SHORT)
			.where(`JSON_CONTAINS(wikiArticle.infobox, JSON_QUOTE(:id), '$.memberOf')`, {id: article.id})
			.orderBy('wikiArticle.title', 'ASC')
			.getMany();
	}

	@Mutation(() => WikiArticle)
	@Authorized('admin')
	async createWikiArticle(@Arg('id') id: string, @Arg('wikiArticle') input: WikiArticleInput) {
		if (!ID_PATTERN.test(id)) throw new Error('Адрес статьи — латиница в нижнем регистре, цифры и дефисы');
		if (await WikiArticle.existsBy({id})) throw new Error(`Статья «${id}» уже есть`);
		input.parentId = input.parentId || null;
		if (input.title) input.title = capitalize(input.title);
		await this.checkParent(id, input.parentId);
		const article = WikiArticle.create({...input, id} as Partial<WikiArticle>);
		await article.save();
		return this.wikiArticle(id);
	}

	@Mutation(() => WikiArticle)
	@Authorized('admin')
	async updateWikiArticle(@Arg('id') id: string, @Arg('wikiArticle') input: WikiArticleInput) {
		const article = await WikiArticle.findOneBy({id});
		if (!article) throw new Error('Статья не найдена');
		if (input.parentId !== undefined) input.parentId = input.parentId || null;
		if (input.title) input.title = capitalize(input.title);
		await this.checkParent(id, input.parentId);
		Object.assign(article, input);
		article.id = id;
		await article.save();
		return this.wikiArticle(id);
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async deleteWikiArticle(@Arg('id') id: string) {
		const result = await WikiArticle.delete({id});
		if (!result.affected) throw new Error('Статья не найдена');
		return true;
	}

	private async articlesOfType(type: string, scopeId: string | null, deep: boolean) {
		const query = WikiArticle.createQueryBuilder('wikiArticle').select(SHORT).orderBy('wikiArticle.title', 'ASC');
		if (type) query.where('FIND_IN_SET(:type, wikiArticle.types)', {type});
		else query.where('(wikiArticle.types IS NULL OR wikiArticle.types = :hidden)', {hidden: HIDDEN_TYPE});
		if (!scopeId) return query.getMany();
		if (!deep) return query.andWhere('wikiArticle.parentId = :scopeId', {scopeId}).getMany();
		const tree: {id: string}[] = await WikiArticle.query(
			'WITH RECURSIVE tree AS (SELECT id FROM wiki_article WHERE parentId = ? UNION ALL SELECT w.id FROM wiki_article w JOIN tree ON w.parentId = tree.id) SELECT id FROM tree',
			[scopeId],
		);
		if (!tree.length) return [];
		return query.andWhereInIds(tree.map((row) => row.id)).getMany();
	}

	private childrenOf(parentId: string, withInfobox = false) {
		return WikiArticle.createQueryBuilder('wikiArticle')
			.select(withInfobox ? [...SHORT, 'wikiArticle.infobox'] : SHORT)
			.where('wikiArticle.parentId = :parentId', {parentId})
			.orderBy('wikiArticle.title', 'ASC')
			.getMany();
	}

	private async checkParent(id: string, parentId?: string | null) {
		let current = parentId;
		for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
			if (current === id) throw new Error('Статья не может находиться внутри самой себя');
			const parent = await WikiArticle.findOne({where: {id: current}, select: ['id', 'parentId']});
			if (!parent) throw new Error(`Родительской статьи «${current}» нет`);
			current = parent.parentId;
		}
	}
}
