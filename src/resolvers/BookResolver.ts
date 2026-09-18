import {Arg, Authorized, Field, FieldResolver, Int, Mutation, ObjectType, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Book} from '../entity/Book';
import {BookChapter} from '../entity/BookChapter';
import {Any} from '../Any';
import {chapterHeadings} from '../lib/book-headings';
import {BookNode, blockAddress, blockPath, moveBlock, relocateBlock, removeBlock} from '../lib/book-tree';
import {createBlock, readBlock, setImageSide, writeBlock} from '../lib/book-block';
import {BookInput} from '../inputs/BookInput';

const CHAPTER_LIST_FIELDS = [
	'chapter.id',
	'chapter.bookId',
	'chapter.order',
	'chapter.title',
	'chapter.label',
	'chapter.originalTitle',
	'chapter.originalLabel',
	'chapter.page',
	'chapter.endPage',
	'chapter.headings',
	'chapter.originalHeadings',
	'chapter.updatedAt',
];

@ObjectType()
class BookBlockContent {
	/** вид блока: по нему страница подписывает поля формы */
	@Field()
	kind: string;

	@Field()
	name: string;

	@Field()
	text: string;

	/** путь картинки в dnd2-images */
	@Field()
	href: string;

	/** сторона вытянутой картинки: left, right или пусто */
	@Field()
	side: string;

	/** портретная картинка: только у неё бывает сторона */
	@Field()
	portrait: boolean;
}

@ObjectType()
class BookBlockMove {
	@Field(() => BookChapter)
	chapter: BookChapter;

	/** адрес блока после переноса: по нему страница подсвечивает, куда он уехал */
	@Field()
	block: string;
}

/**
 * Текст главы отдаётся по запрошенному языку, а не обоими сразу: глава весит сотни килобайт,
 * и второй язык на странице всё равно не нужен.
 */
@Resolver(() => BookChapter)
@Service()
export class BookChapterResolver {
	@FieldResolver(() => Any, {nullable: true})
	content(@Root() chapter: BookChapter, @Arg('original', () => Boolean, {nullable: true}) original?: boolean) {
		return original ? chapter.originalContent : chapter.content;
	}

	@FieldResolver(() => Any, {nullable: true})
	headings(@Root() chapter: BookChapter, @Arg('original', () => Boolean, {nullable: true}) original?: boolean) {
		return original ? chapter.originalHeadings : chapter.headings;
	}

	/** есть ли у главы английский текст: по нему страница показывает переключатель языка */
	@FieldResolver(() => Boolean)
	hasOriginal(@Root() chapter: BookChapter) {
		// в списке глав текст не выбирается, поэтому судим и по заголовкам: они там есть
		return Boolean(chapter.originalContent || chapter.originalHeadings);
	}
}

@Resolver(() => Book)
@Service()
export class BookResolver {
	@Query(() => [Book])
	async books(@Arg('available', () => Boolean, {nullable: true}) available?: boolean) {
		const query = Book.createQueryBuilder('book').orderBy('book.order', 'ASC').addOrderBy('book.title', 'ASC');
		if (available !== undefined && available !== null) query.where('book.available = :available', {available});
		return query.getMany();
	}

	@Query(() => Book, {nullable: true})
	async book(@Arg('id') id: string) {
		return Book.findOne({where: {id}});
	}

	@Query(() => [BookChapter])
	async bookChapters(@Arg('bookId') bookId: string) {
		return BookChapter.createQueryBuilder('chapter')
			.select(CHAPTER_LIST_FIELDS)
			.where('chapter.bookId = :bookId', {bookId})
			.orderBy('chapter.order', 'ASC')
			.getMany();
	}

	@Query(() => BookChapter, {nullable: true})
	async bookChapter(@Arg('id') id: string) {
		return BookChapter.findOne({where: {id}});
	}

	@Mutation(() => Book)
	@Authorized('admin')
	async updateBook(@Arg('id') id: string, @Arg('book') input: BookInput) {
		const book = await Book.findOne({where: {id}});
		if (!book) throw new Error(`Книга ${id} не найдена`);
		if (input.description !== undefined) book.description = input.description;
		if (input.cover !== undefined) book.cover = input.cover;
		await book.save();
		return book;
	}

	@Query(() => BookBlockContent)
	@Authorized('admin')
	async bookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		return readBlock(content, blockPath(content, block));
	}

	@Mutation(() => BookChapter)
	@Authorized('admin')
	async updateBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('name') name: string,
		@Arg('text') text: string,
		@Arg('href', () => String, {nullable: true}) href?: string | null,
		@Arg('side', () => String, {nullable: true}) side?: string | null,
		@Arg('kind', () => String, {nullable: true}) kind?: string | null,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		const path = blockPath(content, block);
		return this.save(chapter, writeBlock(content, path, {name, text, href, side}, kind), original);
	}

	@Mutation(() => BookBlockMove)
	@Authorized('admin')
	async addBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('kind') kind: string,
		@Arg('name') name: string,
		@Arg('text') text: string,
		@Arg('href', () => String, {nullable: true}) href?: string | null,
		@Arg('inside', () => Boolean, {nullable: true}) inside?: boolean | null,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		const created = createBlock(content, blockPath(content, block), kind, {name, text, href}, inside);
		return {
			chapter: await this.save(chapter, created.content, original),
			block: blockAddress(created.content, created.path),
		};
	}

	@Mutation(() => BookChapter)
	@Authorized('admin')
	async deleteBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		return this.save(chapter, removeBlock(content, blockPath(content, block)), original);
	}

	@Mutation(() => BookChapter)
	@Authorized('admin')
	async setBookImageSide(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('side', () => String, {nullable: true}) side?: string | null,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		return this.save(chapter, setImageSide(content, blockPath(content, block), side), original);
	}

	@Mutation(() => BookBlockMove)
	@Authorized('admin')
	async moveBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('direction', () => Int) direction: number,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		const moved = moveBlock(content, blockPath(content, block), direction < 0 ? -1 : 1);
		return {chapter: await this.save(chapter, moved.content, original), block: blockAddress(moved.content, moved.path)};
	}

	@Mutation(() => BookBlockMove)
	@Authorized('admin')
	async placeBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('target') target: string,
		@Arg('after', () => Boolean, {nullable: true}) after?: boolean,
		@Arg('original', () => Boolean, {nullable: true}) original?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter, original);
		const place = blockPath(content, target);
		// «после соседа» — это его место плюс один: сам сосед при этом остаётся на месте
		const to = after ? [...place.slice(0, -1), place[place.length - 1] + 1] : place;
		const moved = relocateBlock(content, blockPath(content, block), to);
		return {chapter: await this.save(chapter, moved.content, original), block: blockAddress(moved.content, moved.path)};
	}

	@FieldResolver(() => [BookChapter], {nullable: true})
	async chapters(@Root() book: Book) {
		return this.bookChapters(book.id);
	}

	private async chapter(id: string) {
		const chapter = await BookChapter.findOne({where: {id}});
		if (!chapter) throw new Error(`Глава ${id} не найдена`);
		return chapter;
	}

	private contentOf(chapter: BookChapter, original?: boolean) {
		const content = (original ? chapter.originalContent : chapter.content) as BookNode | null;
		if (!content) throw new Error(`У главы ${chapter.id} нет текста`);
		return content;
	}

	private async save(chapter: BookChapter, content: BookNode, original?: boolean) {
		if (original) {
			chapter.originalContent = content;
			chapter.originalHeadings = chapterHeadings(content);
		} else {
			chapter.content = content;
			chapter.headings = chapterHeadings(content);
		}
		await chapter.save();
		return chapter;
	}
}
