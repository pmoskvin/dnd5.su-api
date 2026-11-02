/**
 * Статьи правил из «Руководства мастера подземелий» 2024. Как и у PHB, статья — тема, а не кусок книги.
 * Части статьи:
 *   '<глава>/<Раздел>/<Подраздел>' — раздел переведённого дерева 5etools (книга-ru.json) по английским названиям;
 *   'idml:<Раздел> > <Подраздел>' — раздел вёрстки главы 7 (там вычитанный текст), с подразделами;
 *   суффикс '!' — только текст самого раздела, без подразделов.
 * Первая часть статьи идёт без заголовка, остальные — под своим заголовком `##`.
 * into — статья уже есть (из PHB): части дописываются в её конец, в источники добавляется XDMG.
 * Уровни 5etools: глава 1 — '1/…', приложения не используются (Greyhawk, глоссарий лора — не правила).
 */

const BOOK = 'XDMG';

const DM = ['dm'];

const ARTICLES = [
	// Глава 1. Основы
	{id: 'dm', into: true, skip: ["What's New in the 2024 Version?"], parts: ['1/What Does a DM Do?', '1/Every DM Is Unique']},
	{id: 'game-supplies', title: 'Что нужно для игры', en: 'Things You Need', tags: DM, parts: ['1/Things You Need']},
	{id: 'session-preparation', title: 'Подготовка к игровой встрече', en: 'Preparing a Session', tags: DM, parts: ['1/Preparing a Session']},
	{id: 'running-a-session', title: 'Ведение игровой встречи', en: 'How to Run a Session', tags: DM, parts: ['1/How to Run a Session']},
	{id: 'playing-the-game', into: true, parts: ['1/Example of Play']},
	{
		id: 'table-etiquette',
		title: 'Взаимное уважение за столом',
		en: 'Ensuring Fun for All',
		alt: ['Чтобы игра радовала всех', 'Безопасность за столом', 'Сессия ноль'],
		tags: DM,
		parts: ['1/Ensuring Fun for All'],
	},

	// Глава 2. Ведение игры
	{id: 'know-your-players', title: 'Знайте своих игроков', en: 'Know Your Players', tags: DM, parts: ['2/Know Your Players']},
	{id: 'group-size', title: 'Размер группы', en: 'Group Size', tags: DM, parts: ['2/Group Size']},
	{id: 'multiple-dms', title: 'Несколько мастеров', en: 'Multiple DMs', tags: DM, parts: ['2/Multiple DMs']},
	{id: 'narration', title: 'Повествование', en: 'Narration', tags: DM, parts: ['2/Narration']},
	{
		id: 'resolving-outcomes',
		title: 'Определение исхода',
		en: 'Resolving Outcomes',
		tags: [...DM, 'basics'],
		parts: ['2/Resolving Outcomes!', '2/Resolving Outcomes/Consequences', '2/Resolving Outcomes/Improvising Damage', '2/Resolving Outcomes/Improvising Answers'],
	},
	{id: 'ability-check', into: true, parts: ['2/Resolving Outcomes/Ability Checks']},
	{id: 'attack-roll', into: true, parts: ['2/Resolving Outcomes/Attack Rolls']},
	{id: 'save', into: true, parts: ['2/Resolving Outcomes/Saving Throws']},
	{id: 'difficulty-class', into: true, parts: ['2/Resolving Outcomes/Difficulty Class']},
	{id: 'advantage-and-disadvantage', into: true, parts: ['2/Resolving Outcomes/Advantage and Disadvantage']},
	{id: 'social-interaction', into: true, parts: ['2/Running Social Interaction']},
	{id: 'exploration', into: true, parts: ['2/Running Exploration!', '2/Running Exploration/Using a Map', '2/Running Exploration/Tracking Time', '2/Running Exploration/Actions in Exploration', '2/Running Exploration/Perception']},
	{id: 'travel', into: true, parts: ['2/Running Exploration/Travel', '2/Running Exploration/Journey Stage Challenges']},
	{id: 'combat', into: true, parts: ['2/Running Combat']},
	{id: 'level-advancement', into: true, parts: ['2/Character Advancement']},

	// Глава 3. Инструменты мастера
	{id: 'alignment', into: true, parts: ['3/Alignment']},
	{id: 'chases', title: 'Погони', en: 'Chases', alt: ['Погоня'], tags: ['exploration', 'combat'], parts: ['3/Chases']},
	{id: 'creating-a-background', title: 'Создание предыстории', en: 'Creating a Background', tags: [...DM, 'character'], parts: ['3/Creating a Background']},
	{id: 'creating-a-creature', title: 'Создание существа', en: 'Creating a Creature', tags: [...DM, 'monsters'], parts: ['3/Creating a Creature']},
	{id: 'creating-a-magic-item', title: 'Создание магического предмета', en: 'Creating a Magic Item', tags: [...DM, 'magic'], parts: ['3/Creating a Magic Item']},
	{id: 'creating-a-spell', title: 'Создание заклинания', en: 'Creating a Spell', tags: [...DM, 'magic'], parts: ['3/Creating a Spell']},
	{id: 'curses', into: true, parts: ['3/Curses and Magical Contagions!', '3/Curses and Magical Contagions/Curses']},
	{id: 'magical-contagions', title: 'Магические болезни', en: 'Magical Contagions', alt: ['Болезни', 'Болезнь', 'Магическая болезнь', 'Магическая зараза'], tags: ['damage', 'magic'], parts: ['3/Curses and Magical Contagions/Magical Contagions']},
	{id: 'death', into: true, parts: ['3/Death']},
	{id: 'doors', title: 'Двери', en: 'Doors', tags: ['exploration'], parts: ['3/Doors']},
	{id: 'dungeons', title: 'Подземелья', en: 'Dungeons', alt: ['Подземелье'], tags: [...DM, 'exploration'], parts: ['3/Dungeons']},
	{id: 'hazard', into: true, skip: ['Example Hazards'], parts: ['3/Environmental Effects', '3/Hazards']},
	{id: 'fear-and-mental-stress', title: 'Страх и душевное потрясение', en: 'Fear and Mental Stress', alt: ['Страх', 'Безумие'], tags: ['exploration', 'combat'], parts: ['3/Fear and Mental Stress']},
	{id: 'explosives', title: 'Взрывчатка', en: 'Explosives', tags: ['equipment', 'combat'], parts: ['3/Firearms and Explosives/Explosives']},
	{id: 'alien-technology', title: 'Инопланетные технологии', en: 'Alien Technology', tags: ['equipment'], parts: ['3/Firearms and Explosives/Alien Technology']},
	{id: 'gods', title: 'Боги и другие силы', en: 'Gods and Other Powers', alt: ['Боги', 'Пантеон', 'Божественное вмешательство'], tags: [...DM, 'magic'], parts: ['3/Gods and Other Powers']},
	{id: 'marks-of-prestige', title: 'Знаки почёта', en: 'Marks of Prestige', alt: ['Титулы', 'Награды'], tags: [...DM, 'social'], parts: ['3/Marks of Prestige']},
	{id: 'mobs', title: 'Толпы', en: 'Mobs', tags: [...DM, 'combat'], parts: ['3/Mobs']},
	{id: 'npc', into: true, parts: ['3/Nonplayer Characters']},
	{id: 'poisons', into: true, parts: ['3/Poison/Purchasing Poison', '3/Poison/Harvesting Poison']},
	{id: 'renown', title: 'Слава', en: 'Renown', alt: ['Известность'], tags: [...DM, 'social'], parts: ['3/Renown']},
	{id: 'settlements', title: 'Поселения', en: 'Settlements', alt: ['Поселение', 'Город'], tags: [...DM, 'exploration'], parts: ['3/Settlements']},
	{id: 'siege-equipment', title: 'Осадные орудия', en: 'Siege Equipment', tags: ['combat', 'equipment'], parts: ['3/Siege Equipment']},
	{id: 'supernatural-gifts', title: 'Сверхъестественные дары', en: 'Supernatural Gifts', alt: ['Благословения', 'Чары'], tags: [...DM, 'magic'], parts: ['3/Supernatural Gifts']},
	{id: 'traps', title: 'Ловушки', en: 'Traps', alt: ['Ловушка'], tags: ['exploration'], skip: ['Example Traps'], parts: ['3/Traps']},

	// Глава 4. Создание приключений
	{
		id: 'creating-adventures',
		title: 'Создание приключений',
		en: 'Creating Adventures',
		tags: DM,
		parts: ['4/Step-by-Step Adventures', '4/Lay Out the Premise', '4/Draw In the Players', '4/Bring It to an End'],
	},
	{
		id: 'encounter-planning',
		title: 'Планирование сцен',
		en: 'Plan Encounters',
		alt: ['Боевые сцены', 'Сложность боя', 'Бюджет ПО'],
		tags: [...DM, 'combat'],
		parts: [
			'4/Plan Encounters!',
			'4/Plan Encounters/Character Objectives',
			'4/Plan Encounters/Keeping the Adventure Moving',
			'4/Plan Encounters/Something for Everyone',
			'4/Plan Encounters/Multiple Ways to Progress',
			'4/Plan Encounters/Social Interaction Encounters',
			'4/Plan Encounters/Exploration Encounters',
			'4/Plan Encounters/Combat Encounters',
			'4/Plan Encounters/Encounter Pace and Tension',
		],
	},
	{id: 'monster-behavior', title: 'Поведение чудовищ', en: 'Monster Behavior', tags: [...DM, 'monsters'], parts: ['4/Plan Encounters/Monster Behavior']},
	{id: 'adventure-examples', title: 'Примеры приключений', en: 'Adventure Examples', tags: DM, parts: ['4/Adventure Examples']},

	// Глава 5. Создание кампаний (без Greyhawk)
	{
		id: 'creating-campaigns',
		title: 'Создание кампаний',
		en: 'Creating Campaigns',
		alt: ['Журнал кампании', 'Замысел кампании', 'Разновидности фэнтези', 'Жанры фэнтези', 'Начало кампании', 'Нулевая встреча', 'Сессия ноль', 'Планирование кампании', 'Кампания шаг за шагом'],
		tags: DM,
		parts: [
			'5/Step-by-Step Campaigns',
			'5/Your Campaign Journal',
			'5/Campaign Premise!',
			'5/Campaign Premise/Campaign Characters',
			'5/Campaign Premise/Campaign Conflicts',
			'5/Campaign Premise/Campaign Setting',
			'5/Campaign Premise/Flavors of Fantasy',
			'5/Campaign Start',
			'5/Plan Adventures',
			'5/Ending a Campaign',
		],
	},

	// Глава 6. Космология: обзор планов — в вики, правила путешествий — здесь
	{id: 'planar-travel', title: 'Путешествия по планам', en: 'Planar Travel', alt: ['Планарные порталы', 'Портал'], tags: ['magic', 'exploration'], parts: ['6/Planar Travel']},
	{id: 'planar-adventuring', title: 'Приключения на планах', en: 'Planar Adventuring', tags: DM, skip: ['The Blood War'], parts: ['6/Planar Adventuring']},

	// Глава 7. Сокровища: правила магических предметов — из вёрстки
	{
		id: 'treasure',
		title: 'Сокровища',
		en: 'Treasure',
		alt: ['Сокровище', 'Груда сокровищ', 'Сокровищница', 'Добыча'],
		tags: ['equipment'],
		parts: ['idml:Сокровища!', 'idml:Тематика сокровищ', 'idml:Слитки', 'idml:Товары', 'idml:Самоцветы', 'idml:Предметы искусства', '4/Adventure Rewards'],
		pages: {'idml:Сокровища!': [213], 'idml:Самоцветы': [214], 'idml:Предметы искусства': [215]},
	},
	{
		id: 'magic-items',
		into: true,
		parts: [
			'idml:Магические предметы!',
			'idml:float:uc78c7',
			'idml:Магические предметы > Категории магических предметов',
			'idml:Магические предметы > Редкость магического предмета',
			'idml:Магические предметы > Активация магического предмета',
			'idml:Магические предметы > «Следующий рассвет»',
			'idml:Магические предметы > Проклятые предметы',
			'idml:Магические предметы > Крепкость магических предметов',
			'idml:Магические предметы > Особые свойства магических предметов',
		],
		pages: {
			'idml:Магические предметы!': [216, 217],
			'idml:Магические предметы > Активация магического предмета': [218, 220],
			'idml:Магические предметы > Особые свойства магических предметов': [222, 223],
		},
	},
	{id: 'awarding-magic-items', title: 'Выдача магических предметов', en: 'Awarding Magic Items', tags: [...DM, 'magic'], parts: ['idml:Магические предметы > Выдача магических предметов', 'idml:float:uc7a18', 'idml:float:uc7af8'], pages: {'idml:Магические предметы > Выдача магических предметов': [218]}},
	{id: 'crafting', into: true, parts: ['idml:Магические предметы > Изготовление магических предметов'], pages: {'idml:Магические предметы > Изготовление магических предметов': [220, 221]}},
	{id: 'artifacts', title: 'Артефакты', en: 'Artifacts', alt: ['Артефакт'], tags: ['magic', 'equipment'], parts: ['idml:Магические предметы > Артефакты'], pages: {'idml:Магические предметы > Артефакты': [224, 225, 226]}},
	{
		id: 'sentient-items',
		title: 'Разумные магические предметы',
		en: 'Sentient Magic Items',
		alt: ['Разумный предмет', 'Разумное оружие'],
		tags: ['magic', 'equipment'],
		parts: ['idml:Магические предметы > Разумные магические предметы'],
		pages: {'idml:Магические предметы > Разумные магические предметы': [226, 227]},
	},
];

