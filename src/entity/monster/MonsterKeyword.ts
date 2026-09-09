import {Entity, PrimaryColumn, Column, BaseEntity, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';

@Entity()
@ObjectType()
export class MonsterKeyword extends BaseEntity {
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
