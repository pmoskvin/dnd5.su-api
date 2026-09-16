import {PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';

@ObjectType()
export abstract class MonsterLairBase extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	originalTitle?: string | null;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	originalDescription: string;
}
