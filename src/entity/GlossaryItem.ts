import {Entity, PrimaryColumn, Column} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {GlossaryType, Source} from '../enums';
import {TimestampedEntity} from './TimestampedEntity';

@Entity()
@ObjectType()
export class GlossaryItem extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({type: 'text', nullable: true})
	@Field(() => GlossaryType, {nullable: true})
	type: GlossaryType;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field((type) => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	description: string;

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	originalDescription: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source], {nullable: true})
	source: Source[];
}
