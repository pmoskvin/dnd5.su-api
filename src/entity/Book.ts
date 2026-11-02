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
	@Field(() => String, {nullable: true})
	group?: string | null;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	level?: string | null;

	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	storyline?: string | null;

	@Column({type: 'date', nullable: true})
	@Field(() => String, {nullable: true})
	publishedAt?: string | null;

	/** Книга переведена и выложена у нас: только такие показываются в разделе «Книги» */
	@Column({type: 'boolean', default: false})
	@Field()
	available: boolean;

	/**
	 * Обложка: путь от корня dnd2-images, как у image.path. К пути дописан `?v=<время загрузки>` —
	 * обложку заменяют поверх старого файла, и без этого браузер и прокси показывали бы прежнюю.
	 */
	@Column({nullable: true})
	@Field({nullable: true})
	cover?: string | null;

	/** Где купить печатную книгу: адрес страницы магазина, показывается кнопкой «Купить» */
	@Column({nullable: true})
	@Field(() => String, {nullable: true})
	buyUrl?: string | null;

	/** Описание книги: markdown, показывается в карточке книги */
	@Column({type: 'longtext', nullable: true})
	@Field({nullable: true})
	description?: string | null;

	@OneToMany(() => BookChapter, (chapter) => chapter.book)
	@Field(() => [BookChapter], {nullable: true})
	chapters?: BookChapter[];
}