/** разделы, которые сознательно не попадают в правила: у них свой раздел сайта или вики */
const ELSEWHERE = ['5/Greyhawk', '6/The Planes', '6/Tour of the Multiverse', '7/', '8/', '9/', '10/', '11/'];

/**
 * Семейства из отдельных файлов 5etools (entities-ru.json): каждая запись — статья-ребёнок.
 * group — группа в entities-ru.json. as — записи живут в другом разделе (item — предметы, gift — «Сверхъестественные дары»,
 * их собирает build-gifts-siege.js), а в статью-родитель дописывается список ссылок под заголовком listTitle.
 * byName — другой родитель, метки или вид опасности (hazardKind) для отдельных записей по английскому названию (parent: null — самостоятельная статья).
 */
/** эффекты окружающей среды (XDMG 68–69) — у 5etools в одной группе с опасностями */
const ENVIRONMENTAL_EFFECTS = ['Dead Magic Zone', 'Deep Water', 'Extreme Cold', 'Extreme Heat', 'Frigid Water', 'Heavy Precipitation', 'High Altitude', 'Planar Effects', 'Slippery Ice', 'Strong Wind', 'Thin Ice', 'Wild Magic Zone'];

const FAMILIES = [
	{parent: 'traps', group: 'trap', tags: ['exploration']},
	{
		parent: 'hazard',
		group: 'hazard',
		tags: ['exploration'],
		byName: {
			...Object.fromEntries(ENVIRONMENTAL_EFFECTS.map((en) => [en, {hazardKind: 'environmental'}])),
			'Improvised Damage': {parent: null, tags: [...DM, 'damage']},
		},
	},
	{parent: 'magical-contagions', group: 'disease', tags: ['damage', 'magic']},
	{parent: 'siege-equipment', group: 'object', as: 'item', listTitle: 'Осадные орудия', extra: [{id: 'large-ballista', title: 'Большая баллиста'}]},
	{parent: 'supernatural-gifts', group: 'reward', as: 'gift', listTitle: 'Дары'},
];

/** точечные правки текста до разметки ссылками: [статья, было, стало] */
const FIXES = [
	['creating-a-magic-item', 'В главе 7 приведены правила о том, как', 'В статьях «Особые свойства магических предметов» и «Разумные магические предметы» рассказано, как'],
	['creating-adventures', 'Полистайте магические предметы в главе 7 — они', 'Полистайте раздел «Магические предметы» — описания предметов'],
	['encounter-planning', 'помогут и разные разделы главы 3: в первую очередь', 'помогут и статьи'],
	['campaign', ' в начале главы 4', ' из статьи «Создание приключений»'],
	['treasure', 'по указаниям и таблицам главы 7', 'по таблицам случайных магических предметов'],
	['adventure-examples', 'о которых рассказано в главе.', 'о которых рассказано в статье «Создание приключений».'],
];

module.exports = {BOOK, ARTICLES, ELSEWHERE, FIXES, FAMILIES};
