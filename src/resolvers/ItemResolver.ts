import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Item} from '../entity/item/Item';
import {In} from 'typeorm';
import {stemLikeTerms} from '../search/text';
import {ItemInput} from '../inputs/ItemInput';
import {Monster} from '../entity/monster/Monster';
import {ItemType, ItemSubType, WeaponCategory, WeaponProperty, WeaponMastery, PoisonType} from '../enums';
import {ItemFilterInput} from '../inputs/ItemFilterInput';
import {LegacyItem} from '../entity/item/LegacyItem';
import {ItemBase} from '../entity/item/ItemBase';
import {LegacyMonster} from '../entity/monster/LegacyMonster';
import {AppDataSource} from '../data-source';
import {GlobalDescription} from '../entity/GlobalDescription';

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
				'item.weaponCategory',
				'item.weaponMastery',
				'item.originalTitle',
				'item.alternativeTitles',
				'item.legacyItemId',
				'item.parentId',
				'item.choose',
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
		let qb = Item.createQueryBuilder('item').addOrderBy('item.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`item.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Query(() => [Item])
	async itemsByIds(@Arg('ids', () => [String]) ids: string[]) {
		if (!ids.length) return [];
		const items = await Item.find({where: {id: In(ids)}});
		const baseIds = items.map((item) => item.baseItemId).filter(Boolean);
		const baseItems = baseIds.length ? await Item.find({where: {id: In(baseIds)}}) : [];
		for (const item of items) item.baseItem = baseItems.find((base) => base.id === item.baseItemId);
		return items;
	}

	@Query(() => Item)
	async item(@Arg('id') id: string) {
		const legacy = id.startsWith('legacy-');
		const repository = AppDataSource.getRepository<ItemBase>(legacy ? LegacyItem : Item);
		const query = repository.createQueryBuilder('item').where('item.id = :id', {id});
		if (!legacy)
			query
				.leftJoinAndSelect('item.imageLinks', 'imageLinks')
				.leftJoinAndSelect('imageLinks.image', 'image')
				.addOrderBy('imageLinks.sortOrder', 'ASC');
		const item = (await query.getOne()) as Item;

		if (!item) return null;

		if (item.parentId || item.baseItemId || item.ammoId || item.requires?.items || item.excludes?.items) {
			const items = (await repository.find({
				where: {
					id: In([
						item.parentId,
						item.baseItemId,
						item.ammoId,
						...(item.requires?.items || []),
						...(item.excludes?.items || []),
					]),
				},
			})) as Item[];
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
				parentItems = (await repository.find({where: {id: In([nextIds])}})) as Item[];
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
			item.mountMonster = legacy
				? ((await LegacyMonster.findOne({where: {id: item.id}})) as unknown as Monster)
				: await Monster.findOne({where: {id: item.id}});
		}

		item.globalDescriptions = await computeItemGlobalDescriptions(item);

		return item;
	}

	@FieldResolver((returns) => Item, {nullable: true})
	async legacyItem(@Root() item: Item) {
		if (!item.legacyItemId) return null;
		return LegacyItem.findOne({where: {id: item.legacyItemId}});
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

function getItemSubTypes(item: Item): ItemSubType[] {
	return (
		item.subType ||
		item.baseItem?.subType ||
		item.parentItem?.baseItem?.subType ||
		item.parentItem?.subType ||
		[]
	);
}

function hasOnlySubType(item: Item, subType: ItemSubType): boolean {
	const subTypes = getItemSubTypes(item);
	return subTypes.length === 1 && subTypes[0] === subType;
}

const WP_ORIGINAL_TITLE: Partial<Record<WeaponProperty, string>> = {
	[WeaponProperty.Ammunition]: 'Ammunition',
	[WeaponProperty.AmmunitionFirearms]: 'Ammunition Firearms',
	[WeaponProperty.Heavy]: 'Heavy',
	[WeaponProperty.TwoHand]: 'Two Hand',
	[WeaponProperty.Versatile]: 'Versatile',
	[WeaponProperty.Finesse]: 'Finesse',
	[WeaponProperty.Light]: 'Light',
	[WeaponProperty.Thrown]: 'Thrown',
	[WeaponProperty.Loading]: 'Loading',
	[WeaponProperty.Reach]: 'Reach',
	[WeaponProperty.Reload]: 'Reload',
	[WeaponProperty.Special]: 'Special',
	[WeaponProperty.BurstFire]: 'Burst Fire',
};

const WM_ORIGINAL_TITLE: Partial<Record<WeaponMastery, string>> = {
	[WeaponMastery.Topple]: 'Topple',
	[WeaponMastery.Graze]: 'Graze',
	[WeaponMastery.Nick]: 'Nick',
	[WeaponMastery.Push]: 'Push',
	[WeaponMastery.Slow]: 'Slow',
	[WeaponMastery.Sap]: 'Sap',
	[WeaponMastery.Vex]: 'Vex',
	[WeaponMastery.Cleave]: 'Cleave',
};

const WC_ORIGINAL_TITLE: Record<string, string> = {
	[WeaponCategory.Martial]: 'Martial',
	[WeaponCategory.Simple]: 'Simple',
	Martial: 'Martial',
	Simple: 'Simple',
};

async function computeItemGlobalDescriptions(item: Item): Promise<GlobalDescription[]> {
	type Entry = {type: string; originalTitle: string};
	const entries: Entry[] = [];

	const properties =
		item.weaponProperty ||
		item.baseItem?.weaponProperty ||
		item.parentItem?.weaponProperty ||
		item.parentItem?.baseItem?.weaponProperty;
	if (properties)
		for (const p of properties) {
			const t = WP_ORIGINAL_TITLE[p as WeaponProperty];
			if (t) entries.push({type: 'weaponProperty', originalTitle: t});
		}

	if (item.range || item.baseItem?.range || item.parentItem?.range || item.parentItem?.baseItem?.range)
		entries.push({type: 'weaponProperty', originalTitle: 'Range'});

	const masteries =
		item.weaponMastery ||
		item.baseItem?.weaponMastery ||
		item.parentItem?.weaponMastery ||
		item.parentItem?.baseItem?.weaponMastery;
	if (masteries)
		for (const m of masteries) {
			const t = WM_ORIGINAL_TITLE[m as WeaponMastery];
			if (t) entries.push({type: 'weaponMastery', originalTitle: t});
		}

	const category =
		item.weaponCategory ||
		item.baseItem?.weaponCategory ||
		item.parentItem?.weaponCategory ||
		item.parentItem?.baseItem?.weaponCategory;
	if (category && WC_ORIGINAL_TITLE[category])
		entries.push({type: 'weaponCategory', originalTitle: WC_ORIGINAL_TITLE[category]});

	if (hasOnlySubType(item, ItemSubType.Light)) entries.push({type: 'armorType', originalTitle: 'Light'});
	else if (hasOnlySubType(item, ItemSubType.Medium)) entries.push({type: 'armorType', originalTitle: 'Medium'});
	else if (hasOnlySubType(item, ItemSubType.Heavy)) entries.push({type: 'armorType', originalTitle: 'Heavy'});

	if (item.stealth || item.baseItem?.stealth || item.parentItem?.stealth || item.parentItem?.baseItem?.stealth)
		entries.push({type: 'armorProperty', originalTitle: 'Stealth'});

	if (item.type === ItemType.TackAndHarness && item.id === 'barding')
		entries.push({type: 'armorProperty', originalTitle: 'Bard'});

	const PT_ORIGINAL_TITLE: Partial<Record<PoisonType, string>> = {
		[PoisonType.Contact]: 'Contact',
		[PoisonType.Ingested]: 'Ingested',
		[PoisonType.Inhaled]: 'Inhaled',
		[PoisonType.Injury]: 'Injury',
	};
	if (item.poisonType) {
		const t = PT_ORIGINAL_TITLE[item.poisonType];
		if (t) entries.push({type: 'poison', originalTitle: t});
	}

	if (item.type === ItemType.ArtisansTools) entries.push({type: 'instrument', originalTitle: 'Artisans Tools'});
	if (item.type === ItemType.GamingSet) entries.push({type: 'instrument', originalTitle: 'Gaming Set Using'});

	const subTypes = getItemSubTypes(item);
	if (subTypes.includes(ItemSubType.Instrument))
		entries.push({type: 'instrument', originalTitle: 'Musical Instrument Using'});

	if (item.type === ItemType.Ship || item.type === ItemType.Vehicle) {
		entries.push({type: 'vehicle', originalTitle: 'Speed'});
		entries.push({type: 'vehicle', originalTitle: 'Ship Repair'});
		if (item.crew) entries.push({type: 'vehicle', originalTitle: 'Crew'});
		if (item.capPassenger) entries.push({type: 'vehicle', originalTitle: 'Cap Passenger'});
		if (item.vehDmgThresh) entries.push({type: 'vehicle', originalTitle: 'Damage Thresh'});
	}

	if (!entries.length) return [];

	const conditions = entries
		.map((_, i) => `(gd.type = :t${i} AND gd.originalTitle = :ot${i})`)
		.join(' OR ');
	const params = Object.fromEntries(
		entries.flatMap((e, i) => [
			[`t${i}`, e.type],
			[`ot${i}`, e.originalTitle],
		]),
	);

	const fetched = await GlobalDescription.createQueryBuilder('gd')
		.where(conditions, params)
		.getMany();

	const byKey = new Map(fetched.map((d) => [`${d.type}:${d.originalTitle}`, d]));
	return entries.map((e) => byKey.get(`${e.type}:${e.originalTitle}`)).filter(Boolean) as GlobalDescription[];
}
