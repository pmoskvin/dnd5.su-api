import {Entity, PrimaryColumn, Column, BaseEntity, ManyToMany, JoinTable} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {SubClass} from './SubClass';
import {Feat} from './Feat';
import {Specie} from './Specie';
import {Feature} from './Feature';
import {
	AttackType,
	SpellComponent,
	DamageType,
	Source,
	SpellTime,
	SpellRange,
	SpellSchool,
	SpellDuration,
	ConditionType,
	Ability,
} from '../enums';
import {Any} from '../Any';
import {Image} from './Image';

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

	@Column({type: 'json', nullable: true})
	@Field((type) => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	cardDescription: string;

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
	@Field(() => [Ability], {nullable: true})
	savingThrow: Ability[];

	@Column({type: 'json', nullable: true})
	@Field(() => [ConditionType], {nullable: true})
	condition: ConditionType[];

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];

	// Есть ли в базовых правиолах
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	basicRules: boolean;

	// На высоких уровнях
	@Column({type: 'json', nullable: true})
	@Field(() => [Any!], {nullable: true})
	scalingLevelDice: any[];

	// Заклинание кольца
	@Column({default: false, nullable: true})
	@Field({nullable: true})
	circleSpell: boolean;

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

	@ManyToMany(() => Specie, (specie) => specie.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Specie], {nullable: true})
	species: Specie[];

	@ManyToMany(() => Feature, (feature) => feature.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Feature], {nullable: true})
	features: Feature[];

	@ManyToMany(() => Image, (image) => image.spells, {nullable: true})
	@JoinTable()
	@Field((type) => [Image], {nullable: true})
	images: Image[];
}
