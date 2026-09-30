import {Entity, PrimaryColumn, Column, OneToMany, ManyToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {SubClass} from './class/SubClass';
import {Feature} from './feature/Feature';
import {Spell} from './spell/Spell';
import {JsonScalar} from '../JsonScalar';
import {Ability, GrammaticalCase, Source} from '../enums';
import {Any} from '../Any';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType()
export class Language extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({nullable: true})
	@Field({nullable: true})
	script: string;

	@Column({nullable: true})
	@Field({nullable: true})
	speakers: string;

	@Column({nullable: true})
	@Field({nullable: true})
	parent: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({nullable: true})
	@Field({nullable: true})
	standard: boolean;

	@Column({nullable: true})
	@Field({nullable: true})
	exotic: boolean;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];
}
