import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Item} from '../entity/Item';
import {In} from 'typeorm';
import {ItemInput} from '../inputs/ItemInput';
import {Monster} from '../entity/Monster';
import {ItemType} from '../enums';

@Resolver(() => Item)
@Service()
export class ItemResolver {
	@Query((returns) => [Item])
	async items() {
		return Item.createQueryBuilder('item')
			.select(['item.id', 'item.title', 'item.type', 'item.wondrous'])
			.orderBy('item.title', 'ASC')
			.getMany();
	}

	@Query(() => Item)
	async item(@Arg('id') id: string) {
		const item = await Item.findOne({where: {id: id}});

		if (item.parentId || item.baseItemId || item.ammoId) {
			const items = await Item.find({where: {id: In([item.parentId, item.baseItemId, item.ammoId])}});
			if (item.parentId) item.parentItem = items.find((i) => i.id === item.parentId);
			if (item.baseItemId) item.baseItem = items.find((i) => i.id === item.baseItemId);

			const ammoIds = [item.ammoId, item.parentItem?.ammoId, item.baseItem?.ammoId].filter(Boolean);
			let ammoItem = null;

			const nextIds = [item.parentItem?.baseItemId, item.parentItem?.ammoId, item.baseItem?.ammoId].filter(
				Boolean,
			);
			let parentItems = [];
			if (nextIds.length) {
				parentItems = await Item.find({where: {id: In([nextIds])}});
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

		console.log(item.type, ItemType.MNT);
		if (item.type === ItemType.MNT) {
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
		console.log(item);
		await item.save();

		return Item.createQueryBuilder('item').where('item.id = :id', {id}).getOne();
	}
}
