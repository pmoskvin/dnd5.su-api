import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType()
export class GlobalDescription extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'text'})
	@Field()
	type: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	headingLevel: string;
}
