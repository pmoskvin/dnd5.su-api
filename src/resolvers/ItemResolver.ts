import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Item} from '../entity/item/Item';
import {In} from 'typeorm';
import {ItemInput} from '../inputs/ItemInput';
import {Monster} from '../entity/monster/Monster';
import {ItemRarity, ItemType, SourceBook} from '../enums';
import {Any} from '../Any';

type FilterValues = {
	types?: string[];
	rarities?: string[];
	reqAttune?: boolean;
	curse?: boolean;
	sources?: SourceBook[];
};

@Resolver(() => Item)
@Service()
export class ItemResolver {
	@Query((returns) => [Item])
	async items(
		@Arg('types', () => [ItemType!], {nullable: true}) types?: ItemType[],
		@Arg('withoutBaseItem', () => Boolean, {nullable: true}) withoutBaseItem?: boolean,
		@Arg('filters', () => Any, {nullable: true}) filters?: FilterValues,
	) {
		const query = Item.createQueryBuilder('item')
			.select([
				'item.id',
				'item.updatedAt',
				'item.title',
				'item.type',
				'item.wondrous',
				'item.rarity',
				'item.weaponProperty',
				'item.originalTitle',
				'item.alternativeTitles',
			])
			.orderBy('item.title', 'ASC');
		if (types) {
			query.andWhere('item.type IN (:...types)', {types});
		}
		if (withoutBaseItem) {
			query.andWhere('item.baseItemId IS NULL AND item.price > 0');
		}

		if (filters?.types?.length) {
			query.andWhere('item.type IN (:...types)', {types: filters.types.map((type) => ItemType[type])});
		}

		if (filters?.rarities?.length) {
			query.andWhere('item.rarity IN (:...rarities)', {rarities: filters.rarities.map((r) => ItemRarity[r])});
		}

		if (filters?.reqAttune) {
			query.andWhere('item.reqAttune IS NOT NULL');
		}

		if (filters?.curse) {
			query.andWhere('item.curse IS NOT NULL');
		}

		if (filters?.sources?.length) {
			query.andWhere(`(${filters.sources.map((s) => `item.source LIKE '%${s}%'`).join(' OR ')})`);
		}

		return await query.getMany();
	}

	@Query((returns) => [Item])
	@Authorized('admin')
	async findItems(@Arg('text') text: string) {
		return Item.createQueryBuilder('item')
			.addOrderBy('item.title', 'ASC')
			.where('item.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => Item)
	async item(@Arg('id') id: string) {
		const item = await Item.createQueryBuilder('item')
			.leftJoinAndSelect('item.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.where('item.id = :id', {id})
			.getOne();

		if (!item) return null;

		if (item.parentId || item.baseItemId || item.ammoId || item.requires?.items || item.excludes?.items) {
			const items = await Item.find({
				where: {
					id: In([
						item.parentId,
						item.baseItemId,
						item.ammoId,
						...(item.requires?.items || []),
						...(item.excludes?.items || []),
					]),
				},
			});
			if (item.parentId) item.parentItem = items.find((i) => i.id === item.parentId);
			if (item.baseItemId) item.baseItem = items.find((i) => i.id === item.baseItemId);
			if (item.requires?.items)
				item.requires.items = items.filter((i) => (item.requires.items as any).includes(i.id));
			if (item.excludes?.items)
				item.excludes.items = items.filter((i) => (item.excludes.items as any).includes(i.id));

			const ammoIds = [item.ammoId, item.parentItem?.ammoId, item.baseItem?.ammoId].filter(Boolean);
			let ammoItem = null;

			const nextIds = [item.parentItem?.baseItemId, item.parentItem?.ammoId, item.baseItem?.ammoId].filter(
				Boolean,
			);
			let parentItems = [];
			if (nextIds.length) {
				parentItems = await Item.find({where: {id: In([nextIds])}});
				if (item.parentItem)
					item.parentItem.baseItem = parentItems.find((i) => i.id === item?.parentItem?.baseItemId);

				if (!ammoIds.length && item.parentItem.baseItem.ammoId) {
					ammoItem = await Item.findOne({where: {id: item.parentItem.baseItem.ammoId}});
				}
			}

			if (!ammoItem && ammoIds) {
				const allItems = [...items, ...parentItems];
				ammoItem = allItems.find((i) => ammoIds.includes(i.id));
				item.ammoItem = ammoItem;
			}
		}

		if (item.type === ItemType.Mount) {
			item.mountMonster = await Monster.findOne({where: {id: item.id}});
		}

		return item;
	}

	@Mutation((returns) => Item)
	@Authorized('admin')
	async updateItem(@Arg('id') id: string, @Arg('item') itemInput: ItemInput) {
		let item = await Item.createQueryBuilder('item').where('item.id = :id', {id}).getOne();
		Object.assign(item, itemInput);
		item.id = id;
		await item.save();

		return this.item(id);
	}
}
