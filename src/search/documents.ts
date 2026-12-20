import {AppDataSource} from '../data-source';
import {FeatCategory, FeatureType} from '../enums';
import {stripMarkup} from './strip-markup';
import {SearchEntity, SearchSection} from './search-types';
import {pageDocuments} from './pages-catalog';

/** Запись индекса: одна сущность сайта со всем текстом, по которому её можно найти */
export type SearchDoc = {
	/** уникален во всём индексе: у разных таблиц id могут совпадать */
	key: string;
	section: SearchSection;
	entity: SearchEntity;
	id: string;
	title: string;
	originalTitle: string;
	/** альтернативные названия через перевод строки */
	alternativeTitles: string;
	/** короткий текст рядом с названием: краткое описание класса, группа чудовища */
	extra: string;
	description: string;
	/** особенности, действия и логово чудовища — много текста, поэтому отдельное поле с малым весом */
	traits: string;
	subtitle: string | null;
	href?: string;
	classId: string | null;
	subClassId: string | null;
	specieId: string | null;
	featureType: FeatureType | null;
	bookId: string | null;
	chapterId: string | null;
};

type Row = Record<string, any>;

const select = (sql: string): Promise<Row[]> => AppDataSource.query(sql);

/** alternativeTitles хранится то JSON-массивом (spell, monster), то строкой через запятую (simple-array) */
function titles(value: unknown): string[] {
	if (!value) return [];
	if (Array.isArray(value)) return value.filter(Boolean).map(String);
	const text = String(value).trim();
	if (text.startsWith('[')) {
		try {
			return titles(JSON.parse(text));
		} catch {
			// не JSON — разбираем как simple-array
		}
	}
	return text
		.split(',')
		.map((title) => title.trim())
		.filter(Boolean);
}

/** levels — simple-array уровней, бывает пустой строкой */
function firstLevel(levels: unknown): number | null {
	const level = String(levels ?? '')
		.split(',')
		.map((value) => parseInt(value, 10))
		.find((value) => !Number.isNaN(value));
	return level ?? null;
}

const withLevel = (text: string, levels: unknown) => {
	const level = firstLevel(levels);
	return level ? `${text}, ${level}-й уровень` : text;
};

type TypeSection = {classId: string; title: string};

/**
 * Особенности вроде манёвров и метамагии не привязаны к классу — они показываются в разделе класса
 * (class.sections). Это запасной вариант, если в разделах тип не найден.
 */
const FEATURE_TYPE_SECTIONS: Record<FeatureType, TypeSection> = {
	[FeatureType.Invocation]: {classId: 'warlock', title: 'Инвокации'},
	[FeatureType.Maneuver]: {classId: 'fighter', title: 'Манёвры'},
	[FeatureType.Metamagic]: {classId: 'sorcerer', title: 'Метамагия'},
	[FeatureType.WildMagic]: {classId: 'sorcerer', title: 'Дикая магия'},
	[FeatureType.ArcaneShot]: {classId: 'fighter', title: 'Мистические выстрелы'},
};

const FEAT_CATEGORY_NAMES: Record<string, string> = {
	[FeatCategory.Origin]: 'Черта происхождения',
	[FeatCategory.General]: 'Универсальная черта',
	[FeatCategory.FightingStyle]: 'Черта боевого стиля',
	[FeatCategory.EpicBones]: 'Эпический дар',
	[FeatCategory.PlanarPact]: 'Планарный договор',
};

const CR_FRACTIONS: Record<string, string> = {'1/8': '⅛', '1/4': '¼', '1/2': '½'};

