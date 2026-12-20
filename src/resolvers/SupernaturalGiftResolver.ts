import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {SupernaturalGift} from '../entity/SupernaturalGift';
import {Bastion} from '../entity/Bastion';
import {SupernaturalGiftInput} from '../inputs/SupernaturalGiftInput';
import {SupernaturalGiftFilterInput} from '../inputs/SupernaturalGiftFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KINDS = ['blessing', 'charm'];

@Resolver(() => SupernaturalGift)
@Service()
export class SupernaturalGiftResolver {
	@Query(() => [SupernaturalGift])
	async supernaturalGifts(
		@Arg('filters', () => SupernaturalGiftFilterInput, {nullable: true}) filters?: SupernaturalGiftFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = SupernaturalGift.createQueryBuilder('gift')
			.select([
				'gift.id',
				'gift.title',
				'gift.originalTitle',
				'gift.alternativeTitles',
				'gift.kind',
				'gift.bastionId',
				'gift.source',
				'gift.updatedAt',
			])
			.orderBy('gift.title', 'ASC')
			.addOrderBy('gift.id', 'ASC');

		if (filters?.kinds?.length) {
			query.andWhere('gift.kind IN (:...kinds)', {kinds: filters.kinds});
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `JSON_SEARCH(gift.source, 'one', :source${index}) IS NOT NULL`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, source])),
			);
		}

		return sliceWindow(await query.getMany(), window);
	}

	@Query(() => SupernaturalGift)
	async supernaturalGift(@Arg('id') id: string) {
		return SupernaturalGift.findOne({where: {id}});
	}

	@FieldResolver(() => Bastion, {nullable: true, description: 'Помещение Оплота, которое даёт эти чары'})
	async bastion(@Root() gift: SupernaturalGift) {
		if (!gift.bastionId) return null;
		return Bastion.findOne({
			where: {id: gift.bastionId},
			select: ['id', 'title', 'originalTitle', 'kind', 'level'],
		});
	}

	@Mutation(() => SupernaturalGift)
	@Authorized('admin')
	async createSupernaturalGift(@Arg('id') id: string, @Arg('gift') input: SupernaturalGiftInput) {
		if (!ID_PATTERN.test(id)) throw new Error('Адрес — латиница в нижнем регистре, цифры и дефисы');
		if (await SupernaturalGift.existsBy({id})) throw new Error(`Дар «${id}» уже есть`);
		this.checkKind(input.kind);
		await SupernaturalGift.create({...input, id} as Partial<SupernaturalGift>).save();
		return this.supernaturalGift(id);
	}

	@Mutation(() => SupernaturalGift)
	@Authorized('admin')
	async updateSupernaturalGift(@Arg('id') id: string, @Arg('gift') input: SupernaturalGiftInput) {
		const gift = await SupernaturalGift.findOneBy({id});
		if (!gift) throw new Error('Дар не найден');
		if (input.kind !== undefined) this.checkKind(input.kind);
		if (input.bastionId !== undefined) input.bastionId = input.bastionId || null;
		Object.assign(gift, input);
		gift.id = id;
		await gift.save();
		return this.supernaturalGift(id);
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async deleteSupernaturalGift(@Arg('id') id: string) {
		const result = await SupernaturalGift.delete({id});
		if (!result.affected) throw new Error('Дар не найден');
		return true;
	}

	private checkKind(kind?: string) {
		if (kind && !KINDS.includes(kind)) throw new Error(`Вид дара — одно из: ${KINDS.join(', ')}`);
	}
}
