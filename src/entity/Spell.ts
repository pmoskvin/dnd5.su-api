import {Entity, PrimaryColumn, Column, BaseEntity, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {SubClass} from './SubClass';
import {Feat} from './Feat';
import {Race} from './Race';
import {SubRace} from './SubRace';
import {ClassFeature} from './ClassFeature';
import {
	AttackType,
	SpellComponent,
	DamageType,
	ImpactType,
	Source,
	SpellTime,
	SpellRange,
	SpellSchool,
	SpellDuration,
} from '../enums';

@Entity()
@ObjectType()
export class Spell extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field((type) => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'json'})
	@Field(() => SpellComponent)
	components: SpellComponent;

	@Column({type: 'json'})
	@Field(() => [SpellTime])
	time: SpellTime[];

	@Column({type: 'json'})
	@Field(() => SpellRange)
	range: SpellRange;

	@Column()
	@Field()
	level: number;

	@Column({type: 'enum', enum: SpellSchool})
	@Field((type) => SpellSchool)
	school: SpellSchool;

	@Column({type: 'json'})
	@Field(() => [SpellDuration])
	duration: SpellDuration[];

	@Column({type: 'json', nullable: true})
	@Field((type) => [DamageType], {nullable: true})
	damage: DamageType[];

	@Column({default: false, nullable: true})
	@Field({nullable: true})
	ritual: boolean;

	@Column({type: 'enum', enum: AttackType, nullable: true})
	@Field(() => AttackType, {nullable: true})
	attackType: AttackType;

	@Column({type: 'json', nullable: true})
	@Field(() => [String], {nullable: true})
	savingThrow: string[];

	@Column({type: 'json', nullable: true})
	@Field(() => [String], {nullable: true})
	condition: string[];

	@Column({type: 'enum', enum: ImpactType, nullable: true})
	@Field(() => ImpactType, {nullable: true})
	effectType: ImpactType;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	// Есть ли в общих правилах
	@Column({default: false})
	@Field()
	srd: boolean;

	// Название в общих правилах
	@Column({nullable: true})
	@Field({nullable: true})
	srdTitle: string;

	// Есть ли в базовых правиолах
	@Column({default: false})
	@Field()
	basicRules: boolean;

	@ManyToMany(() => Class, (heroClass) => heroClass.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Class], {nullable: true})
	classes: Class[];

	@ManyToMany(() => SubClass, (subClass) => subClass.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [SubClass], {nullable: true})
	subClasses: SubClass[];

	@ManyToMany(() => Feat, (feat) => feat.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Feat], {nullable: true})
	feats: Feat[];

	@ManyToMany(() => Race, (race) => race.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Race], {nullable: true})
	races: Race[];

	@ManyToMany(() => SubRace, (race) => race.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [SubRace], {nullable: true})
	subRaces: SubRace[];

	@ManyToMany(() => ClassFeature, (feature) => feature.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [ClassFeature], {nullable: true})
	features: ClassFeature[];
}
