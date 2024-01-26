import {Entity, PrimaryColumn, Column, BaseEntity, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {SubClass} from './SubClass';
import {Feat} from './Feat';
import {Race} from './Race';
import {SubRace} from './SubRace';
import {ClassFeature} from './ClassFeature';
import {Area, AttackType, DamageType, ImpactType, School, Source} from '../enums';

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

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	materialComponent: string;

	@Column({default: false})
	@Field()
	somaticComponent: boolean;

	@Column({default: false})
	@Field()
	verbalComponent: boolean;

	@Column({default: false})
	@Field()
	hasComponentCost: boolean;

	@Column()
	@Field()
	castingTime: string;

	@Column()
	@Field()
	level: number;

	@Column({type: 'enum', enum: School})
	@Field((type) => School)
	school: School;

	@Column({default: false})
	@Field()
	isRitual: boolean;

	@Column({default: false})
	@Field()
	isReaction: boolean;

	@Column({default: false})
	@Field()
	isBonusAction: boolean;

	@Column({default: false})
	@Field()
	needConcentration: boolean;

	@Column()
	@Field()
	duration: string;

	@Column()
	@Field()
	range: string;

	@Column({type: 'enum', enum: DamageType, nullable: true})
	@Field((type) => DamageType, {nullable: true})
	damageType: DamageType;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	effectRange: string;

	@Column({type: 'enum', enum: Area, nullable: true})
	@Field(() => Area, {nullable: true})
	effectArea: Area;

	@Column({type: 'enum', enum: AttackType, nullable: true})
	@Field(() => AttackType, {nullable: true})
	attackType: AttackType;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	savingThrow: string;

	@Column({type: 'enum', enum: ImpactType, nullable: true})
	@Field(() => ImpactType, {nullable: true})
	effectType: ImpactType;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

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
