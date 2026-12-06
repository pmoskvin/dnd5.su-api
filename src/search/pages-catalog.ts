import type {SearchDoc} from './documents';
import {SearchEntity, SearchSection} from './search-types';

type Page = {
	href: string;
	title: string;
	alternatives?: string[];
	subtitle: string;
};

const SCHOOLS: Record<string, string> = {
	Abjuration: 'Преграждение',
	Conjuration: 'Воплощение',
	Divination: 'Прорицание',
	Enchantment: 'Очарование',
	Evocation: 'Эвокация',
	Illusion: 'Иллюзия',
	Necromancy: 'Некромантия',
	Transmutation: 'Превращение',
};

const SPELL_CLASSES: Record<string, string> = {
	bard: 'Бард',
	wizard: 'Волшебник',
	druid: 'Друид',
	cleric: 'Жрец',
	warlock: 'Колдун',
	paladin: 'Паладин',
	ranger: 'Следопыт',
	sorcerer: 'Чародей',
};

const SPELL_COMPONENTS: Record<string, string> = {m: 'Материальный', s: 'Жестовый', v: 'Словесный'};

const COMPONENT_SYNONYMS: Record<string, string[]> = {
	m: ['M компонент', 'Материалы заклинаний'],
	s: ['Соматический компонент', 'Соматические заклинания', 'Жесты', 'S компонент'],
	v: ['Вербальный компонент', 'Вербальные заклинания', 'Слова', 'V компонент'],
};

const CASTING_TIMES: Record<string, string> = {
	action: 'Действие',
	bonus: 'Бонусное действие',
	reaction: 'Ответное действие',
	'1m': '1 минута',
	'10m': '10 минут',
	'1h': '1 час',
	'8h': '8 часов',
	'12h': '12 часов',
	'24h': '24 часа',
};

export const DAMAGE_TYPES: Record<string, string> = {
	acid: 'Кислота',
	bludgeoning: 'Дробящий',
	cold: 'Холод',
	fire: 'Огонь',
	force: 'Сила',
	lightning: 'Молния',
	necrotic: 'Некротический',
	piercing: 'Колющий',
	poison: 'Яд',
	psychic: 'Психический',
	radiant: 'Лучистый',
	slashing: 'Режущий',
	thunder: 'Гром',
};

const SPELL_SOURCES = ['XPHB', 'AU', 'FRHoF', 'DDBD'];
const ITEM_SOURCES = ['XPHB', 'XDMG', 'AU', 'FRHoF', 'FRAiF', 'PaBTSO', 'ToD', 'DDBD', 'SCAG'];

const SOURCES: Record<string, string> = {
	SCAG: 'Побережье мечей. Руководство искателя приключений',
	ToD: 'Тирания драконов',
	XPHB: 'Книга игрока',
	XDMG: 'Руководство мастера подземелий',
	AU: 'Раскрытая магия',
	FRHoF: 'Забытые Королевства. Герои Фейруна',
	FRAiF: 'Забытые Королевства. Приключения в Фейруне',
	PaBTSO: 'Фандельвер и его глубины. Расколотый обелиск',
	DDBD: 'D&D Beyond Drops',
};

const ITEM_TYPES: Array<[string, string, string[]]> = [
	['Weapon', 'Оружие', []],
	['Armor', 'Броня', ['Доспехи']],
	['Ring', 'Кольца', ['Кольцо']],
	['Rod', 'Скипетры', ['Скипетр']],
	['Staff', 'Посохи', ['Посох']],
	['Wand', 'Жезлы', ['Жезл']],
	['Wondrous', 'Чудесные предметы', ['Чудесный предмет']],
	['Potion', 'Зелья', ['Зелье']],
	['Poison', 'Яды', ['Яд']],
	['Scroll', 'Свитки', ['Свиток']],
	['SpellcastingFocus', 'Фокусирующие предметы', ['Фокусировка', 'Фокус для заклинаний']],
	['AdventuringGear', 'Снаряжение искателя приключений', ['Снаряжение']],
	['Tool', 'Инструменты', ['Инструмент']],
	['ArtisansTools', 'Инструменты ремесленника', ['Ремесленные инструменты']],
	['GamingSet', 'Настольные игры', ['Игровой набор']],
	['Treasure', 'Сокровища', ['Сокровище']],
	['TradeBar', 'Слитки', ['Слиток']],
	['TradeGood', 'Товары', ['Торговые товары']],
	['FoodAndDrink', 'Пища и питьё', ['Еда', 'Напитки']],
	['Mount', 'Скакуны', ['Скакун', 'Верховые животные']],
	['TackAndHarness', 'Упряжь и уход', ['Упряжь']],
	['Vehicle', 'Транспорт', ['Повозки']],
	['Ship', 'Суда', ['Судно', 'Корабли']],
];

