import {Entity, PrimaryColumn, Column, BaseEntity} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

@Entity()
@ObjectType()
export class Book extends BaseEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	title: string;

	@Column({nullable: true, default: 0})
	@Field({nullable: true})
	order: number;

	@Column()
	@Field()
	originalTitle: string;

	@Column({type: 'simple-array', nullable: true})
	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Column({nullable: true})
	@Field()
	group: string;

	@Column({nullable: true})
	@Field()
	level: string;

	@Column({nullable: true})
	@Field()
	storyline: string;

	@Column({type: 'date', nullable: true})
	@Field()
	publishedAt: string;
}
