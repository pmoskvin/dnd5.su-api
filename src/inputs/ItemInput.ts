import {Field, InputType} from 'type-graphql';
import {Item} from '../entity/item/Item';
import {
	AgeType,
	DamageType,
	ItemRarity,
	ItemSubType,
	ItemTier,
	ItemType,
	PoisonType,
	WeaponCategory,
	WeaponProperty,
} from '../enums';

@InputType()
export class ItemInput implements Partial<Item> {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	description!: string;

	@Field(() => ItemType, {nullable: true})
	type!: ItemType;
	@Field(() => [ItemSubType], {nullable: true})
	subType!: ItemSubType[];
	@Field(() => ItemTier, {nullable: true})
	tier!: ItemTier;
	@Field(() => ItemRarity, {nullable: true})
	rarity!: ItemRarity;
	@Field({nullable: true})
	wondrous!: boolean;
	@Field({nullable: true})
	reqAttune!: boolean;
	@Field({nullable: true})
	reqAttuneText!: string;
	@Field({nullable: true})
	weight!: number;
	@Field({nullable: true})
	price!: number;
	@Field({nullable: true})
	crew!: number;
	@Field({nullable: true})
	vehAc!: number;
	@Field({nullable: true})
	vehHp!: number;
	@Field({nullable: true})
	vehSpeed!: number;
	@Field({nullable: true})
	capPassenger!: number;
	@Field({nullable: true})
	capCargo!: number;
	@Field({nullable: true})
	vehDmgThresh!: number;
	@Field({nullable: true})
	strength!: number;
	@Field({nullable: true})
	stealth!: boolean;
	@Field(() => PoisonType, {nullable: true})
	poisonType!: PoisonType;
	@Field(() => WeaponCategory, {nullable: true})
	weaponCategory!: WeaponCategory;
	@Field(() => [WeaponProperty], {nullable: true})
	weaponProperty!: WeaponProperty[];
	@Field(() => AgeType, {nullable: true})
	age!: AgeType;
	@Field({nullable: true})
	range!: string;
	@Field({nullable: true})
	dmg1!: string;
	@Field({nullable: true})
	dmg2!: string;
	@Field(() => DamageType, {nullable: true})
	dmgType!: DamageType;
	@Field({nullable: true})
	bonusWeapon!: string;
	@Field({nullable: true})
	bonusWeaponDamage!: string;
	@Field({nullable: true})
	ac!: number;
	@Field({nullable: true})
	bonusAc!: number;
	@Field({nullable: true})
	speed!: number;
	@Field({nullable: true})
	carryingCapacity!: number;
	@Field({nullable: true})
	reloadCount!: number;
}
