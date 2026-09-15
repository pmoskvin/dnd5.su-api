import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Item} from '../entity/item/Item';
import {In} from 'typeorm';
import {ItemInput} from '../inputs/ItemInput';
import {Monster} from '../entity/monster/Monster';
import {ItemType} from '../enums';
import {ItemFilterInput} from '../inputs/ItemFilterInput';

@Resolver(() => Item)
@Service()
export class ItemResolver {
	@Query((returns) => [Item])
	async items(
		@Arg('types', () => [ItemType!], {nullable: true}) types?: ItemType[],
		@Arg('withoutBaseItem', () => Boolean, {nullable: true}) withoutBaseItem?: boolean,
		@Arg('filters', () => ItemFilterInput, {nullable: true}) filters?: ItemFilterInput,
	) {
		const query = Item.createQueryBuilder('item')
			.select([
				'item.id',
				'item.updatedAt',
				'item.title',
				'item.type',
				'item.subType',
				'item.wondrous',
				'item.rarity',
				'item.weaponProperty',
				'item.originalTitle',
				'item.alternativeTitles',
			])
			.orderBy('item.title', 'ASC');
		if (types) {
			query.andWhere('item.type IN (:...argTypes)', {argTypes: types});
		}
		if (withoutBaseItem) {
			query.andWhere('item.baseItemId IS NULL AND item.price > 0');
		}

		const bookTypes = [
			...(filters?.types?.length ? ['item.type IN (:...types)'] : []),
			...(filters?.wondrous ? ['item.wondrous = 1'] : []),
		];
		if (bookTypes.length) {
			query.andWhere(`(${bookTypes.join(' OR ')})`, {types: filters?.types});
		}

		if (filters?.subTypes?.length) {
			query.andWhere(
				`(${filters.subTypes.map((_, index) => `FIND_IN_SET(:subType${index}, item.subType)`).join(' OR ')})`,
				Object.fromEntries(filters.subTypes.map((subType, index) => [`subType${index}`, subType])),
			);
		}

		if (filters?.rarities?.length) {
			query.andWhere('item.rarity IN (:...rarities)', {rarities: filters.rarities});
		}

		if (filters?.reqAttune) {
			query.andWhere('item.reqAttune IS NOT NULL');
		}

		if (filters?.curse) {
			query.andWhere('item.curse IS NOT NULL');
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `item.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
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