/** названия типов статей вики — те же, что в справочнике типов на фронте (pages/lore/infobox/wiki-types.ts) */
const WIKI_TYPE_TITLES: Record<string, string> = {
	god: 'Бог',
	pantheon: 'Пантеон',
	world: 'Мир',
	plane: 'План бытия',
	continent: 'Континент',
	region: 'Регион',
	realm: 'Государство',
	island: 'Остров',
	city: 'Город',
	fortress: 'Крепость',
	district: 'Район',
	street: 'Улица',
	building: 'Здание',
	place: 'Место',
	forest: 'Лес',
	hills: 'Холмы',
	mountains: 'Горы',
	swamp: 'Болото',
	water: 'Водоём',
	organization: 'Организация',
	race: 'Раса',
	person: 'Персонаж',
	era: 'Эпоха',
	event: 'Событие',
};

function doc(fields: Partial<SearchDoc> & Pick<SearchDoc, 'section' | 'entity' | 'id' | 'title'>): SearchDoc {
	return {
		// у разделов книг id повторяются от главы к главе, поэтому в ключ входит и глава
		key: [fields.entity, fields.chapterId, fields.id].filter(Boolean).join(':'),
		originalTitle: '',
		alternativeTitles: '',
		extra: '',
		description: '',
		traits: '',
		subtitle: null,
		classId: null,
		subClassId: null,
		specieId: null,
		featureType: null,
		bookId: null,
		chapterId: null,
		...fields,
	};
}

/** Общие поля сущности с названиями и описанием */
const base = (row: Row) => ({
	id: String(row.id),
	title: String(row.title ?? ''),
	originalTitle: String(row.originalTitle ?? ''),
	alternativeTitles: titles(row.alternativeTitles).join('\n'),
	description: stripMarkup(row.description),
});

type BookNode = {type?: string; name?: string; id?: string; entries?: Array<string | BookNode>; [key: string]: unknown};

/** весь текст главы одной строкой: по нему глава находится целиком */
function sectionText(node: BookNode | null | undefined): string {
	if (!node) return String();
	const parts: string[] = [];
	const walk = (entries: Array<string | BookNode>) => {
		for (const entry of entries) {
			if (typeof entry === 'string') {
				parts.push(stripMarkup(entry));
				continue;
			}
			if (!entry) continue;
			if (entry.name) parts.push(String(entry.name));
			if (Array.isArray(entry.entries)) walk(entry.entries);
		}
	};
	walk(node.entries || []);
	return parts.join(' ');
}

/** разделы главы со своими заголовками: по ним поиск ведёт сразу к нужному месту книги */
function bookSections(node: BookNode | null | undefined) {
	const sections: Array<{id: string; name: string; text: string}> = [];
	const walk = (entries: Array<string | BookNode>) => {
		for (const entry of entries) {
			if (!entry || typeof entry === 'string') continue;
			if (entry.id && entry.name)
				sections.push({id: entry.id, name: String(entry.name), text: sectionText(entry)});
			if (Array.isArray(entry.entries)) walk(entry.entries);
		}
	};
	walk(node?.entries || []);
	return sections;
}

type BookParagraph = {id: string; title?: string | null; text?: string | null};

/** глава в нынешнем формате — плоский список параграфов; у старых книг она ещё деревом */
function bookParagraphs(content: unknown): BookParagraph[] | null {
	const paragraphs = (content as {paragraphs?: unknown} | null)?.paragraphs;
	return Array.isArray(paragraphs) ? (paragraphs as BookParagraph[]) : null;
}

/** весь текст главы одной строкой */
function paragraphsText(paragraphs: BookParagraph[]): string {
	return paragraphs
		.map((paragraph) => [paragraph.title, stripMarkup(paragraph.text)].filter(Boolean).join(' '))
		.filter(Boolean)
		.join(' ');
}

/**
 * Разделы главы: раздел начинает параграф с заголовком, а параграфы без заголовка продолжают его текст —
 * так же, как они читаются на странице. Параграфы до первого заголовка ищутся в составе всей главы.
 */
function paragraphSections(paragraphs: BookParagraph[]) {
	const sections: Array<{id: string; name: string; text: string}> = [];
	for (const paragraph of paragraphs) {
		const text = stripMarkup(paragraph.text);
		if (paragraph.title) sections.push({id: paragraph.id, name: paragraph.title, text});
		else if (sections.length && text) sections[sections.length - 1].text += ` ${text}`;
	}
	return sections;
}

