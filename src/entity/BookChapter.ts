import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Book} from './Book';
import {TimestampedEntity} from './TimestampedEntity';

@Entity('book_chapter')
@ObjectType()
export class BookChapter extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	bookId: string;

	@ManyToOne(() => Book, (book) => book.chapters, {onDelete: 'CASCADE'})
	@JoinColumn({name: 'bookId'})
	book: Book;

	@Column({type: 'int', default: 0})
	@Field()
	order: number;

	@Column()
	@Field()
	title: string;

	/** Надпись над заголовком в книге: «Глава 1», «Приложение А» */
	@Column({nullable: true})
	@Field({nullable: true})
	label?: string | null;

	@Column({nullable: true})
	@Field({nullable: true})
	originalTitle?: string | null;

	/** Надпись над английским заголовком: «Chapter 1», «Appendix A» */
	@Column({nullable: true})
	@Field({nullable: true})
	originalLabel?: string | null;

	/** Страница книги, с которой начинается глава */
	@Column({type: 'int', nullable: true})
	@Field({nullable: true})
	page?: number | null;

	@Column({type: 'int', nullable: true})
	@Field({nullable: true})
	endPage?: number | null;

	/** Текст главы: дерево блоков в разметке 5e.tools (section/entries/insetReadaloud/image/table/statblock) */
	@Column({type: 'json', nullable: true})
	content?: unknown;

	/** Английский текст главы — сама разметка, что и у content */
	@Column({type: 'json', nullable: true})
	originalContent?: unknown;

	/** Плоский список заголовков главы с номерами страниц: оглавление без загрузки текста */
	@Column({type: 'json', nullable: true})
	headings?: unknown;

	@Column({type: 'json', nullable: true})
	originalHeadings?: unknown;
}
