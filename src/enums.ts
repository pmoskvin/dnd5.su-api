import {Field, InputType, Int, ObjectType, registerEnumType} from 'type-graphql';
import {Any} from './Any';

export enum DistanceType {
	Feet = 'feet',
	Miles = 'miles',
	Self = 'self',
	Sight = 'sight',
	Touch = 'touch',
	Unlimited = 'unlimited',
}

export enum DurationUnit {
	Day = 'day',
	Hour = 'hour',
	Minute = 'minute',
	Round = 'round',
}

export enum DurationType {
	Instant = 'instant',
	Permanent = 'permanent',
	Special = 'special',
	Timed = 'timed',
}

export enum ArticleType {
	Action = 'Action',
	BonusAction = 'BonusAction',
	Reaction = 'Reaction',
	Condition = 'Condition',
	OtherCondition = 'OtherCondition',
	Disease = 'Disease',
}

export enum Ability {
	Strength = 'Strength',
	Dexterity = 'Dexterity',
	Constitution = 'Constitution',
	Wisdom = 'Wisdom',
	Intelligence = 'Intelligence',
	Charisma = 'Charisma',
}
export enum SourceBook {
	PHB = 'PHB',
	MM = 'MM',
	DMG = 'DMG',
	XGE = 'XGE',
	SCAG = 'SCAG',
	XMM = 'XMM',
	XPHB = 'XPHB',
	XDMG = 'XDMG',
	AU = 'AU',
	FRHoF = 'FRHoF',
	FRAiF = 'FRAiF',
	PaBTSO = 'PaBTSO',
	ToD = 'ToD',
	DDBD = 'DDBD',
}

export enum TraitType {
	Feature = 'Feature',
	Action = 'Action',
	Reaction = 'Reaction',
	BonusAction = 'BonusAction',
	LegendaryAction = 'LegendaryAction',
	Lair = 'Lair',
}

export enum ActionType {
	Multiattack = 'Multiattack',
	FirstAttack = 'FirstAttack',
	Spellcasting = 'Spellcasting',
	Attack = 'Attack',
	Save = 'Save',
	Other = 'Other',
}

export enum Size {
	Gargantuan = 'G',
	Huge = 'H',
	Large = 'L',
	Medium = 'M',
	Small = 'S',
	Tiny = 'T',
}

export enum SpellSchool {
	Abjuration = 'A',
	Conjuration = 'C',
	Divination = 'D',
	Enchantment = 'E',
	Evocation = 'V',
	Illusion = 'I',
	Necromancy = 'N',
	Transmutation = 'T',
}

export enum AttackType {
	Melee = 'M',
	Ranged = 'R',
}

export enum ImpactType {
	Attack = 'Attack',
	Buff = 'Buff',
	Detection = 'Detection',
	Shapechanging = 'Shapechanging',
	Charmed = 'Charmed',
	Creation = 'Creation',
	Frightened = 'Frightened',
	Teleportation = 'Teleportation',
	Deception = 'Deception',
	Foreknowledge = 'Foreknowledge',
	Healing = 'Healing',
	Debuff = 'Debuff',
	Banishment = 'Banishment',
	Combat = 'Combat',
	Utility = 'Utility',
	Blinded = 'Blinded',
	Prone = 'Prone',
	Environment = 'Environment',
	Social = 'Social',
	Control = 'Control',
	Summoning = 'Summoning',
	Additional = 'Additional',
	Negation = 'Negation',
	Restrained = 'Restrained',
	Movement = 'Movement',
	Exploration = 'Exploration',
	Warding = 'Warding',
	Petrified = 'Petrified',
	Invisible = 'Invisible',
	Paralyzed = 'Paralyzed',
	Communication = 'Communication',
	Stunned = 'Stunned',
	Unconscious = 'Unconscious',
	Deafened = 'Deafened',
}

export enum RangeType {
	cone = 'cone',
	cube = 'cube',
	hemisphere = 'hemisphere',
	line = 'line',
	point = 'point',
	radius = 'radius',
	special = 'special',
	sphere = 'sphere',
	emanation = 'emanation',
}

