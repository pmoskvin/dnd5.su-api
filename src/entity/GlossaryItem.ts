import {Entity, PrimaryColumn, Column, BaseEntity} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {GlossaryType, Source} from '../enums';

@Entity()
@ObjectType()
export class GlossaryItem extends BaseEntity {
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
