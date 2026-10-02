import {Entity, PrimaryColumn, Column, ManyToOne, JoinColumn, Index} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';
import {Book} from './Book';
import {TimestampedEntity} from './TimestampedEntity';

@Entity('book_chapter')
@Index(['bookId', 'order'])
@ObjectType()
export class BookChapter extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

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

	/** Часть книги: у альманаха из двух приключений главы сгруппированы по ним */
	@Column({nullable: true})
	@Field({nullable: true})
	part?: string | null;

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

	/** Плоский список заголовков главы с номерами страниц: оглавление без загрузки текста */
	@Column({type: 'json', nullable: true})
	headings?: unknown;

	/** Заголовки главы в оглавлении на странице книги: id из headings. Пусто — разделы верхнего уровня */
	@Column({type: 'json', nullable: true})
	toc?: string[] | null;
}
