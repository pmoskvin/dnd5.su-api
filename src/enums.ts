import {Field, Int, ObjectType, registerEnumType} from 'type-graphql';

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

export enum School {
	Abjuration = 'Abjuration',
	Conjuration = 'Conjuration',
	Divination = 'Divination',
	Enchantment = 'Enchantment',
	Evocation = 'Evocation',
	Illusion = 'Illusion',
	Necromancy = 'Necromancy',
	Transmutation = 'Transmutation',
}

export enum AttackType {
	Melee = 'Melee',
	Ranged = 'Ranged',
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

export enum Area {
	Cube = 'Cube',
	Line = 'Line',
	Sphere = 'Sphere',
	Cylinder = 'Cylinder',
	Cone = 'Cone',
	square = 'square',
}

export enum DamageType {
	Acid = 'Acid',
	Bludgeoning = 'Bludgeoning',
	Cold = 'Cold',
	Fire = 'Fire',
	Force = 'Force',
	Lightning = 'Lightning',
	Necrotic = 'Necrotic',
	Piercing = 'Piercing',
	Poison = 'Poison',
	Psychic = 'Psychic',
	Radiant = 'Radiant',
	Slashing = 'Slashing',
	Thunder = 'Thunder',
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

registerEnumType(FeatureType, {name: 'FeatureType'});
registerEnumType(School, {name: 'School'});
registerEnumType(DamageType, {name: 'DamageType'});
registerEnumType(Area, {name: 'Area'});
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

@ObjectType()
export class Source {
	@Field()
	book: string;

	@Field(() => Int)
	page: number;
}
