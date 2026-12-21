import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Item} from '../entity/item/Item';
import {In} from 'typeorm';
import {stemLikeTerms} from '../search/text';
import {ItemInput} from '../inputs/ItemInput';
import {Monster} from '../entity/monster/Monster';
import {ItemType, ItemSubType, WeaponCategory, WeaponProperty, WeaponMastery, PoisonType} from '../enums';
import {ItemFilterInput} from '../inputs/ItemFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';
import {LegacyItem} from '../entity/item/LegacyItem';
import {ItemBase} from '../entity/item/ItemBase';
import {LegacyMonster} from '../entity/monster/LegacyMonster';
import {AppDataSource} from '../data-source';
import {findRuleExcerpts, RuleExcerptRef} from '../lib/rule-excerpts';

@Resolver(() => Item)
@Service()
export class ItemResolver {
	@Query((returns) => [Item])
	async items(
		@Arg('types', () => [ItemType!], {nullable: true}) types?: ItemType[],
		@Arg('withoutBaseItem', () => Boolean, {nullable: true}) withoutBaseItem?: boolean,
		@Arg('filters', () => ItemFilterInput, {nullable: true}) filters?: ItemFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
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
				'item.baseItemId',
				'item.packContents',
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

		if (filters?.weaponCategories?.length) {
			query.andWhere('item.weaponCategory IN (:...weaponCategories)', {
				weaponCategories: filters.weaponCategories,
			});
		}

		if (filters?.firearms) {
			query.andWhere("(FIND_IN_SET('AF', item.weaponProperty) OR item.ammoId = 'firearm-bullet')");
		}

		if (filters?.rarities?.length) {
			query.andWhere('item.rarity IN (:...rarities)', {rarities: filters.rarities});
		}

		if (filters?.reqAttune) {
			query.andWhere('item.reqAttune = 1');
		}

		if (filters?.noAttune) {
			query.andWhere('(item.reqAttune IS NULL OR item.reqAttune = 0)');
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

		if (filters?.parentIds?.length) {
			query.andWhere('item.parentId IN (:...parentIds)', {parentIds: filters.parentIds});
		}

		return sliceWindow(await query.getMany(), window);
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

		item.ruleExcerpts = await findRuleExcerpts(itemRuleRefs(item));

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
		item.subType || item.baseItem?.subType || item.parentItem?.baseItem?.subType || item.parentItem?.subType || []
	);
}

function hasOnlySubType(item: Item, subType: ItemSubType): boolean {
	const subTypes = getItemSubTypes(item);
	return subTypes.length === 1 && subTypes[0] === subType;
}

const WEAPON_PROPERTY_RULE: Partial<Record<WeaponProperty, RuleExcerptRef>> = {
	[WeaponProperty.Ammunition]: {ruleId: 'ammunition'},
	[WeaponProperty.AmmunitionFirearms]: {ruleId: 'firearms', section: 'Боеприпас огнестрельного оружия'},
	[WeaponProperty.Heavy]: {ruleId: 'heavy'},
	[WeaponProperty.TwoHand]: {ruleId: 'two-handed'},
	[WeaponProperty.TwoHandUnlessMounted]: {ruleId: 'two-handed'},
	[WeaponProperty.Versatile]: {ruleId: 'versatile'},
	[WeaponProperty.Finesse]: {ruleId: 'finesse'},
	[WeaponProperty.Light]: {ruleId: 'light'},
	[WeaponProperty.Thrown]: {ruleId: 'thrown'},
	[WeaponProperty.Loading]: {ruleId: 'loading'},
	[WeaponProperty.Reach]: {ruleId: 'reach-property'},
	[WeaponProperty.Reload]: {ruleId: 'firearms', section: 'Перезарядка'},
	[WeaponProperty.BurstFire]: {ruleId: 'firearms', section: 'Автоматическое'},
};

const WEAPON_MASTERY_RULE: Record<WeaponMastery, string> = {
	[WeaponMastery.Topple]: 'topple',
	[WeaponMastery.Graze]: 'graze',
	[WeaponMastery.Nick]: 'nick',
	[WeaponMastery.Push]: 'push',
	[WeaponMastery.Slow]: 'slow',
	[WeaponMastery.Sap]: 'sap',
	[WeaponMastery.Vex]: 'vex',
	[WeaponMastery.Cleave]: 'cleave',
};

const WEAPON_CATEGORY_RULE: Record<string, string> = {
	[WeaponCategory.Martial]: 'martial-weapons',
	[WeaponCategory.Simple]: 'simple-weapons',
	Martial: 'martial-weapons',
	Simple: 'simple-weapons',
};

const POISON_RULE: Record<PoisonType, string> = {
	[PoisonType.Contact]: 'contact-poison',
	[PoisonType.Ingested]: 'ingested-poison',
	[PoisonType.Inhaled]: 'inhaled-poison',
	[PoisonType.Injury]: 'injury-poison',
};

function itemRuleRefs(item: Item): RuleExcerptRef[] {
	const refs: RuleExcerptRef[] = [];
	const inherited = <K extends keyof Item>(key: K) =>
		item[key] || item.baseItem?.[key] || item.parentItem?.[key] || item.parentItem?.baseItem?.[key];
	const add = (ref: RuleExcerptRef) => {
		if (!refs.some((r) => r.ruleId === ref.ruleId && r.section === ref.section)) refs.push(ref);
	};

	for (const property of inherited('weaponProperty') || []) {
		const ref = WEAPON_PROPERTY_RULE[property];
		if (ref) add(ref);
	}
	if (inherited('range')) add({ruleId: 'range'});
	for (const mastery of inherited('weaponMastery') || []) add({ruleId: WEAPON_MASTERY_RULE[mastery]});

	const category = inherited('weaponCategory');
	if (category && WEAPON_CATEGORY_RULE[category]) add({ruleId: WEAPON_CATEGORY_RULE[category]});

	if (hasOnlySubType(item, ItemSubType.Light)) add({ruleId: 'light-armor'});
	else if (hasOnlySubType(item, ItemSubType.Medium)) add({ruleId: 'medium-armor'});
	else if (hasOnlySubType(item, ItemSubType.Heavy)) add({ruleId: 'heavy-armor'});

	if (inherited('stealth')) add({ruleId: 'armor', section: 'Скрытность'});
	if (item.type === ItemType.TackAndHarness && item.id === 'barding')
		add({ruleId: 'mounts', section: 'Броня для скакунов'});

	if (item.poisonType) add({ruleId: POISON_RULE[item.poisonType]});

	if (item.type === ItemType.ArtisansTools) {
		add({ruleId: 'tools', section: 'Умение в инструментах'});
		add({ruleId: 'tools', section: 'Инструменты ремесленника'});
	}
	if (item.type === ItemType.GamingSet) add({ruleId: 'tools', section: 'Игровой набор'});
	if (getItemSubTypes(item).includes(ItemSubType.Instrument))
		add({ruleId: 'tools', section: 'Музыкальный инструмент'});

	if (item.type === ItemType.Ship || item.type === ItemType.Vehicle) {
		add({ruleId: 'vehicles', section: 'Скорость'});
		add({ruleId: 'vehicles', section: 'Починка судна'});
		if (item.crew) add({ruleId: 'vehicles', section: 'Экипаж'});
		if (item.capPassenger) add({ruleId: 'vehicles', section: 'Пассажиры'});
		if (item.vehDmgThresh) add({ruleId: 'damage-threshold'});
	}

	return refs;
}
