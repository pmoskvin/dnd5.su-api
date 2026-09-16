import {Column, Entity, PrimaryColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class LegacyMonsterDescription extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'longtext', nullable: true})
	@Field(() => String, {nullable: true})
	description?: string | null;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	parentId?: string | null;
}