const ITEM_SUB_TYPES: Array<[string, string, string, string[]]> = [
	['weapon', 'Simple', 'Простое оружие', []],
	['weapon', 'Martial', 'Военное оружие', []],
	['weapon', 'Melee', 'Оружие ближнего боя', ['Ближнего боя']],
	['weapon', 'Ranged', 'Дистанционное оружие', ['Дальнобойное оружие', 'Оружие дальнего боя']],
	['weapon', 'Firearms', 'Огнестрельное оружие', ['Огнестрел']],
	['weapon', 'Ammunition', 'Боеприпасы', ['Боеприпас']],
	['weapon', 'Explosive', 'Взрывчатка', ['Взрывчатые вещества']],
	['armor', 'Light', 'Лёгкая броня', ['Лёгкие доспехи']],
	['armor', 'Medium', 'Средняя броня', ['Средние доспехи']],
	['armor', 'Heavy', 'Тяжёлая броня', ['Тяжёлые доспехи']],
	['armor', 'Shield', 'Щиты', ['Щит']],
	['kind', 'Gemstone', 'Самоцветы', ['Самоцвет', 'Драгоценные камни']],
	['kind', 'ArtObject', 'Предметы искусства', ['Предмет искусства']],
	['kind', 'Instrument', 'Музыкальные инструменты', ['Музыкальный инструмент']],
	['kind', 'Water', 'Водные суда', ['Водное']],
	['kind', 'Air', 'Воздушные суда', ['Воздушное']],
];

const RARITIES: Array<[string, string, string[]]> = [
	['None', 'Предметы без редкости', ['Немагические предметы', 'Нет редкости']],
	['Common', 'Обычные магические предметы', ['Обычный', 'Обычные предметы']],
	['Uncommon', 'Необычные предметы', ['Необычный']],
	['Rare', 'Редкие предметы', ['Редкий']],
	['VeryRare', 'Крайне редкие предметы', ['Крайне редкий', 'Очень редкие предметы']],
	['Legendary', 'Легендарные предметы', ['Легендарный']],
	['Artifact', 'Артефакты', ['Артефакт']],
];

const ORDINALS = ['', 'первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой', 'восьмой', 'девятый'];

const spells = (query: string) => `/spells?${query}`;
const items = (query: string) => `/items?${query}`;

