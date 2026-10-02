import {Arg, Field, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {AppDataSource} from '../data-source';
import {stripMarkup} from '../search/strip-markup';

type DayCardKind = 'spell' | 'monster' | 'item';

const KINDS: DayCardKind[] = ['monster', 'spell', 'item'];
const TEXT_LENGTH = 220;

const SOURCES: Record<DayCardKind, {table: string; imageTable: string; imageKey: string; subtitle: string}> = {
	monster: {table: 'monster', imageTable: 'monster_image', imageKey: 'monsterId', subtitle: "CONCAT('Класс опасности ', e.cr)"},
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
		const {table, imageTable, imageKey, subtitle} = SOURCES[kind];

		const rows: Array<Record<string, any>> = await AppDataSource.query(
			`SELECT e.id, e.title, e.originalTitle, e.description, ${subtitle} AS subtitle,
				(SELECT i.path FROM ${imageTable} l JOIN image i ON i.id = l.imageId
					WHERE l.${imageKey} = e.id ORDER BY l.sortOrder LIMIT 1) AS imagePath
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
}
