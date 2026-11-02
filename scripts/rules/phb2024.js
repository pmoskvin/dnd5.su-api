/**
 * Статьи правил из «Книги игрока» 2024. Каждая статья — тема, а не кусок книги: запись глоссария
 * (если есть) и разделы глав, врезки и таблицы, которые к ней относятся.
 *
 * id — адрес статьи; у статей из глоссария он совпадает с glossary_item.id, название берётся оттуда.
 * glossary: false — текст записи глоссария не берётся (он собран из детей семейства);
 * glossary: '<id>' — статья берёт запись глоссария с другим id (Смерть ← Мёртвый).
 * parts — куски книги по порядку: «глава:Раздел > Подраздел» (вместе с подразделами, которые
 * не забрала другая статья), «inset:<история>» — врезка, «float:<история>» — отдельная таблица.
 * parent — семейство: Состояния, Действия, Свойства оружия.
 */
const BOOK = 'XPHB';

const ARTICLES = [
	// Основы
	{id: 'players-and-dm', title: 'Игроки и Мастер', en: 'Player or DM?', tags: ['basics'], parts: ['1:Игрок или Мастер?']},
	{id: 'rhythm-of-play', title: 'Ритм игры', en: 'Rhythm of Play', tags: ['basics'], parts: ['1:Ритм игры']},
	{
		id: 'specific-beats-general',
		title: 'Конкретные правила важнее общих',
		en: 'Specific Beats General',
		tags: ['basics'],
		parts: ['inset:ua5b48'],
	},
	{id: 'round-down', tags: ['basics'], parts: ['inset:ua5c36']},
	{id: 'adventure', tags: ['basics'], parts: ['1:Продолжающаяся игра > Приключения']},
	{id: 'campaign', tags: ['basics'], parts: ['1:Продолжающаяся игра', '1:Продолжающаяся игра > Кампании']},
	{id: 'dice', title: 'Игровые кости', en: 'Dice', tags: ['basics'], parts: ['1:Игровые кости', 'inset:ua5c76']},
	{id: 'ability-score-and-modifier', tags: ['basics'], parts: ['1:Шесть характеристик']},
	{id: 'd20-test', tags: ['basics'], parts: ['1:Тесты D20']},
	{id: 'ability-check', tags: ['basics'], parts: ['1:Тесты D20 > Проверки характеристик']},
	{id: 'save', tags: ['basics'], parts: ['1:Тесты D20 > Испытания', '1:Умение > Умения в испытаниях']},
	{id: 'attack-roll', tags: ['basics', 'combat'], parts: ['1:Тесты D20 > Броски атаки']},
	{id: 'ac', tags: ['basics', 'combat'], parts: ['1:Тесты D20 > Броски атаки > Класс брони']},
	{
		id: 'advantage-and-disadvantage',
		title: 'Преимущество и Помеха',
		en: 'Advantage and Disadvantage',
		tags: ['basics'],
		parts: ['1:Тесты D20 > Преимущество и Помеха'],
	},
	{id: 'advantage', parent: 'advantage-and-disadvantage', tags: ['basics']},
	{id: 'disadvantage', parent: 'advantage-and-disadvantage', tags: ['basics']},
	{id: 'heroic-inspiration', tags: ['basics'], parts: ['inset:ua5ece']},
	{
		id: 'proficiency',
		tags: ['basics'],
		parts: ['1:Умение', '1:Умение > Бонусы не складываются', '1:Умение > Умения в экипировке'],
	},
	{id: 'pb', tags: ['basics'], pages: [372]},
	{id: 'skill', tags: ['basics'], parts: ['1:Умение > Умения в навыках', 'float:ua5f6f', 'inset:ua5fd4']},
	{id: 'action', tags: ['basics', 'combat'], parts: ['1:Действия', '1:Действия > Одно действие за раз']},
	{id: 'bonus-action', tags: ['basics', 'combat'], parts: ['1:Действия > Бонусные действия']},
	{id: 'reaction', tags: ['basics', 'combat'], parts: ['1:Действия > Ответные действия']},
	{
		id: 'abbreviations',
		title: 'Сокращения',
		en: 'Abbreviations',
		tags: ['basics'],
		intro: 'В правилах встречаются следующие сокращения.',
		parts: ['float:u9f244'],
	},

	// Общение
	{
		id: 'social-interaction',
		title: 'Общение',
		en: 'Social Interaction',
		tags: ['social'],
		parts: ['1:Общение', 'inset:ua6049'],
	},

	// Исследование
	{
		id: 'exploration',
		title: 'Исследование',
		en: 'Exploration',
		tags: ['exploration'],
		parts: ['1:Исследование', '1:Исследование > Экипировка для приключений'],
	},
	{
		id: 'vision-and-light',
		title: 'Зрение и свет',
		en: 'Vision and Light',
		tags: ['exploration'],
		parts: ['1:Исследование > Зрение и свет'],
	},
	{
		id: 'special-senses',
		title: 'Особое восприятие',
		en: 'Special Senses',
		tags: ['exploration'],
		family: true,
		pages: [19],
		parts: ['1:Исследование > Зрение и свет > Особое восприятие'],
	},
	{id: 'blindsight', parent: 'special-senses', tags: ['exploration']},
	{id: 'darkvision', parent: 'special-senses', tags: ['exploration']},
	{id: 'tremorsense', parent: 'special-senses', tags: ['exploration']},
	{id: 'truesight', parent: 'special-senses', tags: ['exploration']},
	{id: 'object', tags: ['exploration'], parts: ['1:Исследование > Взаимодействие с объектами']},
	{id: 'search', parent: 'action', tags: ['exploration'], parts: ['1:Исследование > Взаимодействие с объектами > Поиски скрытого объекта']},
	{id: 'carrying-capacity', tags: ['exploration', 'equipment'], parts: ['1:Исследование > Взаимодействие с объектами > Переноска объектов']},
	{id: 'breaking-objects', tags: ['exploration'], parts: ['1:Исследование > Взаимодействие с объектами > Разрушение объектов']},
	{id: 'hazard', tags: ['exploration'], family: true, parts: ['1:Исследование > Опасности']},
	{
		id: 'travel',
		title: 'Путешествие',
		en: 'Travel',
		tags: ['exploration'],
		parts: ['1:Исследование > Путешествие', 'inset:ua643a', '6:Услуги > Путешествие'],
	},

	// Бой
	{id: 'combat', title: 'Бой', en: 'Combat', tags: ['combat'], parts: ['1:Бой', '1:Бой > Порядок боя']},
	{id: 'initiative', tags: ['combat'], parts: ['1:Бой > Порядок боя > Инициатива']},
	{
		id: 'movement',
		title: 'Перемещение',
		en: 'Movement and Position',
		tags: ['combat'],
		parts: ['1:Бой > Перемещение и местоположение', 'inset:ua6895'],
	},
	{id: 'speed', tags: ['combat', 'exploration'], family: true},
	{id: 'burrow-speed', parent: 'speed', tags: ['combat', 'exploration']},
	{id: 'climb-speed', parent: 'speed', tags: ['combat', 'exploration']},
	{id: 'fly-speed', parent: 'speed', tags: ['combat', 'exploration']},
	{id: 'swim-speed', parent: 'speed', tags: ['combat', 'exploration']},
	{id: 'difficult-terrain', tags: ['combat', 'exploration'], parts: ['1:Бой > Перемещение и местоположение > Пересечённая местность']},
	{id: 'prone', parent: 'condition', tags: ['combat'], parts: ['1:Бой > Перемещение и местоположение > Падение распластанным']},
	{id: 'size', tags: ['combat'], parts: ['1:Бой > Перемещение и местоположение > Размер существа']},
	{
		id: 'attack',
		parent: 'action',
		tags: ['combat'],
		parts: ['1:Бой > Совершение атаки', 'inset:ua68fd', '1:Бой > Дистанционные атаки', '1:Бой > Атаки в ближнем бою'],
	},
	{id: 'cover', tags: ['combat'], parts: ['1:Бой > Укрытие']},
	{id: 'reach', tags: ['combat'], parts: ['1:Бой > Атаки в ближнем бою > Зона досягаемости']},
	{id: 'opportunity-attacks', tags: ['combat'], parts: ['1:Бой > Атаки в ближнем бою > Внеочередные атаки']},
	{id: 'mounted-combat', title: 'Бой верхом', en: 'Mounted Combat', tags: ['combat'], parts: ['1:Бой > Бой верхом']},
	{id: 'underwater-combat', title: 'Подводный бой', en: 'Underwater Combat', tags: ['combat'], parts: ['1:Бой > Подводный бой']},

	// Урон и исцеление
	{id: 'damage', tags: ['damage'], parts: ['1:Урон и исцеление', '1:Урон и исцеление > Испытания и урон']},
	{id: 'hp', tags: ['damage'], parts: ['1:Урон и исцеление > Пункты здоровья']},
	{id: 'damage-roll', tags: ['damage', 'combat'], parts: ['1:Урон и исцеление > Броски урона']},
	{id: 'critical-hit', tags: ['damage', 'combat'], parts: ['1:Урон и исцеление > Критические удары']},
	{id: 'damage-types', tags: ['damage'], parts: ['1:Урон и исцеление > Типы урона']},
	{id: 'resistance', tags: ['damage'], parts: ['1:Урон и исцеление > Устойчивость и Уязвимость']},
	{id: 'vulnerability', tags: ['damage']},
	{id: 'immunity', tags: ['damage'], parts: ['1:Урон и исцеление > Невосприимчивость']},
	{id: 'healing', tags: ['damage'], parts: ['1:Урон и исцеление > Исцеление']},
	{
		id: 'dropping-to-0-hp',
		title: 'Здоровье на нуле',
		en: 'Dropping to 0 Hit Points',
		alt: ['Если здоровье упало до 0', '0 ПЗ'],
		tags: ['damage'],
		parts: ['1:Урон и исцеление > Если здоровье упало до 0'],
	},
	{
		id: 'death',
		glossary: 'dead',
		title: 'Смерть',
		en: 'Death',
		alt: ['Мёртвый'],
		tags: ['damage'],
		parts: ['1:Урон и исцеление > Если здоровье упало до 0 > Гибель персонажа'],
	},
	{id: 'death-saving-throw', tags: ['damage'], parts: ['1:Урон и исцеление > Если здоровье упало до 0 > Испытания против смерти']},
	{id: 'stable', tags: ['damage'], parts: ['1:Урон и исцеление > Если здоровье упало до 0 > Стабилизация персонажа']},
	{id: 'temporary-hp', tags: ['damage'], parts: ['1:Урон и исцеление > Временные Пункты здоровья']},
	{id: 'knocking-out-a-creature', tags: ['damage', 'combat'], parts: ['inset:ua69f1']},
	{id: 'resting', title: 'Отдых', en: 'Resting', tags: ['exploration', 'damage'], family: true, parts: ['inset:ua69a2']},
	{id: 'short-rest', parent: 'resting', tags: ['exploration', 'damage']},
	{id: 'long-rest', parent: 'resting', tags: ['exploration', 'damage']},
	{id: 'condition', tags: ['combat'], family: true, parts: ['1:Состояния']},

	// Персонаж
	{
		id: 'character-creation',
		title: 'Создание персонажа',
		en: 'Creating a Character',
		tags: ['character'],
		parts: [
			'2:',
			'2:Подготовьтесь',
			'inset:ua71fb',
			'2:Создайте персонажа',
			'inset:ua72ad',
			'float:ua4c9f',
			'float:ua4d86',
			'float:ua4dd1',
			'float:ua4e19',
			'float:ua4e61',
			'float:ua4ea8',
		],
	},
	{id: 'character-sheet', tags: ['character'], parts: ['2:Подготовьтесь > Выберите бланк персонажа']},
	{
		id: 'languages',
		title: 'Языки',
		en: 'Languages',
		tags: ['character'],
		parts: ['2:Создайте персонажа > Шаг 2. Определите происхождение > Выберите языки'],
	},
	{
		id: 'ability-scores-generation',
		title: 'Определение значений характеристик',
		en: 'Determine Ability Scores',
		alt: ['Стандартный набор', 'Покупка значений', 'Генерация характеристик'],
		tags: ['character'],
		parts: [
			'2:Создайте персонажа > Шаг 3. Определите значения характеристик',
			'2:Создайте персонажа > Шаг 3. Определите значения характеристик > Получите ваши значения',
			'2:Создайте персонажа > Шаг 3. Определите значения характеристик > Присвойте значения характеристикам',
			'2:Создайте персонажа > Шаг 3. Определите значения характеристик > Скорректируйте значения характеристик',
			'inset:ua73f9',
			'2:Создайте персонажа > Шаг 3. Определите значения характеристик > Определите модификаторы характеристик',
		],
	},
	{
		id: 'alignment',
		tags: ['character'],
		parts: ['2:Создайте персонажа > Шаг 4. Выберите мировоззрение', 'inset:ua4c63'],
	},
	{
		id: 'level-advancement',
		title: 'Повышение уровня',
		en: 'Level Advancement',
		tags: ['character'],
		parts: ['2:Повышение уровня', '2:Повышение уровня > Получение уровня', 'inset:ua76cc'],
	},
	{id: 'xp', tags: ['character']},
	{id: 'tiers-of-play', title: 'Этапы игры', en: 'Tiers of Play', tags: ['character'], parts: ['2:Повышение уровня > Этапы игры']},
	{
		id: 'starting-at-higher-levels',
		title: 'Начало игры на высоких уровнях',
		en: 'Starting at Higher Levels',
		tags: ['character'],
		parts: ['2:Начиная игру на высоких уровнях', 'float:ua7710'],
	},
	{id: 'multiclassing', title: 'Мультикласс', en: 'Multiclassing', tags: ['character'], parts: ['2:Мультикласс']},
	{
		id: 'character-origins',
		title: 'Происхождение персонажа',
		en: 'Character Origins',
		tags: ['character'],
		parts: ['4:Компоненты происхождения'],
	},
	{id: 'feats', title: 'Черты', en: 'Feats', tags: ['character'], parts: ['5:', '5:Описания черт!', '5:Описания черт > Элементы черты']},

	// Экипировка
	{id: 'coins', title: 'Монеты', en: 'Coins', tags: ['equipment'], parts: ['6:Монеты', 'inset:ub24f1']},
	{id: 'weapon', tags: ['equipment', 'combat'], parts: ['6:Оружие', '6:Оружие > Умение в оружии', 'float:ub2646']},
	{id: 'weapon-properties', glossary: false, family: true, tags: ['equipment', 'combat'], parts: ['6:Оружие > Свойства']},
	{id: 'ammunition', title: 'Боеприпас', en: 'Ammunition', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Боеприпас']},
	{id: 'range', title: 'Дистанция', en: 'Range', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Дистанция']},
	{id: 'reach-property', title: 'Длинное', en: 'Reach', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Длинное']},
	{id: 'two-handed', title: 'Двуручное', en: 'Two-Handed', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Двуручное']},
	{id: 'loading', title: 'Заряжаемое', en: 'Loading', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Заряжаемое']},
	{id: 'light', title: 'Лёгкое', en: 'Light', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Лёгкое']},
	{id: 'thrown', title: 'Метательное', en: 'Thrown', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Метательное']},
	{id: 'versatile', title: 'Полуторное', en: 'Versatile', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Полуторное']},
	{id: 'heavy', title: 'Тяжёлое', en: 'Heavy', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Тяжёлое']},
	{id: 'finesse', title: 'Фехтовальное', en: 'Finesse', parent: 'weapon-properties', parts: ['6:Оружие > Свойства > Фехтовальное']},
	{id: 'mastery-property', glossary: false, family: true, tags: ['equipment', 'combat'], parts: ['6:Оружие > Свойства мастерства']},
	{id: 'nick', title: 'Быстрое', en: 'Nick', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Быстрое']},
	{id: 'graze', title: 'Задевающее', en: 'Graze', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Задевающее']},
	{id: 'slow', title: 'Замедляющее', en: 'Slow', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Замедляющее']},
	{id: 'topple', title: 'Опрокидывающее', en: 'Topple', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Опрокидывающее']},
	{id: 'sap', title: 'Ослабляющее', en: 'Sap', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Ослабляющее']},
	{id: 'vex', title: 'Отвлекающее', en: 'Vex', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Отвлекающее']},
	{id: 'push', title: 'Отталкивающее', en: 'Push', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Отталкивающее']},
	{id: 'cleave', title: 'Рассекающее', en: 'Cleave', parent: 'mastery-property', parts: ['6:Оружие > Свойства мастерства > Рассекающее']},
	{id: 'improvised-weapons', tags: ['equipment', 'combat']},
	{
		id: 'armor',
		title: 'Броня',
		en: 'Armor',
		tags: ['equipment'],
		parts: ['6:Броня', '6:Броня > Одна броня', 'float:ub2712', 'inset:ub277e'],
	},
	{id: 'armor-training', tags: ['equipment'], parts: ['6:Броня > Обращение с бронёй']},
	{id: 'tools', title: 'Инструменты', en: 'Tools', tags: ['equipment'], parts: ['6:Инструменты!', '6:Инструменты > Умение в инструментах']},
	{
		id: 'mounts-and-vehicles',
		title: 'Скакуны и транспорт',
		en: 'Mounts and Vehicles',
		tags: ['equipment'],
		parts: ['6:Скакуны и транспорт', 'float:ub2c8e'],
	},
	{id: 'damage-threshold', tags: ['equipment'], parts: ['6:Скакуны и транспорт > Крупный транспорт > Предел прочности']},
	{
		id: 'lifestyle-expenses',
		title: 'Расходы на образ жизни',
		en: 'Lifestyle Expenses',
		alt: ['Образ жизни'],
		tags: ['equipment'],
		parts: ['6:Услуги > Расходы на образ жизни'],
	},
	{
		id: 'services',
		title: 'Услуги',
		en: 'Services',
		tags: ['equipment'],
		parts: ['6:Услуги', '6:Услуги > Пища, питьё и приют', '6:Услуги > Наёмные работники', '6:Услуги > Заклинания'],
	},
	{
		id: 'magic-items',
		title: 'Магические предметы',
		en: 'Magic Items',
		tags: ['equipment', 'magic'],
		parts: ['6:Магические предметы', '6:Магические предметы > Опознание магического предмета', '6:Магические предметы > Ношение предметов и их использование'],
	},
	{id: 'attunement', tags: ['equipment', 'magic'], parts: ['6:Магические предметы > Настроенность']},
	{id: 'crafting', title: 'Изготовление экипировки', en: 'Crafting Equipment', alt: ['Крафт'], tags: ['equipment'], parts: ['6:Изготовление экипировки']},

	// Магия
	{id: 'spell', tags: ['magic'], parts: ['7:', '7:Получение заклинаний']},
	{
		id: 'spellcasting',
		title: 'Сотворение заклинаний',
		en: 'Casting Spells',
		alt: ['Ячейки заклинаний', 'Круг заклинания'],
		tags: ['magic'],
		parts: [
			'7:Сотворение заклинаний',
			'7:Сотворение заклинаний > Круг заклинания',
			'7:Сотворение заклинаний > Список заклинаний классов',
			'7:Сотворение заклинаний > Эффекты',
		],
	},
	{id: 'schools-of-magic', title: 'Школы магии', en: 'Schools of Magic', tags: ['magic'], parts: ['7:Сотворение заклинаний > Школы магии']},
	{id: 'casting-time', title: 'Время сотворения', en: 'Casting Time', tags: ['magic'], parts: ['7:Сотворение заклинаний > Время сотворения']},
	{id: 'spell-range', title: 'Дистанция заклинания', en: 'Range', tags: ['magic'], parts: ['7:Сотворение заклинаний > Дистанция']},
	{
		id: 'spell-components',
		title: 'Компоненты заклинания',
		en: 'Components',
		tags: ['magic'],
		parts: ['7:Сотворение заклинаний > Компоненты'],
	},
	{id: 'spell-duration', title: 'Длительность заклинания', en: 'Duration', tags: ['magic'], parts: ['7:Сотворение заклинаний > Длительность']},
	{id: 'target', tags: ['magic', 'combat'], parts: ['7:Сотворение заклинаний > Эффекты > Цели']},
	{id: 'magical-effect', tags: ['magic'], parts: ['7:Сотворение заклинаний > Эффекты > Сочетание магических эффектов']},
];

/** семейства из типов глоссария: у записи с типом родитель — запись, описывающая сам тип */
const GLOSSARY_FAMILIES = {
	Action: 'action',
	Condition: 'condition',
	Hazard: 'hazard',
	AreaOfEffect: 'area-of-effect',
	Attitude: 'attitude',
};

const FAMILY_TAGS = {
	action: ['combat'],
	condition: ['combat'],
	hazard: ['exploration'],
	'area-of-effect': ['magic', 'combat'],
	attitude: ['social'],
	'weapon-properties': ['equipment', 'combat'],
	'mastery-property': ['equipment', 'combat'],
};

const DEFAULT_TAGS = {
	'area-of-effect': ['magic', 'combat'],
	attitude: ['social'],
	influence: ['social'],
	concentration: ['magic'],
	ritual: ['magic'],
	cantrip: ['magic'],
	'spell-attack': ['magic', 'combat'],
	'spellcasting-focus': ['magic', 'equipment'],
	illusions: ['magic'],
	teleportation: ['magic'],
	'shape-shifting': ['magic'],
	possession: ['magic'],
	curses: ['magic'],
	'stat-block': ['monsters'],
	monster: ['monsters'],
	cr: ['monsters'],
	'creature-type': ['monsters'],
	telepathy: ['monsters'],
	'unarmed-strike': ['combat'],
	grappling: ['combat'],
	'weapon-attack': ['combat'],
	surprise: ['combat'],
	bloodied: ['combat', 'damage'],
	'mastery-property': ['equipment', 'combat'],
	climbing: ['exploration'],
	crawling: ['exploration'],
	flying: ['exploration'],
	swimming: ['exploration'],
	jumping: ['exploration'],
	'high-jump': ['exploration'],
	'long-jump': ['exploration'],
	hover: ['exploration'],
	'bright-light': ['exploration'],
	'dim-light': ['exploration'],
	darkness: ['exploration'],
	'heavily-obscured': ['exploration'],
	'lightly-obscured': ['exploration'],
	expertise: ['basics'],
	'passive-perception': ['basics'],
	'occupied-space': ['combat'],
	'unoccupied-space': ['combat'],
	'hit-point-dice': ['damage'],
	'armor-training': ['equipment'],
};

module.exports = {BOOK, ARTICLES, GLOSSARY_FAMILIES, FAMILY_TAGS, DEFAULT_TAGS};

/** фразы с отсылками к главам и глоссарию, которые общими правилами не переписать: [статья, было, стало] */
const FIXES = [
	['players-and-dm', 'После прочтения этой главы вы можете создать своего персонажа с помощью правил в главе 2.', 'Разобравшись с основами, вы можете {@rule character-creation, создать своего персонажа}.'],
	['players-and-dm', 'Чтобы разобраться в правилах, вам следует ознакомиться с остальной частью этой главы, а глоссарий правил станет для вас незаменимым помощником.', 'Чтобы разобраться в правилах, ознакомьтесь с остальными статьями этого раздела.'],
	['dice', 'в таблице «Безделушки» в главе 2 используется', 'в таблице «{@item trinket, Безделушки}» используется'],
	['d20-test', 'В этой главе и глоссарии правил объясняется, какие модификаторы характеристик следует использовать для разных Тестов D20.', 'Какие модификаторы характеристик использовать для разных Тестов D20, объясняется в статьях о {@rule ability-check, проверках характеристик}, {@rule save, испытаниях} и {@rule attack-roll, бросках атаки}.'],
	['exploration', 'Вы можете ознакомиться с правилами для многих предметов, которые могут пригодиться в ваших приключениях, в главе 6.', 'Многие предметы, которые могут пригодиться в приключениях, описаны в [разделе «Предметы»](/items).'],
	['travel', ' (в главе 6 приводится список доступных для покупки скакунов)', ' (скакунов, доступных для покупки, см. в статье «{@rule mounts-and-vehicles, Скакуны и транспорт}»)'],
	['travel', 'В главе 6 описан транспорт, который можно приобрести.', 'Транспорт, который можно приобрести, описан в статье «{@rule mounts-and-vehicles, Скакуны и транспорт}».'],
	['initiative', 'Правила боя в главе 1 описывают, как совершить бросок Инициативы.', 'Правила {@rule combat, боя} описывают, как совершить бросок Инициативы.'],
	['movement', 'вы можете лазать, плавать, ползти и прыгать', 'вы можете {@rule climbing, лазать}, {@rule swimming, плавать}, {@rule crawling, ползти} и {@rule jumping, прыгать}'],
	['movement', 'Вы можете узнать больше о Скорости и её особых вариантах, таких как Скорость лазания, полёта или плавания, в глоссарии правил.', 'Подробнее о Скорости и её особых вариантах (Скорости лазания, полёта или плавания) — в статье «{@rule speed, Скорость}».'],
	['damage-roll', 'Вы можете ознакомиться с информацией о костях урона оружием в главе 6 и о костях урона заклинаниями в главе 7.', 'Кости урона оружия приведены в статье «{@rule weapon, Оружие}», а кости урона заклинаний — в описаниях заклинаний.'],
	['damage-types', 'Типы урона, перечисленные в глоссарии правил, сами по себе', 'Типы урона сами по себе'],
	['damage-types', 'оно на них опираются', 'но на них опираются'],
	['death', 'В глоссарии правил содержится дополнительная информация о смерти персонажей.', ''],
	['resting', 'В глоссарии правил приведены правила для Короткого и Долгого отдыха.', 'Правила для них — в статьях «{@rule short-rest, Короткий отдых}» и «{@rule long-rest, Долгий отдых}».'],
	['character-creation', 'Вы можете ознакомиться с описанием классов в главе 3.', 'Описания классов — в [разделе «Классы»](/classes).'],
	['character-creation', 'Категории брони описаны в главе 6.', 'Категории брони описаны в статье «{@rule armor, Броня}».'],
	['character-creation', 'Вы можете выбрать любую предысторию, описанную в главе 4,', 'Вы можете выбрать любую [предысторию](/origins),'],
	['character-creation', 'Черты описаны в главе 5.', 'Черты описаны в [разделе «Черты»](/feats).'],
	['character-creation', ' (см. таблицу «Безделушки» в конце этой главы)', ' (см. таблицу «{@item trinket, Безделушки}»)'],
	['character-creation', 'Она описана в главе 6. Вы ознакомитесь с её особенностями подробнее далее в этой главе, а пока можете просто записать её на бланк.', 'Её особенности понадобятся позже, а пока можете просто записать её на бланк.'],
	['character-creation', 'В главе 4 описаны следующие виды:', 'На выбор есть следующие [виды](/specie):'],
	['character-creation', 'рассчитайте свой КБ согласно правилам в главе 6.', 'рассчитайте свой КБ согласно правилам из статьи «{@rule armor, Броня}».'],
	['character-creation', 'Вы можете ознакомиться с уроном и свойствами оружия в главе 6.', 'Урон и свойства оружия приведены в статье «{@rule weapon, Оружие}».'],
	['character-sheet', 'В этой главе мы называем «бланком персонажа» всё,', 'Бланком персонажа называют всё,'],
	['ability-scores-generation', 'В главе 1 объяснено значение каждой характеристики.', 'Значение каждой характеристики объяснено в статье «{@rule ability-score-and-modifier, Значение характеристики и модификатор}».'],
	['starting-at-higher-levels', 'огнестрельное оружие, описанное в главе 6, —', 'огнестрельное оружие —'],
	['character-origins', 'ознакомьтесь с врезкой «Предыстории и виды из предыдущих книг» в главе 2, чтобы узнать', 'ознакомьтесь со статьёй «{@rule ability-scores-generation, Определение значений характеристик}», чтобы узнать'],
	['character-origins', 'Все они описаны в главе 6.', 'Все они описаны в [разделе «Предметы»](/items).'],
	['mounts-and-vehicles', 'животных см. в приложении Б.', 'животных — в [бестиарии](/monsters).'],
	['spell', 'с характеристиками, описанными в главе 7.', 'с характеристиками, описанными в статье «{@rule spellcasting, Сотворение заклинаний}».'],
	['stat-block', 'в дополнение к тем, которые описаны в глоссарии.', 'в дополнение к {@rule action, обычным действиям}.'],
	['spell-components', ' (см. подробности в главе 6)', ''],
];

module.exports.FIXES = FIXES;

/** статьи, добавленные после редакторского прохода: собираются как обычные */
ARTICLES.push(
	{id: 'playing-the-game', title: 'Игровой процесс', en: 'Playing the Game', tags: ['basics'], parts: ['1:']},
);

/**
 * Куски, которые дописываются к уже отредактированным статьям: правка агентов заменяет текст целиком,
 * поэтому новое не пересобирается вместе с ним, а встаёт в начало (prepend) или в конец (append).
 * example — пример игры из главы 1: диалог раздела и комментарии-врезки к нему по порядку.
 */
const ADDITIONS = [
	{id: 'condition', append: ['1:Состояния > Длительность', '1:Состояния > Состояния не складываются']},
	{
		id: 'social-interaction',
		example: '1:Пример общения',
		notes: ['ua61fb', 'ua624e', 'ua6270', 'ua6347'],
	},
	{
		id: 'exploration',
		example: '1:Пример исследования',
		notes: ['ua649e', 'ua64bd', 'ua64dc', 'ua65e4', 'ua658b', 'ua663f', 'ua669a', 'ua670a'],
	},
	{
		id: 'combat',
		example: '1:Пример боя и нанесения урона',
		notes: ['ua6ace', 'ua6b1d', 'ua6b6c', 'ua6b8c', 'ua6c5e', 'ua6a80', 'ua6cb7', 'ua6f18', 'ua6f35', 'ua6f56', 'ua6fb8'],
	},
	{
		id: 'abbreviations',
		title: 'Условные обозначения',
		alt: ['Сокращения'],
		prepend: [
			'[indent]*Семейства.* В глоссарии «Книги игрока» после названия ряда терминов в квадратных скобках указывается ключевое слово, например «Атака [Действие]». Такие ключевые слова, как Действие, Область действия, Опасность, Отношение или Состояние, означают, что правило принадлежит к определённой группе. Здесь такие группы — семейства: в статье семейства перечислены входящие в него правила.',
			'*«Вы».* Правила игры часто описывают происходящее с «вами» в игровом мире. Под словом «вы» подразумевается существо или объект, к которому применяется соответствующее правило в конкретный момент игры. К примеру, «вы» в описании состояния Распластанность — существо с этим состоянием в данный момент.',
			'*Без устаревших терминов.* Здесь приведены определения только актуальных игровых терминов. Если вы ищете термин из предыдущей версии правил пятой редакции, воспользуйтесь поиском.[/indent]',
			'## Сокращения',
		],
	},
];

/** отсылки внутри дописанных кусков */
FIXES.push(
	['exploration', ' Вы можете ознакомиться с дополнительной информацией в разделе «Зрение и свет» ранее в этой главе.', ' Подробнее — в статье «{@rule vision-and-light, Зрение и свет}».'],
	['exploration', '*Зрение и свет. Мастер определяет, что могут увидеть персон*ажи.', '_*Зрение и свет.*_ Мастер определяет, что могут увидеть персонажи.'],
	['combat', 'Испепеление нежити Гарета — его классовая особенность (см. главу 3).', 'Испепеление нежити Гарета — его классовая особенность.'],
	['social-interaction', 'Гарет выполняет действие Влияние (см. глоссарий правил),', 'Гарет выполняет действие {@rule influence, Влияние},'],
);

module.exports.ADDITIONS = ADDITIONS;

FIXES.push(
	['social-interaction', 'Вы можете ознакомиться с дополнительной информацией в разделах «Значения характеристик» и «Умение» ранее в этой главе и с описанием действия Поиск в глоссарии правил.', 'Подробнее — в статьях «{@rule ability-score-and-modifier, Значение характеристики и модификатор}», «{@rule proficiency, Умение}» и «{@rule search, Поиск}».'],
	['exploration', ' (см. действие Поиск в глоссарии правил)', ' (см. действие «{@rule search, Поиск}»)'],
	['exploration', 'Вы можете ознакомиться с дополнительной информацией в разделе «Состояния» далее в этой главе.', 'Подробнее — в статье «{@rule condition, Состояние}».'],
	['combat', 'Это примеры классовых особенностей (описанных в главе 3), которые', 'Это примеры классовых особенностей, которые'],
	['combat', ' (см. раздел «Действия» ранее в этой главе)', ' (см. «{@rule reaction, Ответное действие}»)'],
);

/** замены в тексте после редакторского прохода: [статья, было, стало] */
const FINAL_FIXES = [
	['dice', 'в таблице «Безделушки» используется', 'в таблице «{@item trinket, Безделушки}» используется'],
	['character-creation', 'вы можете бесплатно получить одну безделушку.', 'вы можете бесплатно получить одну {@item trinket, безделушку}.'],
];

module.exports.FINAL_FIXES = FINAL_FIXES;
