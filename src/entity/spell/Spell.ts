import {Entity, PrimaryColumn, Column, ManyToMany, JoinTable, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from '../class/Class';
import {SubClass} from '../class/SubClass';
import {Feat} from '../feat/Feat';
import {Specie} from '../specie/Specie';
import {Feature} from '../feature/Feature';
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
} from '../../enums';
import {Any} from '../../Any';
import {Image} from '../image/Image';
import {SpellImage} from './SpellImage';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Spell extends TimestampedEntity {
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

	@OneToMany(() => SpellImage, (l) => l.spell)
	imageLinks: SpellImage[];

	// Картинки галереи в порядке sortOrder
	@Field(() => [Image], {nullable: true})
	get images(): Image[] | null {
		if (!this.imageLinks) return null;
		return [...this.imageLinks].sort((a, b) => a.sortOrder - b.sortOrder).map((l) => l.image);
	}
}