function staticPages(): Page[] {
	return [
		{href: '/classes', title: 'Классы', subtitle: 'Раздел сайта'},
		{href: '/specie', title: 'Виды', alternatives: ['Расы'], subtitle: 'Раздел сайта'},
		{href: '/origins', title: 'Происхождения', alternatives: ['Предыстории'], subtitle: 'Раздел сайта'},
		{href: '/feats', title: 'Черты', subtitle: 'Раздел сайта'},
		{href: '/spells', title: 'Заклинания', alternatives: ['Магия', 'Спеллы'], subtitle: 'Раздел сайта'},
		{href: '/items', title: 'Предметы', alternatives: ['Снаряжение', 'Магические предметы'], subtitle: 'Раздел сайта'},
		{href: '/monsters', title: 'Бестиарий', alternatives: ['Чудовища', 'Монстры'], subtitle: 'Раздел сайта'},
		{
			href: '/rules',
			title: 'Правила',
			alternatives: ['Справочник правил', 'Глоссарий', 'Термины', 'Rules'],
			subtitle: 'Раздел сайта',
		},
		{href: '/maps/adventure', title: 'Карты для приключений', alternatives: ['Готовые карты', 'Карты подземелий', 'Adventure maps'], subtitle: 'Раздел сайта'},
		{href: '/supernatural-gifts', title: 'Сверхъестественные блага', alternatives: ['Блага', 'Сверхъестественные дары', 'Дары', 'Благословения', 'Чары'], subtitle: 'Раздел сайта'},
		{href: '/tools/treasure', title: 'Генератор сокровищ', alternatives: ['Сокровища', 'Груда сокровищ', 'Сокровищница'], subtitle: 'Инструмент'},
		{
			href: '/tools/dungeon',
			title: 'Генератор подземелья',
			alternatives: ['Случайное подземелье', 'Случайные подземелья', 'Генератор подземелий', 'Ловушки и трюки', 'Убранство подземелья', 'Dungeon generator'],
			subtitle: 'Инструмент',
		},
		{
			href: '/tools/inspiration',
			title: 'Таблицы для вдохновения',
			alternatives: ['Вдохновение', 'Случайные таблицы', 'Идеи для приключений', 'Завязка приключения', 'Злодей', 'Черты ПМ', 'Генератор сюжета', 'Random tables'],
			subtitle: 'Инструмент',
		},
		{href: '/facilities', title: 'Оплоты', alternatives: ['Оплот', 'Бастион', 'Бастионы', 'Помещения Оплота', 'Bastion'], subtitle: 'Раздел сайта'},
		{href: '/books', title: 'Приключения', alternatives: ['Библиотека', 'Книги', 'Книги D&D'], subtitle: 'Раздел сайта'},
		{
			href: '/lore',
			title: 'История мира',
			alternatives: ['Вики', 'Забытые Королевства', 'Фейрун'],
			subtitle: 'Раздел сайта',
		},
		{
			href: '/sheets',
			title: 'Бланки персонажей',
			alternatives: [
				'Бланк персонажа',
				'Лист персонажа',
				'Листы персонажей',
				'Бланки',
				'Character sheet',
				'Печать бланка персонажа',
			],
			subtitle: 'Раздел сайта',
		},
		{
			href: '/tools',
			title: 'Инструменты',
			alternatives: ['Генераторы', 'Утилиты'],
			subtitle: 'Раздел сайта',
		},
		{
			href: '/tools/names',
			title: 'Генератор имён',
			alternatives: ['Имена персонажей', 'Случайные имена', 'Name generator'],
			subtitle: 'Инструмент',
		},
		{
			href: '/tools/spellbook',
			title: 'Генератор книги заклинаний',
			alternatives: ['Книга заклинаний волшебника', 'Случайная книга заклинаний', 'Spellbook generator'],
			subtitle: 'Инструмент',
		},
		{
			href: '/14-to-24',
			title: 'Перевод терминов 2014 → 2024',
			alternatives: ['Термины 2014 и 2024', 'Что изменилось в переводе', 'Сравнение терминов'],
			subtitle: 'Справка',
		},
	];
}