export async function loadSearchDocuments(): Promise<SearchDoc[]> {
	// eslint-disable-next-line prettier/prettier
	const [
		classes,
		subClasses,
		features,
		species,
		origins,
		feats,
		spells,
		items,
		monsters,
		traits,
		lairs,
		groups,
		books,
		chapters,
		nameSets,
		wiki,
		rules,
		bastions,
		gifts,
		adventureMaps,
	] = await Promise.all([
		select(
			'SELECT id, title, originalTitle, alternativeTitles, description, shortDescription, sections FROM class',
		),
		select('SELECT id, title, originalTitle, alternativeTitles, description, classId FROM sub_class'),
		select(
			'SELECT id, title, originalTitle, alternativeTitles, description, levels, type, prerequisite, classId, subClassId, specieId FROM feature',
		),
		select('SELECT id, title, originalTitle, alternativeTitles, description FROM specie'),
		select('SELECT id, title, originalTitle, alternativeTitles, description FROM origin'),
		select('SELECT id, title, originalTitle, alternativeTitles, description, category, prerequisite FROM feat'),
		select('SELECT id, title, originalTitle, alternativeTitles, description, level FROM spell'),
		select('SELECT id, title, originalTitle, alternativeTitles, description FROM item'),
		select(
			'SELECT id, title, originalTitle, alternativeTitles, description, cr, groupId, monsterLairId FROM monster',
		),
		select('SELECT monsterId, monsterLairId, title, description FROM monster_trait'),
		select('SELECT id, title, description FROM monster_lair'),
		select('SELECT id, title FROM monster_group'),
		select('SELECT id, title FROM book WHERE available = 1'),
		select('SELECT id, bookId, title, label, page, content FROM book_chapter'),
		select('SELECT id, title, genitive, `groups` FROM name_set'),
		select('SELECT id, title, originalTitle, alternativeTitles, description, types FROM wiki_article'),
		select('SELECT id, title, originalTitle, alternativeTitles, summary, description, parentId FROM rule'),
		select('SELECT id, title, originalTitle, alternativeTitles, description, kind, level FROM bastion'),
		select(
			'SELECT id, title, originalTitle, alternativeTitles, description, kind, bastionId FROM supernatural_gift',
		),
		select('SELECT id, title, originalTitle, alternativeTitles FROM adventure_map'),
	]);

	const docs: SearchDoc[] = [];

	const classTitles = new Map(classes.map((row) => [row.id, row.title as string]));
	const subClassById = new Map(subClasses.map((row) => [row.id, row]));
	const specieTitles = new Map(species.map((row) => [row.id, row.title as string]));

	// раздел класса с особенностями этого типа: [{id, type: 'Maneuver', title: 'Манёвры'}, …]
	const typeSections = {...FEATURE_TYPE_SECTIONS};
	for (const row of classes) {
		const sections = typeof row.sections === 'string' ? JSON.parse(row.sections) : row.sections;
		if (!Array.isArray(sections)) continue;
		for (const section of sections) {
			if (section?.type in typeSections) {
				const type = section.type as FeatureType;
				typeSections[type] = {classId: row.id, title: section.title || typeSections[type].title};
			}
		}
	}

	for (const row of classes) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.classes,
				entity: SearchEntity.Class,
				extra: stripMarkup(row.shortDescription),
				subtitle: stripMarkup(row.shortDescription) || null,
				classId: row.id,
			}),
		);
	}

	for (const row of subClasses) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.classes,
				entity: SearchEntity.SubClass,
				subtitle: classTitles.has(row.classId) ? `Подкласс, ${classTitles.get(row.classId)}` : 'Подкласс',
				classId: row.classId,
				subClassId: row.id,
			}),
		);
	}

	for (const row of features) {
		const common = {...base(row), entity: SearchEntity.Feature, extra: stripMarkup(row.prerequisite)};
		if (row.subClassId) {
			const subClass = subClassById.get(row.subClassId);
			if (!subClass) continue;
			const owner = [classTitles.get(subClass.classId), subClass.title].filter(Boolean).join(' · ');
			docs.push(
				doc({
					...common,
					section: SearchSection.classes,
					subtitle: withLevel(owner, row.levels),
					classId: subClass.classId,
					subClassId: row.subClassId,
				}),
			);
		} else if (row.classId) {
			docs.push(
				doc({
					...common,
					section: SearchSection.classes,
					subtitle: withLevel(classTitles.get(row.classId) || '', row.levels),
					classId: row.classId,
				}),
			);
		} else if (row.specieId) {
			docs.push(
				doc({
					...common,
					section: SearchSection.species,
					subtitle: specieTitles.get(row.specieId) || null,
					specieId: row.specieId,
				}),
			);
		} else if (row.type && row.type in typeSections) {
			const type = row.type as FeatureType;
			const {classId, title} = typeSections[type];
			docs.push(
				doc({
					...common,
					section: SearchSection.classes,
					subtitle: [classTitles.get(classId), title].filter(Boolean).join(', '),
					classId,
					featureType: type,
				}),
			);
		}
		// особенность без владельца и без типа не показывается на сайте — ссылаться некуда
	}

	for (const row of species) {
		docs.push(doc({...base(row), section: SearchSection.species, entity: SearchEntity.Specie}));
	}

	for (const row of origins) {
		docs.push(doc({...base(row), section: SearchSection.origins, entity: SearchEntity.Origin}));
	}

	for (const row of feats) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.feats,
				entity: SearchEntity.Feat,
				extra: stripMarkup(row.prerequisite),
				subtitle: FEAT_CATEGORY_NAMES[row.category] || null,
			}),
		);
	}

	for (const row of spells) {
		const level = Number(row.level);
		docs.push(
			doc({
				...base(row),
				section: SearchSection.spells,
				entity: SearchEntity.Spell,
				subtitle: level > 0 ? `Заклинание ${level}-го круга` : 'Фокус',
			}),
		);
	}

	for (const row of items) {
		docs.push(doc({...base(row), section: SearchSection.items, entity: SearchEntity.Item}));
	}

	// особенности и действия чудовища — его текст; особенности логова — текст всех чудовищ с этим логовом
	const traitsByMonster = new Map<string, string[]>();
	const traitsByLair = new Map<string, string[]>();
	for (const row of traits) {
		const text = `${row.title ?? ''}. ${stripMarkup(row.description)}`;
		if (row.monsterId)
			(traitsByMonster.get(row.monsterId) ?? traitsByMonster.set(row.monsterId, []).get(row.monsterId)!).push(
				text,
			);
		if (row.monsterLairId)
			(
				traitsByLair.get(row.monsterLairId) ?? traitsByLair.set(row.monsterLairId, []).get(row.monsterLairId)!
			).push(text);
	}
	const lairById = new Map(lairs.map((row) => [row.id, row]));
	const groupTitles = new Map(groups.map((row) => [row.id, row.title as string]));

	for (const row of monsters) {
		const lair = row.monsterLairId ? lairById.get(row.monsterLairId) : null;
		const monsterTraits = [...(traitsByMonster.get(row.id) || [])];
		if (lair) monsterTraits.push(lair.title, stripMarkup(lair.description), ...(traitsByLair.get(lair.id) || []));
		docs.push(
			doc({
				...base(row),
				section: SearchSection.monsters,
				entity: SearchEntity.Monster,
				// название группы («Гоблиноиды») находит всех её чудовищ; текст группы пока не индексируем
				extra: groupTitles.get(row.groupId) || '',
				traits: monsterTraits.join('\n'),
				subtitle:
					row.cr != null && row.cr !== '' ? `Чудовище, КО ${CR_FRACTIONS[row.cr] ?? row.cr}` : 'Чудовище',
			}),
		);
	}

	for (const row of nameSets) {
		const groups = (typeof row.groups === 'string' ? JSON.parse(row.groups) : row.groups) as Array<{
			title: string;
			people?: string | null;
			items: string[];
		}>;
		const peoples = [...new Set(groups.map((group) => group.people).filter(Boolean))];
		docs.push(
			doc({
				id: String(row.id),
				title: `Имена ${row.genitive}`,
				alternativeTitles: [`Генератор имён ${row.genitive}`, row.title].join('\n'),
				section: SearchSection.names,
				entity: SearchEntity.NameSet,
				extra: peoples.join(' '),
				description: groups
					.flatMap((group) => group.items.map((item) => item.split('|')[0].replace(/\s*\(.*\)\s*$/, '')))
					.join(', '),
				subtitle: 'Генератор имён',
			}),
		);
	}

	const bookTitles = new Map(books.map((row) => [row.id, row.title as string]));

	for (const row of chapters) {
		const bookTitle = bookTitles.get(row.bookId);
		if (!bookTitle) continue;
		const content = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
		const flat = bookParagraphs(content);
		docs.push(
			doc({
				...base(row),
				section: SearchSection.books,
				entity: SearchEntity.BookChapter,
				extra: bookTitle,
				description: flat ? paragraphsText(flat) : sectionText(content),
				subtitle: [row.label, bookTitle].filter(Boolean).join(', '),
				bookId: row.bookId,
				chapterId: row.id,
			}),
		);

		for (const section of flat ? paragraphSections(flat) : bookSections(content)) {
			docs.push(
				doc({
					id: section.id,
					title: section.name,
					section: SearchSection.books,
					entity: SearchEntity.BookSection,
					extra: row.title,
					description: section.text,
					subtitle: `${row.title}, ${bookTitle}`,
					bookId: row.bookId,
					chapterId: row.id,
				}),
			);
		}
	}

	for (const row of wiki) {
		const types = titles(row.types)
			.map((type) => WIKI_TYPE_TITLES[type])
			.filter(Boolean);
		docs.push(
			doc({
				...base(row),
				section: SearchSection.wiki,
				entity: SearchEntity.WikiArticle,
				subtitle: types.length ? types.join(', ') : 'Статья вики',
			}),
		);
	}

	const ruleTitles = new Map(rules.map((row) => [row.id, row.title as string]));
	for (const row of rules) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.rules,
				entity: SearchEntity.Rule,
				extra: stripMarkup(row.summary),
				subtitle: ruleTitles.get(row.parentId) || 'Правило',
			}),
		);
	}

	const BASTION_KINDS: Record<string, string> = {
		basic: 'Обычное помещение Оплота',
		special: 'Особое помещение Оплота',
	};
	for (const row of bastions) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.bastions,
				entity: SearchEntity.Bastion,
				subtitle: row.level
					? `${BASTION_KINDS[row.kind]}, ${row.level}-й уровень`
					: BASTION_KINDS[row.kind] || 'Оплот',
			}),
		);
	}

	for (const row of gifts) {
		docs.push(
			doc({
				...base(row),
				section: SearchSection.supernaturalGifts,
				entity: SearchEntity.SupernaturalGift,
				subtitle: row.kind === 'blessing' ? 'Благословение' : row.bastionId ? 'Чары помещения Оплота' : 'Чары',
			}),
		);
	}

	for (const row of adventureMaps) {
		const href = `/maps/adventure/${row.id}`;
		docs.push({
			key: `Page:${href}`,
			section: SearchSection.pages,
			entity: SearchEntity.Page,
			id: href,
			title: row.title,
			originalTitle: row.originalTitle || '',
			alternativeTitles: String(row.alternativeTitles || '')
				.split(',')
				.filter(Boolean)
				.join('\n'),
			extra: '',
			description: '',
			traits: '',
			subtitle: 'Карта для приключения',
			href,
			classId: null,
			subClassId: null,
			specieId: null,
			featureType: null,
			bookId: null,
			chapterId: null,
		});
	}

	docs.push(...pageDocuments());

	return docs;
}