export enum DamageType {
	acid = 'acid',
	bludgeoning = 'bludgeoning',
	cold = 'cold',
	fire = 'fire',
	force = 'force',
	lightning = 'lightning',
	necrotic = 'necrotic',
	piercing = 'piercing',
	poison = 'poison',
	psychic = 'psychic',
	radiant = 'radiant',
	slashing = 'slashing',
	thunder = 'thunder',
}

export enum FeatureType {
	Invocation = 'Invocation',
	Maneuver = 'Maneuver',
	Metamagic = 'Metamagic',
	WildMagic = 'WildMagic',
	ArcaneShot = 'ArcaneShot',
}

/** Книжный тип предмета — как он написан под названием; уточнение в ItemSubType и requires */
export enum ItemType {
	Weapon = 'W',
	Armor = 'ARM',
	Treasure = '$',
	Ship = 'SH',
	Vehicle = 'VEH',
	TradeBar = 'TB',
	TradeGood = 'TG',
	ArtisansTools = 'AT',
	Explosive = 'EXP',
	FoodAndDrink = 'FD',
	AdventuringGear = 'G',
	GamingSet = 'GS',
	Tool = 'T',
	TackAndHarness = 'TAH',
	Rod = 'RD',
	Wand = 'WD',
	Ring = 'RG',
	Mount = 'MNT',
	Potion = 'P',
	Poison = 'PO',
	Scroll = 'SC',
	SpellcastingFocus = 'SCF',
	Staff = 'ST',
}

/**
 * Подробный тип из исходных данных: уточняет книжный тип под названием через requires и excludes
 * («Броня (лёгкая или средняя)», «Оружие (любой боеприпас)»)
 */
export enum ItemTypeDetail {
	TreasureArtObject = '$A',
	TreasureGemstone = '$G',
	TradeBar = 'TB',
	TradeGood = 'TG',
	VehicleAir = 'AIR',
	VehicleWater = 'SHP',
	VehicleLand = 'VEH',
	ArtisansTools = 'AT',
	Explosive = 'EXP',
	FoodAndDrink = 'FD',
	AdventuringGear = 'G',
	GamingSet = 'GS',
	Instrument = 'INS',
	Tool = 'T',
	TackAndHarness = 'TAH',
	AnyArmor = 'AR',
	HeavyArmor = 'HA',
	MediumArmor = 'MA',
	LightArmor = 'LA',
	Shield = 'S',
	AnyAmmunition = 'AA',
	Ammunition = 'A',
	AmmunitionFirearms = 'AF',
	AnyWeapon = 'AW',
	MeleeWeapon = 'M',
	RangedWeapon = 'R',
	Rod = 'RD',
	Wand = 'WD',
	Ring = 'RG',
	Mount = 'MNT',
	Potion = 'P',
	Poison = 'PO',
	Scroll = 'SC',
	SpellcastingFocus = 'SCF',
	Other = 'OTH',
	AnimalArmor = 'BAR',
	BurstFire = 'BF',
	Staff = 'ST',
}

/** Уточнение книжного типа для фильтров и особенностей на странице: какое оружие, какая броня, какое сокровище */
export enum ItemSubType {
	Melee = 'M',
	Ranged = 'R',
	Ammunition = 'A',
	Light = 'LA',
	Medium = 'MA',
	Heavy = 'HA',
	Shield = 'S',
	Gemstone = '$G',
	ArtObject = '$A',
	Water = 'SHP',
	Air = 'AIR',
	Instrument = 'INS',
}

export enum ItemTier {
	Major = 'M',
	Minor = 'm',
}

export enum ItemRarity {
	Uncommon = 'U',
	Rare = 'R',
	VeryRare = 'VR',
	None = 'N',
	Unknown = 'UK',
	Legendary = 'L',
	Artifact = 'A',
	Common = 'C',
	UnknownMagic = 'UKM',
	Varies = 'V',
}

