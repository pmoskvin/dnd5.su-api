import {Entity, PrimaryColumn, Column, BaseEntity, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Spell} from './Spell';
import {Source} from '../enums';

@Entity()
@ObjectType()
export class Feat extends BaseEntity {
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

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	prerequisite: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column()
	@Field()
	order: number;

	@ManyToMany(() => Spell, (spell) => spell.feats, {nullable: true})
	@Field((type) => [Spell], {nullable: true})
	spells: Spell[];
}
