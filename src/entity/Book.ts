import {Entity, PrimaryColumn, Column, OneToMany} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {TimestampedEntity} from './TimestampedEntity';
import {BookChapter} from './BookChapter';

@Entity()
@ObjectType()
export class Book extends TimestampedEntity {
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

	@OneToMany(() => BookChapter, (chapter) => chapter.book)
	@Field(() => [BookChapter], {nullable: true})
	chapters?: BookChapter[];
}
