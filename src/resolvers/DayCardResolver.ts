import {Arg, Field, Int, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {AppDataSource} from '../data-source';
import {stripMarkup} from '../search/strip-markup';

type DayCardKind = 'spell' | 'monster' | 'item';

const KINDS: DayCardKind[] = ['monster', 'spell', 'item'];
const TEXT_LENGTH = 220;
const WIKI_COUNT = 3;

type Source = {
	table: string;
	imageTable: string;
	imageKey: string;
	subtitle: string;
	/** статья вики героя: её текст и картинка карточки, когда своих у записи нет */
	wiki?: boolean;
};

const SOURCES: Record<DayCardKind, Source> = {
	monster: {
		table: 'monster',
		imageTable: 'monster_image',
		imageKey: 'monsterId',
		subtitle: "CONCAT('Класс опасности ', REPLACE(REPLACE(REPLACE(e.cr, '1/8', '⅛'), '1/4', '¼'), '1/2', '½'))",
		wiki: true,
	},
	spell: {
		table: 'spell',
		imageTable: 'spell_image',
		imageKey: 'spellId',
		subtitle: "IF(e.level = 0, 'Фокус', CONCAT(e.level, '-й круг'))",
	},
	item: {table: 'item', imageTable: 'item_image', imageKey: 'itemId', subtitle: 'NULL'},
};

@ObjectType()
export class DayCard {
	@Field()
	kind: string;

	@Field()
	id: string;

	@Field()
	title: string;

	@Field(() => String, {nullable: true})
	originalTitle?: string | null;

	@Field(() => String, {nullable: true})
	subtitle?: string | null;

	@Field(() => String, {nullable: true})
	text?: string | null;

	@Field(() => String, {nullable: true})
	imagePath?: string | null;
}

function hash(text: string): number {
	let value = 2166136261;
	for (let index = 0; index < text.length; index++) {
		value = Math.imul(value ^ text.charCodeAt(index), 16777619) >>> 0;
	}
	return value;
}

function shorten(text: string): string {
	if (text.length <= TEXT_LENGTH) return text;
	const cut = text.slice(0, TEXT_LENGTH);
	const sentence = cut.lastIndexOf('. ');
	return sentence > 80 ? cut.slice(0, sentence + 1) : `${cut.replace(/\s+\S*$/, '')}…`;
}

@Resolver(() => DayCard)
@Service()
export class DayCardResolver {
	@Query(() => DayCard, {nullable: true})
	async dayCard(@Arg('date') date: string) {
		const seed = hash(date);
		const kind = KINDS[seed % KINDS.length];
		const {table, imageTable, imageKey, subtitle, wiki} = SOURCES[kind];
		const ownImage = `(SELECT i.path FROM ${imageTable} l JOIN image i ON i.id = l.imageId
			WHERE l.${imageKey} = e.id ORDER BY l.sortOrder LIMIT 1)`;

		const rows: Array<Record<string, any>> = await AppDataSource.query(
			wiki
				? `SELECT e.id, e.title, e.originalTitle, COALESCE(e.description, w.description) AS description,
						${subtitle} AS subtitle,
						COALESCE(${ownImage}, JSON_UNQUOTE(JSON_EXTRACT(w.infobox, '$.image.path'))) AS imagePath
					FROM ${table} e
					LEFT JOIN wiki_article w ON w.id = e.wikiArticleId
					HAVING imagePath IS NOT NULL
					ORDER BY e.id`
				: `SELECT e.id, e.title, e.originalTitle, e.description, ${subtitle} AS subtitle, ${ownImage} AS imagePath
					FROM ${table} e
					WHERE EXISTS (SELECT 1 FROM ${imageTable} l WHERE l.${imageKey} = e.id)
					ORDER BY e.id`,
		);
		if (!rows.length) return null;

		const row = rows[Math.floor(seed / KINDS.length) % rows.length];
		return {
			kind,
			id: row.id,
			title: row.title,
			originalTitle: row.originalTitle,
			subtitle: row.subtitle,
			text: shorten(stripMarkup(row.description)) || null,
			imagePath: row.imagePath,
		} satisfies DayCard;
	}

	@Query(() => [DayCard])
	async dayWikiArticles(
		@Arg('date') date: string,
		@Arg('count', () => Int, {defaultValue: WIKI_COUNT}) count: number,
	) {
		const rows: Array<Record<string, any>> = await AppDataSource.query(
			`SELECT id, title, originalTitle, description,
				JSON_UNQUOTE(JSON_EXTRACT(infobox, '$.image.path')) AS imagePath
			FROM wiki_article
			HAVING imagePath IS NOT NULL AND imagePath NOT LIKE '%-symbol.%'
			ORDER BY id`,
		);

		const pool = [...rows];
		const picked: Array<Record<string, any>> = [];
		let seed = hash(`wiki:${date}`);
		while (picked.length < Math.min(count, WIKI_COUNT * 4) && pool.length) {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			picked.push(pool.splice(seed % pool.length, 1)[0]);
		}

		return picked.map(
			(row) =>
				({
					kind: 'wiki',
					id: row.id,
					title: row.title,
					originalTitle: row.originalTitle,
					subtitle: null,
					text: shorten(stripMarkup(row.description || '')) || null,
					imagePath: row.imagePath,
				}) satisfies DayCard,
		);
	}
}