export enum ConditionType {
	Poisoned = 'poisoned',
	Charmed = 'charmed',
	Frightened = 'frightened',
	Grappled = 'grappled',
	Incapacitated = 'incapacitated',
	Blinded = 'blinded',
	Deafened = 'deafened',
	Prone = 'prone',
	Restrained = 'restrained',
	Petrified = 'petrified',
	Invisible = 'invisible',
	Paralyzed = 'paralyzed',
	Stunned = 'stunned',
	Unconscious = 'unconscious',
	Exhaustion = 'exhaustion',
}

export enum PoisonType {
	Ingested = 'Ingested',
	Inhaled = 'Inhaled',
	Contact = 'Contact',
	Injury = 'Injury',
}

export enum WeaponCategory {
	Martial = 'M',
	Simple = 'S',
}

export enum WeaponMastery {
	Topple = 'T',
	Graze = 'G',
	Nick = 'N',
	Push = 'P',
	Slow = 'Sl',
	Sap = 'Sp',
	Vex = 'V',
	Cleave = 'C',
}

export enum WeaponProperty {
	'Ammunition' = 'A',
	'AmmunitionFirearms' = 'AF',
	'Heavy' = 'H',
	'TwoHand' = 'TH',
	'TwoHandUnlessMounted' = 'THUM',
	'Versatile' = 'V',
	'Finesse' = 'F',
	'Light' = 'L',
	'Thrown' = 'T',
	'Loading' = 'LD',
	'Reach' = 'R',
	'Reload' = 'RLD',
	'Special' = 'S',
	'BurstFire' = 'BF',
}

export enum RechargeTime {
	Dawn = 'Dawn',
	Midnight = 'Midnight',
	Special = 'Special',
	Dusk = 'Dusk',
}

export enum AgeType {
	Renaissance = 'R',
	Modern = 'M',
	Futuristic = 'F',
}

export enum CastingTimeUnit {
	Action = 'action',
	Bonus = 'bonus',
	Hour = 'hour',
	Minute = 'minute',
	Reaction = 'reaction',
}

export enum SpeedType {
	Walk = 'walk',
	Burrow = 'burrow',
	Fly = 'fly',
	Swim = 'swim',
	Climb = 'climb',
}

export enum FeatCategory {
	Origin = 'O',
	General = 'G',
	FightingStyle = 'FS',
	EpicBones = 'EB',
	PlanarPact = 'PP',
}

export enum GlossaryType {
	Hazard = 'Hazard',
	Condition = 'Condition',
	Attitude = 'Attitude',
	AreaOfEffect = 'AreaOfEffect',
	Action = 'Action',
}

registerEnumType(FeatureType, {name: 'FeatureType'});
registerEnumType(SpellSchool, {name: 'SpellSchool'});
registerEnumType(DamageType, {name: 'DamageType'});
registerEnumType(RangeType, {name: 'RangeType'});
registerEnumType(ImpactType, {name: 'ImpactType'});
registerEnumType(AttackType, {name: 'AttackType'});
registerEnumType(Size, {name: 'Size'});
registerEnumType(TraitType, {name: 'TraitType'});
registerEnumType(ActionType, {name: 'ActionType'});
registerEnumType(SourceBook, {name: 'SourceBook'});
registerEnumType(Ability, {name: 'Ability'});
registerEnumType(ArticleType, {name: 'ArticleType'});
registerEnumType(ItemType, {name: 'ItemType'});
registerEnumType(ItemSubType, {name: 'ItemSubType'});
registerEnumType(ItemTypeDetail, {name: 'ItemTypeDetail'});
registerEnumType(ItemTier, {name: 'ItemTier'});
registerEnumType(ItemRarity, {name: 'ItemRarity'});
registerEnumType(ConditionType, {name: 'ConditionType'});
registerEnumType(PoisonType, {name: 'PoisonType'});
registerEnumType(WeaponCategory, {name: 'WeaponCategory'});
registerEnumType(WeaponProperty, {name: 'WeaponProperty'});
registerEnumType(RechargeTime, {name: 'RechargeTime'});
registerEnumType(AgeType, {name: 'AgeType'});
registerEnumType(DistanceType, {name: 'DistanceType'});
registerEnumType(DurationType, {name: 'DurationType'});
registerEnumType(DurationUnit, {name: 'DurationUnit'});
registerEnumType(CastingTimeUnit, {name: 'CastingTimeUnit'});
registerEnumType(SpeedType, {name: 'SpeedType'});
registerEnumType(WeaponMastery, {name: 'WeaponMastery'});
registerEnumType(FeatCategory, {name: 'FeatCategory'});
registerEnumType(GlossaryType, {name: 'GlossaryType'});

