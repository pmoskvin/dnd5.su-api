import {Arg, Authorized, Field, FieldResolver, Int, Mutation, ObjectType, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Book} from '../entity/Book';
import {BookChapter} from '../entity/BookChapter';
import {Any} from '../Any';
import {bookToc, chapterHeadings} from '../lib/book-headings';
import {BookNode, blockAddress, blockIds, blockPath, moveBlock, relocateBlock, removeBlock} from '../lib/book-tree';
import {createBlock, readBlock, setImageSide, writeBlock} from '../lib/book-block';
import {
	BookParagraph,
	ParagraphContent,
	isParagraphs,
	moveImage,
	paragraphIds,
	splitParagraph,
	updateImage,
} from '../lib/book-paragraphs';
import {uniqueSlug} from '../lib/book-slug';
import {BookInput} from '../inputs/BookInput';

const CHAPTER_LIST_FIELDS = [
	'chapter.id',
	'chapter.bookId',
	'chapter.order',
	'chapter.title',
	'chapter.label',
	'chapter.part',
	'chapter.page',
	'chapter.endPage',
	'chapter.headings',
	'chapter.toc',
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
class BookParagraphForm {
	@Field()
	id: string;

	/** пустой — параграф без заголовка */
	@Field()
	title: string;

	@Field(() => Int, {nullable: true})
	level?: number | null;

	/** текст с тегами: [ih], [inset], [read], [img /], [table] */
	@Field()
	text: string;
}

@ObjectType()
class BookParagraphMove {
	@Field(() => BookChapter)
	chapter: BookChapter;

	/** id нового параграфа: страница прокручивает к нему */
	@Field()
	paragraph: string;
}

@ObjectType()
class BookBlockMove {
	@Field(() => BookChapter)
	chapter: BookChapter;

	/** адрес блока после переноса: по нему страница подсвечивает, куда он уехал */
	@Field()
	block: string;
}

@Resolver(() => BookChapter)
@Service()
export class BookChapterResolver {
	@FieldResolver(() => Any, {nullable: true})
	content(@Root() chapter: BookChapter) {
		return chapter.content;
	}

	@FieldResolver(() => Any, {nullable: true})
	headings(@Root() chapter: BookChapter) {
		return chapter.headings;
	}

	/** оглавление главы на странице книги: выбранные заголовки или, пока не выбраны, разделы верхнего уровня */
	@FieldResolver(() => Any, {nullable: true})
	toc(@Root() chapter: BookChapter) {
		return bookToc(chapter.headings, chapter.toc);
	}

	/** выбраны ли заголовки вручную: иначе оглавление собирается само */
	@FieldResolver(() => Boolean)
	customToc(@Root() chapter: BookChapter) {
		return Array.isArray(chapter.toc);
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
		if (input.buyUrl !== undefined) book.buyUrl = input.buyUrl.trim() || null;
		await book.save();
		return book;
	}

	@Query(() => BookBlockContent)
	@Authorized('admin')
	async bookBlock(@Arg('chapterId') chapterId: string, @Arg('block') block: string) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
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
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		const path = blockPath(content, block);
		const next = writeBlock(content, path, {name, text, href, side}, kind);
		await this.checkSectionLinks(chapter, content, next);
		return this.save(chapter, next);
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
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		const created = createBlock(content, blockPath(content, block), kind, {name, text, href}, inside);
		return {
			chapter: await this.save(chapter, created.content),
			block: blockAddress(created.content, created.path),
		};
	}

	@Mutation(() => BookChapter)
	@Authorized('admin')
	async deleteBookBlock(@Arg('chapterId') chapterId: string, @Arg('block') block: string) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		return this.save(chapter, removeBlock(content, blockPath(content, block)));
	}

	@Mutation(() => BookChapter)
	@Authorized('admin')
	async setBookImageSide(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('side', () => String, {nullable: true}) side?: string | null,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		return this.save(chapter, setImageSide(content, blockPath(content, block), side));
	}

	@Mutation(() => BookBlockMove)
	@Authorized('admin')
	async moveBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('direction', () => Int) direction: number,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		const moved = moveBlock(content, blockPath(content, block), direction < 0 ? -1 : 1);
		return {chapter: await this.save(chapter, moved.content), block: blockAddress(moved.content, moved.path)};
	}

	@Mutation(() => BookBlockMove)
	@Authorized('admin')
	async placeBookBlock(
		@Arg('chapterId') chapterId: string,
		@Arg('block') block: string,
		@Arg('target') target: string,
		@Arg('after', () => Boolean, {nullable: true}) after?: boolean,
	) {
		const chapter = await this.chapter(chapterId);
		const content = this.contentOf(chapter);
		const place = blockPath(content, target);
		// «после соседа» — это его место плюс один: сам сосед при этом остаётся на месте
		const to = after ? [...place.slice(0, -1), place[place.length - 1] + 1] : place;
		const moved = relocateBlock(content, blockPath(content, block), to);
		return {chapter: await this.save(chapter, moved.content), block: blockAddress(moved.content, moved.path)};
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

	private contentOf(chapter: BookChapter) {
		const content = chapter.content as BookNode | null;
		if (!content) throw new Error(`У главы ${chapter.id} нет текста`);
		return content;
	}

	/**
	 * На раздел ссылаются из текста книги — `{@bookSection <книга>, <глава>, <раздел>, подпись}`.
	 * Если правка убирает раздел вместе с его якорем, ссылки на него сломались бы молча,
	 * поэтому такая правка не сохраняется, пока ссылки не поправят.
	 */
	private async checkSectionLinks(chapter: BookChapter, before: BookNode, after: BookNode) {
		const kept = blockIds(after);
		const lost = [...blockIds(before)].filter((id) => !kept.has(id));
		if (lost.length) await this.checkLinks(chapter, lost, after);
	}

	private async save(chapter: BookChapter, content: BookNode | ParagraphContent) {
		chapter.content = content;
		chapter.headings = chapterHeadings(content);
		await chapter.save();
		// updatedAt ставит сама база: читаем главу заново, иначе следующая правка упрётся в старую отметку
		return this.chapter(chapter.id);
	}

	/** глава в новом формате: правки параграфами возможны только в нём */
	private paragraphsOf(chapter: BookChapter): ParagraphContent {
		const content = chapter.content;
		if (!isParagraphs(content)) throw new Error(`Глава ${chapter.id} ещё в старом формате: её нужно сконвертировать`);
		return content;
	}

	/**
	 * Замок главы: правка сохраняется, только если с тех пор, как её открыли, глава не менялась.
	 * Иначе можно затереть чужую правку — или попасть не в тот абзац.
	 */
	private checkVersion(chapter: BookChapter, updatedAt: Date) {
		if (chapter.updatedAt.getTime() !== new Date(updatedAt).getTime()) {
			throw new Error('Главу уже кто-то поправил: перечитайте страницу и повторите правку');
		}
	}

	/** параграф, картинка или якорь, на которые ссылаются из текста книги, пропасть не должны */
	private async checkParagraphLinks(chapter: BookChapter, before: ParagraphContent, after: ParagraphContent) {
		const kept = paragraphIds(after);
		const lost = [...paragraphIds(before)].filter((id) => !kept.has(id));
		if (lost.length) await this.checkLinks(chapter, lost, after);
	}

	private async checkLinks(chapter: BookChapter, lost: string[], after: unknown) {
		const chapters = await BookChapter.createQueryBuilder('chapter')
			.select(['chapter.id', 'chapter.title', 'chapter.content'])
			.where('chapter.bookId = :bookId', {bookId: chapter.bookId})
			.getMany();

		for (const id of lost) {
			const link = new RegExp(`@bookSection[^}]*,\\s*${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[,}]`);
			const found = chapters.filter((item) => link.test(JSON.stringify(item.id === chapter.id ? after : item.content)));
			if (!found.length) continue;
			const where = found.map((item) => item.title).join(', ');
			throw new Error(`На «${id}» ссылается текст глав: ${where}. Сначала поправьте ссылки`);
		}
	}

	@Query(() => BookParagraphForm)
	@Authorized('admin')
	async bookParagraph(@Arg('chapterId') chapterId: string, @Arg('id') id: string) {
		const content = this.paragraphsOf(await this.chapter(chapterId));
		const paragraph = content.paragraphs.find((item) => item.id === id);
		if (!paragraph) throw new Error(`Параграфа «${id}» в главе нет: похоже, его успели удалить`);
		return {id: paragraph.id, title: paragraph.title || '', level: paragraph.level || null, text: paragraph.text};
	}

	/**
	 * Правка параграфа. Пустой заголовок — параграф без заголовка; строка `# …` в тексте
	 * начинает новый параграф, число решёток — его уровень.
	 */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async updateBookParagraph(
		@Arg('chapterId') chapterId: string,
		@Arg('id') id: string,
		@Arg('title') title: string,
		@Arg('level', () => Int, {nullable: true}) level: number | null,
		@Arg('text') text: string,
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		const index = content.paragraphs.findIndex((item) => item.id === id);
		if (index < 0) throw new Error(`Параграфа «${id}» в главе нет: похоже, его успели удалить`);

		const current = content.paragraphs[index];
		const edited: BookParagraph = {id, text: text.trim()};
		if (title.trim()) {
			edited.title = title.trim();
			edited.level = level || current.level || 1;
			if (current.page) edited.page = current.page;
		}
		const taken = paragraphIds(content);
		const parts = splitParagraph(edited, taken);
		const paragraphs = [...content.paragraphs];
		paragraphs.splice(index, 1, ...parts);
		const next = {...content, paragraphs};
		await this.checkParagraphLinks(chapter, content, next);
		return this.save(chapter, next);
	}

	/** новый параграф сразу за указанным, а без него — в начале главы */
	@Mutation(() => BookParagraphMove)
	@Authorized('admin')
	async addBookParagraph(
		@Arg('chapterId') chapterId: string,
		@Arg('after', () => String, {nullable: true}) after: string | null,
		@Arg('title') title: string,
		@Arg('level', () => Int, {nullable: true}) level: number | null,
		@Arg('text') text: string,
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		const taken = paragraphIds(content);
		const id = uniqueSlug(title || 'paragraf', taken, 'paragraf');
		taken.add(id);
		const created: BookParagraph = {id, text: text.trim()};
		if (title.trim()) {
			created.title = title.trim();
			created.level = level || 1;
		}
		const parts = splitParagraph(created, taken);
		const at = after ? content.paragraphs.findIndex((item) => item.id === after) + 1 : 0;
		if (after && at === 0) throw new Error(`Параграфа «${after}» в главе нет`);
		const paragraphs = [...content.paragraphs];
		paragraphs.splice(at, 0, ...parts);
		return {chapter: await this.save(chapter, {...content, paragraphs}), paragraph: parts[0].id};
	}

	/** заголовки главы в оглавлении на странице книги; null возвращает оглавление по умолчанию */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async updateBookChapterToc(
		@Arg('chapterId') chapterId: string,
		@Arg('ids', () => [String], {nullable: true}) ids: string[] | null,
	) {
		const chapter = await this.chapter(chapterId);
		const known = new Set(((chapter.headings as {id: string}[] | null) || []).map((heading) => heading.id));
		const unknown = (ids || []).filter((id) => !known.has(id));
		if (unknown.length) throw new Error(`В главе нет заголовков: ${unknown.join(', ')}`);
		chapter.toc = ids ?? null;
		await chapter.save();
		return this.chapter(chapter.id);
	}

	/** удаление одного или нескольких параграфов — галочками на странице главы */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async deleteBookParagraphs(
		@Arg('chapterId') chapterId: string,
		@Arg('ids', () => [String]) ids: string[],
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		const removing = new Set(ids);
		const next = {...content, paragraphs: content.paragraphs.filter((item) => !removing.has(item.id))};
		await this.checkParagraphLinks(chapter, content, next);
		return this.save(chapter, next);
	}

	/**
	 * Перенос параграфов: выбранные галочками встают подряд перед или после параграфа-цели,
	 * в том порядке, в каком стояли в главе.
	 */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async moveBookParagraphs(
		@Arg('chapterId') chapterId: string,
		@Arg('ids', () => [String]) ids: string[],
		@Arg('target') target: string,
		@Arg('after', () => Boolean) after: boolean,
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		const moving = new Set(ids);
		if (moving.has(target)) throw new Error('Параграф нельзя перенести сам на себя');
		const moved = content.paragraphs.filter((item) => moving.has(item.id));
		const rest = content.paragraphs.filter((item) => !moving.has(item.id));
		const index = rest.findIndex((item) => item.id === target);
		if (index < 0) throw new Error(`Параграфа «${target}» в главе нет`);
		rest.splice(after ? index + 1 : index, 0, ...moved);
		return this.save(chapter, {...content, paragraphs: rest});
	}

	/** подпись, автор, файл и сторона обтекания картинки */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async updateBookImage(
		@Arg('chapterId') chapterId: string,
		@Arg('id') id: string,
		@Arg('caption', () => String, {nullable: true}) caption: string | null,
		@Arg('author', () => String, {nullable: true}) author: string | null,
		@Arg('src', () => String, {nullable: true}) src: string | null,
		@Arg('side', () => String, {nullable: true}) side: string | null,
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		return this.save(chapter, updateImage(content, id, {caption, author, src, side}));
	}

	/** перенос картинки мышью: в параграф `target`, перед строкой `line` */
	@Mutation(() => BookChapter)
	@Authorized('admin')
	async moveBookImage(
		@Arg('chapterId') chapterId: string,
		@Arg('id') id: string,
		@Arg('target') target: string,
		@Arg('line', () => Int) line: number,
		@Arg('updatedAt', () => Date) updatedAt: Date,
	) {
		const chapter = await this.chapter(chapterId);
		this.checkVersion(chapter, updatedAt);
		const content = this.paragraphsOf(chapter);
		return this.save(chapter, moveImage(content, id, target, line));
	}
}
