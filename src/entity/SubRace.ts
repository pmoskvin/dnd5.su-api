import {Entity, PrimaryColumn, Column, OneToMany, BaseEntity, ManyToOne, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ClassFeature} from './ClassFeature';
import {Spell} from './Spell';
import {Race} from './Race';
import {Source} from '../enums';

@Entity()
@ObjectType()
export class SubRace extends BaseEntity {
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

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@Column()
	@Field()
	raceId: string;

	@Field()
	raceTitle: string;

	@ManyToOne(() => Race, (race) => race.subRaces)
	@Field(() => Race, {nullable: true})
	race: Race;

	@OneToMany(() => ClassFeature, (cf) => cf.subRace, {
		eager: true,
		cascade: true,
	})
	@Field(() => [ClassFeature], {nullable: true})
	features: ClassFeature[];

	@ManyToMany(() => Spell, (spell) => spell.subRaces, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