@ObjectType()
export class Source {
	@Field()
	book: string;

	@Field(() => Int, {nullable: true})
	page?: number;
}

@ObjectType()
export class SpellMaterialComponent {
	@Field({nullable: true})
	text: string;

	@Field(() => Any, {nullable: true})
	consume: boolean | string;

	@Field(() => Int, {nullable: true})
	coast: number;
}

@ObjectType()
export class SpellComponent {
	@Field({nullable: true})
	v: boolean;

	@Field({nullable: true})
	s: boolean;

	@Field(() => SpellMaterialComponent, {nullable: true})
	m: SpellMaterialComponent;
}

@ObjectType()
export class SpellTime {
	@Field({nullable: true})
	condition: string;

	@Field(() => CastingTimeUnit)
	unit: CastingTimeUnit;

	@Field(() => Int)
	number: number;
}

@ObjectType()
export class SpellDistance {
	@Field(() => DistanceType)
	type: DistanceType;

	@Field(() => Int, {nullable: true})
	amount: number;
}

@ObjectType()
export class SpellRange {
	@Field(() => RangeType)
	type: RangeType;

	@Field(() => SpellDistance, {nullable: true})
	distance: SpellDistance;
}

@ObjectType()
export class SpellDuration {
	@Field(() => DurationType)
	type: DurationType;

	@Field(() => DurationUnit, {nullable: true})
	units: DurationUnit;

	@Field({nullable: true})
	concentration: boolean;

	@Field({nullable: true})
	upTo: boolean;

	@Field(() => Int, {nullable: true})
	amount: number;

	@Field(() => [String], {nullable: true})
	ends: string[];
}

@ObjectType()
export class GrammaticalCase {
	@Field()
	genitive: string;
}

@ObjectType()
export class CharacterClass {
	@Field()
	classId: string;

	@Field({nullable: true})
	subClassId: string;

	@Field()
	level: number;

	@Field({nullable: true})
	startingClass: boolean;
}
@InputType()
export class CharacterClassInput {
	@Field({nullable: true})
	classId: string;

	@Field({nullable: true})
	subClassId: string;

	@Field({nullable: true})
	level: number;

	@Field({nullable: true})
	startingClass: boolean;
}

@ObjectType()
export class CharacterAbilities {
	@Field(() => Int, {nullable: true})
	Str: number;
	@Field(() => Int, {nullable: true})
	Dex: number;
	@Field(() => Int, {nullable: true})
	Con: number;
	@Field(() => Int, {nullable: true})
	Wis: number;
	@Field(() => Int, {nullable: true})
	Int: number;
	@Field(() => Int, {nullable: true})
	Cha: number;
}
@InputType()
export class CharacterAbilitiesInput {
	@Field(() => Int, {nullable: true})
	Str: number;
	@Field(() => Int, {nullable: true})
	Dex: number;
	@Field(() => Int, {nullable: true})
	Con: number;
	@Field(() => Int, {nullable: true})
	Wis: number;
	@Field(() => Int, {nullable: true})
	Int: number;
	@Field(() => Int, {nullable: true})
	Cha: number;
}

@ObjectType()
export class CharacterSaves {
	@Field({nullable: true})
	Str: boolean;
	@Field({nullable: true})
	Dex: boolean;
	@Field({nullable: true})
	Con: boolean;
	@Field({nullable: true})
	Wis: boolean;
	@Field({nullable: true})
	Int: boolean;
	@Field({nullable: true})
	Cha: boolean;
}

@InputType()
export class CharacterSavesInput {
	@Field({nullable: true})
	Str: boolean;
	@Field({nullable: true})
	Dex: boolean;
	@Field({nullable: true})
	Con: boolean;
	@Field({nullable: true})
	Wis: boolean;
	@Field({nullable: true})
	Int: boolean;
	@Field({nullable: true})
	Cha: boolean;
}

