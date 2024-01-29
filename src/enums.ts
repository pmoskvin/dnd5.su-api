import {Field, Int, ObjectType, registerEnumType} from 'type-graphql';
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
}
export enum TraitType {
	Feature = 'Feature',
	Action = 'Action',
	Reaction = 'Reaction',
	LegendaryAction = 'LegendaryAction',
}
export enum Size {
	Gargantuan = 'Gargantuan',
	Huge = 'Huge',
	Large = 'Large',
	Medium = 'Medium',
	Small = 'Small',
	Tiny = 'Tiny',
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
	// Колдун
	Invocation = 'Invocation',
	// Воин
	FightingStyle = 'FightingStyle',
	// Воин мастер битвы
	Maneuver = 'Maneuver',
	// Монах
	ElementalDiscipline = 'ElementalDiscipline',
	// Воин мистический лучник
	ArcaneShotOptions = 'ArcaneShotOptions',
}

export enum ItemType {
	RD = 'RD',
	WD = 'WD',
	G = 'G',
	TG = 'TG',
	OTH = 'OTH',
	AIR = 'AIR',
	AT = 'AT',
	FD = 'FD',
	V = 'V',
	SCF = 'SCF',
	S = 'S',
	AR = 'AR',
	HA = 'HA',
	MA = 'MA',
	LA = 'LA',
	BAR = 'BAR',
	SW = 'SW',
	M = 'M',
	MAT = 'MAT',
	INS = 'INS',
	TAH = 'TAH',
	EXP = 'EXP',
	MNT = 'MNT',
	VEH = 'VEH',
	GS = 'GS',
	T = 'T',
	P = 'P',
	SHP = 'SHP',
	R = 'R',
	RG = 'RG',
	SC = 'SC',
	A = 'A',
	AF = 'AF',
	BF = 'BF',
	ST = 'ST',
	PO = 'PO',
}

export enum ItemTier {
	M = 'M',
	m = 'm',
}

export enum ItemRarity {
	U = 'U',
	R = 'R',
	VR = 'VR',
	N = 'N',
	UK = 'UK',
	L = 'L',
	A = 'A',
	C = 'C',
	UKM = 'UKM',
	V = 'V',
}

// TODO
export enum ConditionType {
	Poisoned = 'Poisoned',
}

export enum PoisonType {
	Ingested = 'Ingested',
	Inhaled = 'Inhaled',
	Contact = 'Contact',
	Injury = 'Injury',
}

export enum WeaponCategory {
	Martial = 'Martial',
	Simple = 'Simple',
}

export enum WeaponProperty {
	'A' = 'A',
	'AF' = 'AF',
	'H' = 'H',
	'TH' = 'TH',
	'V' = 'V',
	'F' = 'F',
	'L' = 'L',
	'T' = 'T',
	'LD' = 'LD',
	'R' = 'R',
	'RLD' = 'RLD',
	'S' = 'S',
	'BF' = 'BF',
}

export enum RechargeTime {
	Dawn = 'Dawn',
	Midnight = 'Midnight',
	Special = 'Special',
	Dusk = 'Dusk',
}

export enum AgeType {
	Renaissance = 'Renaissance',
	Modern = 'Modern',
	Futuristic = 'Futuristic',
}

export enum CastingTimeUnit {
	Action = 'action',
	Bonus = 'bonus',
	Hour = 'hour',
	Minute = 'minute',
	Reaction = 'reaction',
}

registerEnumType(FeatureType, {name: 'FeatureType'});
registerEnumType(SpellSchool, {name: 'SpellSchool'});
registerEnumType(DamageType, {name: 'DamageType'});
registerEnumType(RangeType, {name: 'RangeType'});
registerEnumType(ImpactType, {name: 'ImpactType'});
registerEnumType(AttackType, {name: 'AttackType'});
registerEnumType(Size, {name: 'Size'});
registerEnumType(TraitType, {name: 'TraitType'});
registerEnumType(SourceBook, {name: 'SourceBook'});
registerEnumType(Ability, {name: 'Ability'});
registerEnumType(ArticleType, {name: 'ArticleType'});
registerEnumType(ItemType, {name: 'ItemType'});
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

@ObjectType()
export class Source {
	@Field()
	book: string;

	@Field(() => Int)
	page: number;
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
