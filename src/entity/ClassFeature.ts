import {Entity, PrimaryColumn, Column, ManyToOne, BaseEntity, OneToOne, JoinColumn, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Class} from './Class';
import {SubClass} from './SubClass';
import {Spell} from './Spell';
import {Race} from './Race';
import {SubRace} from './SubRace';
import {Background} from './Background';
import {FeatureType, Source} from '../enums';

@Entity()
@ObjectType()
export class ClassFeature extends BaseEntity {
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
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text'})
	@Field()
	description: string;

	// Список уровней, на которых эта фича что-то делает
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	levels: string[];

	// Индексы соотвествуют индексам в levels. Тут названия для таблицы
	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	levelTitles: string[];

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@Column({nullable: true})
	@Field({nullable: true})
	classId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	subClassId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	raceId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	subRaceId: string;

	@Column({nullable: true})
	@Field({nullable: true})
	backgroundId: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({nullable: true})
	@Field({nullable: true})
	parentId?: string;

	@Column({nullable: true})
	@Field({nullable: true})
	headingLevel?: string;

	@Column({type: 'enum', enum: FeatureType, nullable: true})
	@Field(() => FeatureType, {nullable: true})
	type?: FeatureType;

	@Column({nullable: true})
	@Field({nullable: true})
	prerequisite?: string;

	@ManyToOne(() => Class, (c) => c.features)
	@Field(() => Class, {nullable: true})
	class: Class;

	@ManyToOne(() => SubClass, (subClass) => subClass.features)
	@Field(() => SubClass, {nullable: true})
	subClass: SubClass;

	@ManyToOne(() => Race, (race) => race.features)
	@Field(() => Race, {nullable: true})
	race: Race;

	@ManyToOne(() => SubRace, (subRace) => subRace.features)
	@Field(() => SubRace, {nullable: true})
	subRace: SubRace;

	@OneToOne(() => Background, (b) => b.feature)
	@Field(() => Background, {nullable: true})
	@JoinColumn({name: 'backgroundId'})
	background: Background;

	@ManyToMany(() => Spell, (spell) => spell.features, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