@ObjectType()
export class CharacterSkills {
	@Field()
	Acrobatics: boolean;
	@Field()
	AnimalHandling: boolean;
	@Field()
	Arcana: boolean;
	@Field()
	Athletics: boolean;
	@Field()
	Deception: boolean;
	@Field()
	History: boolean;
	@Field()
	Insight: boolean;
	@Field()
	Intimidation: boolean;
	@Field()
	Investigation: boolean;
	@Field()
	Medicine: boolean;
	@Field()
	Nature: boolean;
	@Field()
	Perception: boolean;
	@Field()
	Performance: boolean;
	@Field()
	Persuasion: boolean;
	@Field()
	Religion: boolean;
	@Field()
	SleightOfHand: boolean;
	@Field()
	Stealth: boolean;
	@Field()
	Survival: boolean;
}

@InputType()
export class CharacterSkillsInput {
	@Field({nullable: true})
	Acrobatics: boolean;
	@Field({nullable: true})
	AnimalHandling: boolean;
	@Field({nullable: true})
	Arcana: boolean;
	@Field({nullable: true})
	Athletics: boolean;
	@Field({nullable: true})
	Deception: boolean;
	@Field({nullable: true})
	History: boolean;
	@Field({nullable: true})
	Insight: boolean;
	@Field({nullable: true})
	Intimidation: boolean;
	@Field({nullable: true})
	Investigation: boolean;
	@Field({nullable: true})
	Medicine: boolean;
	@Field({nullable: true})
	Nature: boolean;
	@Field({nullable: true})
	Perception: boolean;
	@Field({nullable: true})
	Performance: boolean;
	@Field({nullable: true})
	Persuasion: boolean;
	@Field({nullable: true})
	Religion: boolean;
	@Field({nullable: true})
	SleightOfHand: boolean;
	@Field({nullable: true})
	Stealth: boolean;
	@Field({nullable: true})
	Survival: boolean;
}

@ObjectType()
export class CharacterSpellSlot {
	@Field(() => Int)
	level: number;

	@Field(() => Int)
	total: number;
}

@InputType()
export class CharacterSpellSlotInput {
	@Field(() => Int)
	level: number;

	@Field(() => Int)
	total: number;
}

@ObjectType()
export class CharacterDeathSaves {
	@Field(() => Int)
	successes: number;

	@Field(() => Int)
	failures: number;
}

@InputType()
export class CharacterDeathSavesInput {
	@Field(() => Int)
	successes: number;

	@Field(() => Int)
	failures: number;
}

@ObjectType()
export class CharacterSpell {
	@Field()
	id: string;

	@Field()
	class: string;
}

@InputType()
export class CharacterSpellInput {
	@Field()
	id: string;

	@Field()
	class: string;
}

@ObjectType()
export class SimpleItem {
	@Field(() => String)
	id: string;

	@Field(() => String)
	title: string;
}

@ObjectType()
export class ItemRequires {
	@Field(() => [ItemTypeDetail], {nullable: true})
	types?: ItemTypeDetail[];

	@Field(() => [SimpleItem], {nullable: true})
	items?: SimpleItem[];

	@Field(() => [WeaponCategory], {nullable: true})
	weaponCategories?: WeaponCategory[];
}

@ObjectType()
export class RaceSize {
	@Field(() => Size)
	category: Size;

	@Field(() => Int)
	tallFrom: number;

	@Field(() => Int)
	tallTo: number;
}

@ObjectType()
export class TraitSpell {
	@Field(() => String)
	id: string;

	@Field(() => String)
	title: string;

	@Field(() => String, {nullable: true})
	originalComment: string;

	@Field(() => String, {nullable: true})
	comment: string;
}

@ObjectType()
export class TraitSpellLine {
	// i - неограничено и цифры
	@Field(() => String)
	slots: string;

	// каждое
	@Field(() => Boolean)
	isEach: boolean;

	@Field(() => [TraitSpell])
	spells: TraitSpell[];
}
