import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {MonsterTrait} from './MonsterTrait';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class MonsterGroup extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({nullable: true})
	@Field({nullable: true})
	about: string;

	@Column({nullable: true})
	@Field({nullable: true})
	originalAbout: string;

	@Column({nullable: true})
	@Field({nullable: true})
	parentId?: string | null;

	/** Народ, к которому относится группа: по нему чудовище ссылается на играбельный вид */
	@Column({type: 'varchar', nullable: true})
	@Field(() => String, {nullable: true})
	peopleId?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originalDescription: string;

	@Column('json', {nullable: true})
	@Field(() => [String], {nullable: true})
	environment?: string[] | null;

	@Column('json', {nullable: true})
	@Field(() => [String], {nullable: true})
	treasure?: string[] | null;
}
