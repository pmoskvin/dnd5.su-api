import {Entity, PrimaryColumn, Column, OneToMany, BaseEntity, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ClassFeature} from './ClassFeature';
import {Spell} from './Spell';
import {SubRace} from './SubRace';
import {JsonScalar} from '../JsonScalar';
import {Size, Source} from '../enums';

@Entity()
@ObjectType()
export class Race extends BaseEntity {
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

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({type: 'text'})
	@Field()
	featuresDescription: string;

	@Column('simple-json')
	@Field(() => JsonScalar)
	abilities: string;

	@Column()
	@Field()
	speed: number;

	@Column({type: 'enum', enum: Size})
	@Field((type) => Size)
	size: Size;

	@Column()
	@Field()
	darkvision: number;

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@Column({default: false})
	@Field()
	hasSubRaces: boolean;

	@OneToMany(() => ClassFeature, (cf) => cf.race, {
		eager: true,
		cascade: true,
	})
	@Field(() => [ClassFeature], {nullable: true})
	features: ClassFeature[];

	@OneToMany(() => SubRace, (cf) => cf.race, {
		eager: true,
		cascade: true,
	})
	@Field(() => [SubRace], {nullable: true})
	subRaces: SubRace[];

	@ManyToMany(() => Spell, (spell) => spell.races, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
