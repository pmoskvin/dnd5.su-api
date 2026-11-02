import {Field, Int, ObjectType, registerEnumType} from 'type-graphql';
import {FeatureType} from '../enums';

/** Раздел сайта: по нему группируется выдача. Значения совпадают с ключами разделов во фронте */
export enum SearchSection {
	classes = 'classes',
	species = 'species',
	origins = 'origins',
	feats = 'feats',
	spells = 'spells',
	items = 'items',
	monsters = 'monsters',
	glossary = 'glossary',
	books = 'books',
	names = 'names',
	wiki = 'wiki',
	rules = 'rules',
	bastions = 'bastions',
	supernaturalGifts = 'supernaturalGifts',
	pages = 'pages',
}

registerEnumType(SearchSection, {name: 'SearchSection', description: 'Раздел сайта, по которому сгруппирована выдача'});

/** Что именно нашлось: от этого зависит, на какую страницу ведёт ссылка */
export enum SearchEntity {
	Class = 'Class',
	SubClass = 'SubClass',
	Feature = 'Feature',
	Specie = 'Specie',
	Origin = 'Origin',
	Feat = 'Feat',
	Spell = 'Spell',
	Item = 'Item',
	Monster = 'Monster',
	GlossaryItem = 'GlossaryItem',
	BookChapter = 'BookChapter',
	BookSection = 'BookSection',
	NameSet = 'NameSet',
	WikiArticle = 'WikiArticle',
	Rule = 'Rule',
	Bastion = 'Bastion',
	SupernaturalGift = 'SupernaturalGift',
	Page = 'Page',
}

registerEnumType(SearchEntity, {name: 'SearchEntity'});

@ObjectType({description: 'Найденная запись'})
export class SearchHit {
	@Field(() => SearchEntity)
	entity: SearchEntity;

	@Field()
	id: string;

	@Field()
	title: string;

	@Field({nullable: true})
	originalTitle?: string;

	@Field({nullable: true, description: 'Альтернативное название, если запись нашлась по нему, а не по основному'})
	alternativeTitle?: string;

	@Field({nullable: true, description: 'Что это и чьё: «Заклинание 3-го круга», «Воин, 2-й уровень»'})
	subtitle?: string;

	@Field({nullable: true, description: 'Фрагмент описания с совпадением, без разметки'})
	snippet?: string;

	@Field(() => [String], {description: 'Слова в названиях и фрагменте, совпавшие с запросом, — для подсветки'})
	highlights: string[];

	@Field({nullable: true, description: 'Готовый адрес страницы — у записей-страниц и фильтров списков'})
	href?: string;

	@Field({nullable: true})
	classId?: string;

	@Field({nullable: true})
	subClassId?: string;

	@Field({nullable: true})
	specieId?: string;

	@Field(() => FeatureType, {nullable: true, description: 'Тип особенности без владельца: воззвание, маневр…'})
	featureType?: FeatureType;

	@Field({nullable: true})
	bookId?: string;

	@Field({nullable: true, description: 'Глава книги, в которой нашёлся раздел'})
	chapterId?: string;
}

@ObjectType({description: 'Результаты одного раздела'})
export class SearchGroup {
	@Field(() => SearchSection)
	section: SearchSection;

	@Field(() => Int, {description: 'Сколько всего нашлось в разделе'})
	total: number;

	@Field(() => [SearchHit])
	hits: SearchHit[];
}

@ObjectType({description: 'Выдача поиска вместе с запросом, по которому она найдена'})
export class SearchResponse {
	@Field({description: 'Запрос, как его ввёл пользователь'})
	query: string;

	@Field({
		nullable: true,
		description:
			'Запрос в другой раскладке, если по исходному ничего не нашлось, а по нему нашлось: «jutyysq» → «огненный»',
	})
	correctedQuery?: string;

	@Field(() => [SearchGroup])
	groups: SearchGroup[];
}
