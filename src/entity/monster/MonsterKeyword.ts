import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class MonsterKeyword extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;
}
