import {Entity, PrimaryColumn, Column, BaseEntity} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {ArticleType, Source} from '../enums';

@Entity()
@ObjectType()
export class Article extends BaseEntity {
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

	@Column({type: 'text'})
	@Field()
	description: string;

	@Column({type: 'json', nullable: true})
	@Field(() => [Source!], {nullable: true})
	source: Source[];

	@Column({type: 'enum', enum: ArticleType, nullable: true})
	@Field((type) => ArticleType, {nullable: true})
	type: ArticleType;
}