function spellPages(): Page[] {
	const pages: Page[] = [];
	for (let level = 0; level <= 9; level++) {
		const alternatives =
			level === 0
				? ['Заговоры', 'Заговор', 'Фокусы', 'Нулевой круг', '0 круг', '0-й круг']
				: [
						`${level} круг`,
						`${level}-й круг`,
						`${level}-ый круг`,
						`${ORDINALS[level]} круг`,
						`${level} уровень заклинаний`,
						`Заклинания ${level} уровня`,
					];
		pages.push({
			href: spells(`level=${level}`),
			title: level === 0 ? 'Заклинания-фокусы' : `Заклинания ${level}-го круга`,
			alternatives,
			subtitle: 'Фильтр заклинаний, круг',
		});
	}
	for (const [code, title] of Object.entries(SPELL_CLASSES)) {
		pages.push({
			href: spells(`class=${code}`),
			title: `Заклинания: ${title.toLowerCase()}`,
			alternatives: [`Заклинания класса ${title}`, `Заклинания ${title.toLowerCase()}а`, `Список заклинаний ${title.toLowerCase()}а`],
			subtitle: 'Фильтр заклинаний, класс',
		});
	}
	for (const [code, title] of Object.entries(SCHOOLS)) {
		pages.push({
			href: spells(`school=${code}`),
			title: `Школа ${title}`,
			alternatives: [title, `Заклинания школы ${title}`, code],
			subtitle: 'Фильтр заклинаний, школа',
		});
	}
	pages.push(
		{
			href: spells('ritual=1'),
			title: 'Ритуальные заклинания',
			alternatives: ['Ритуалы', 'Ритуал'],
			subtitle: 'Фильтр заклинаний',
		},
		{
			href: spells('concentration=1'),
			title: 'Заклинания с концентрацией',
			alternatives: ['Концентрация'],
			subtitle: 'Фильтр заклинаний',
		},
	);
	for (const [code, title] of Object.entries(SPELL_COMPONENTS)) {
		pages.push({
			href: spells(`component=${code}`),
			title: `${title} компонент заклинаний`,
			alternatives: [...COMPONENT_SYNONYMS[code], `${title} компонент`, `Заклинания с ${title.toLowerCase().replace(/й$/, 'м')} компонентом`],
			subtitle: 'Фильтр заклинаний, компоненты',
		});
	}
	for (const [code, title] of Object.entries(CASTING_TIMES)) {
		pages.push({
			href: spells(`time=${code}`),
			title: `Время сотворения: ${title.toLowerCase()}`,
			alternatives: [`Сотворение за ${title.toLowerCase()}`, `Заклинания, время сотворения ${title.toLowerCase()}`],
			subtitle: 'Фильтр заклинаний, время сотворения',
		});
	}
	for (const [code, title] of Object.entries(DAMAGE_TYPES)) {
		pages.push({
			href: spells(`damage=${code}`),
			title: `Заклинания, урон: ${title.toLowerCase()}`,
			alternatives: [`Урон: ${title.toLowerCase()}`, `Тип урона ${title.toLowerCase()}`],
			subtitle: 'Фильтр заклинаний, тип урона',
		});
	}
	pages.push({
		href: spells('damage=none'),
		title: 'Заклинания без урона',
		alternatives: ['Без урона'],
		subtitle: 'Фильтр заклинаний, тип урона',
	});
	for (const code of SPELL_SOURCES) {
		pages.push({
			href: spells(`source=${code}`),
			title: `Заклинания: ${SOURCES[code]}`,
			alternatives: [`${SOURCES[code]}`, code, `Источник ${SOURCES[code]}`],
			subtitle: 'Фильтр заклинаний, источник',
		});
	}
	return pages;
}

function itemPages(): Page[] {
	const pages: Page[] = [];
	for (const [code, title, alternatives] of ITEM_TYPES) {
		pages.push({
			href: items(`type=${code}`),
			title: `Предметы: ${title.toLowerCase()}`,
			alternatives: [title, ...alternatives, `Тип предмета ${title.toLowerCase()}`],
			subtitle: 'Фильтр предметов, тип',
		});
	}
	for (const [param, code, title, alternatives] of ITEM_SUB_TYPES) {
		pages.push({
			href: items(`${param}=${code}`),
			title,
			alternatives,
			subtitle: 'Фильтр предметов, уточнение типа',
		});
	}
	for (const [code, title, alternatives] of RARITIES) {
		pages.push({
			href: items(`rarity=${code}`),
			title,
			alternatives: [...alternatives, `Редкость ${title.toLowerCase()}`],
			subtitle: 'Фильтр предметов, редкость',
		});
	}
	pages.push(
		{
			href: items('attune=1'),
			title: 'Предметы с настройкой',
			alternatives: ['Требуется настроенность', 'Настройка на предмет'],
			subtitle: 'Фильтр предметов',
		},
		{
			href: items('curse=1'),
			title: 'Проклятые предметы',
			alternatives: ['Проклятые', 'Проклятие'],
			subtitle: 'Фильтр предметов',
		},
	);
	for (const code of ITEM_SOURCES) {
		pages.push({
			href: items(`source=${code}`),
			title: `Предметы: ${SOURCES[code]}`,
			alternatives: [SOURCES[code], code, `Источник ${SOURCES[code]}`],
			subtitle: 'Фильтр предметов, источник',
		});
	}
	return pages;
}

export function pageDocuments(): SearchDoc[] {
	return [...staticPages(), ...spellPages(), ...itemPages()].map((page) => ({
		key: `Page:${page.href}`,
		section: SearchSection.pages,
		entity: SearchEntity.Page,
		id: page.href,
		title: page.title,
		originalTitle: '',
		alternativeTitles: (page.alternatives || []).join('\n'),
		extra: '',
		description: '',
		traits: '',
		subtitle: page.subtitle,
		href: page.href,
		classId: null,
		subClassId: null,
		specieId: null,
		featureType: null,
		bookId: null,
		chapterId: null,
	}));
}

