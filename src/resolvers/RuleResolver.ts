import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Rule} from '../entity/Rule';
import {RuleInput} from '../inputs/RuleInput';
import {RuleFilterInput} from '../inputs/RuleFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const SHORT = ['rule.id', 'rule.title', 'rule.originalTitle', 'rule.alternativeTitles', 'rule.parentId', 'rule.tags'];

@Resolver(() => Rule)
@Service()
export class RuleResolver {
	@Query(() => [Rule])
	async rules(
		@Arg('filters', () => RuleFilterInput, {nullable: true}) filters?: RuleFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Rule.createQueryBuilder('rule')
			.leftJoinAndSelect('rule.parent', 'parent')
			.select([...SHORT, 'rule.updatedAt', 'rule.source', 'parent.id', 'parent.title', 'parent.originalTitle'])
			.orderBy('rule.title', 'ASC')
			.addOrderBy('rule.id', 'ASC');

		const scope = [];
		const scopeParams: Record<string, string[]> = {};
		if (filters?.ids?.length) {
			scope.push('rule.id IN (:...ids)');
			scopeParams.ids = filters.ids;
		}
		if (filters?.parentIds?.length) {
			scope.push('rule.parentId IN (:...parentIds)');
			scopeParams.parentIds = filters.parentIds;
		}
		if (scope.length) {
			query.andWhere(`(${scope.join(' OR ')})`, scopeParams);
		}

		if (filters?.tags?.length) {
			const tags = `CASE WHEN rule.tags IS NOT NULL AND rule.tags <> '' THEN rule.tags ELSE parent.tags END`;
			query.andWhere(
				`(${filters.tags.map((_, index) => `FIND_IN_SET(:tag${index}, ${tags})`).join(' OR ')})`,
				Object.fromEntries(filters.tags.map((tag, index) => [`tag${index}`, tag])),
			);
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `JSON_SEARCH(rule.source, 'one', :source${index}) IS NOT NULL`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, source])),
			);
		}

		return sliceWindow(await query.getMany(), window);
	}

	@Query(() => Rule)
	async rule(@Arg('id') id: string) {
		return Rule.findOne({where: {id}});
	}

	@FieldResolver(() => Rule, {nullable: true, description: 'Семейство, в которое входит статья'})
	async parent(@Root() rule: Rule) {
		if (!rule.parentId) return null;
		if (rule.parent !== undefined) return rule.parent;
		return Rule.findOne({where: {id: rule.parentId}, select: ['id', 'title', 'originalTitle']});
	}

	@FieldResolver(() => [Rule], {description: 'Статьи семейства: состояния, действия, опасности'})
	async children(@Root() rule: Rule) {
		return Rule.createQueryBuilder('rule')
			.select([...SHORT, 'rule.summary'])
			.where('rule.parentId = :id', {id: rule.id})
			.orderBy('rule.title', 'ASC')
			.getMany();
	}

	@Mutation(() => Rule)
	@Authorized('admin')
	async createRule(@Arg('id') id: string, @Arg('rule') input: RuleInput) {
		if (!ID_PATTERN.test(id)) throw new Error('Адрес статьи — латиница в нижнем регистре, цифры и дефисы');
		if (await Rule.existsBy({id})) throw new Error(`Статья «${id}» уже есть`);
		input.parentId = input.parentId || null;
		if (input.title) input.title = capitalize(input.title);
		await this.checkParent(id, input.parentId);
		await Rule.create({...input, id} as Partial<Rule>).save();
		return this.rule(id);
	}

	@Mutation(() => Rule)
	@Authorized('admin')
	async updateRule(@Arg('id') id: string, @Arg('rule') input: RuleInput) {
		const rule = await Rule.findOneBy({id});
		if (!rule) throw new Error('Статья не найдена');
		if (input.parentId !== undefined) input.parentId = input.parentId || null;
		if (input.title) input.title = capitalize(input.title);
		await this.checkParent(id, input.parentId);
		Object.assign(rule, input);
		rule.id = id;
		await rule.save();
		return this.rule(id);
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async deleteRule(@Arg('id') id: string) {
		const result = await Rule.delete({id});
		if (!result.affected) throw new Error('Статья не найдена');
		return true;
	}

	private async checkParent(id: string, parentId?: string | null) {
		if (!parentId) return;
		if (parentId === id) throw new Error('Статья не может входить в саму себя');
		const parent = await Rule.findOne({where: {id: parentId}, select: ['id', 'parentId']});
		if (!parent) throw new Error(`Статьи «${parentId}» нет`);
		if (parent.parentId) throw new Error('Семейства не вкладываются друг в друга: у родителя уже есть родитель');
	}
}
