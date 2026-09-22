// 5e.tools отдаёт json только браузеру, поэтому берём то же самое с зеркала исходников
const MIRROR = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/adventure';
const HOTDQ = MIRROR + '/adventure-hotdq.json';
const ROT = MIRROR + '/adventure-rot.json';

/** «Тирания драконов» — альманах двух приключений, поэтому у глав есть ещё уровень: часть книги */
const HOARD = 'Сокровища Королевы Драконов';
const TIAMAT = 'Восстание Тиамат';

/** страницы рукописных заметок: их нарезает pdf-pages.js из «Сборка PDF/ToD-dragons.pdf» */
const DRAGON_PAGES = [1, 2, 3, 4, 5].map((number) => ({
	type: 'image',
	id: `dragons-${number}`,
	href: {type: 'internal', path: `books/tod/dragons-${number}.webp`},
	width: 1662,
	height: 2213,
}));

module.exports = {
	id: 'ToD',
	document: 'ToD.indd',
	root: 'D:/OneDrive/Документы/Книги D&D/tyrany of dragon',
	idml: 'ToD.idml',
	/** два приключения — два json; у главы в `english` стоит, из какого её раздел */
	english: {hotdq: HOTDQ, rot: ROT},
	/** под какими кодами книга лежит в данных 5e.tools: по ним ищутся её предметы */
	englishBooks: ['HotDQ', 'RoT', 'RoTOS'],
	/** глава с приложением магических предметов: в главах так же набраны ПМ, предметами они не считаются */
	itemsChapter: 21,
	englishPrefix: 'adventure/HotDQ/',
	imageBase: 'books/tod',
	/** глава-бестиарий: из её разделов берутся описание и картинки чудовищ */
	bestiary: 22,
	images: 'D:/IdeaProjects/dnd2-images/books/tod',

	/** Логотип и ссылка издателя из выходных данных: на сайте они не нужны */
	dropBlocks: ['adventureguys'],
	dropText: ['https://vk.com/adventure_guys'],

	/**
	 * Таблица решений Совета свёрстана бланком, из вёрстки она собирается мусором: вместо неё —
	 * вступление и бланк для печати. Файл собран из `Сборка PDF/concil.pdf`, он лежит в `images/files`.
	 */
	chapterEntries: {
		20: [
			'В ходе сюжета _«Тирании драконов»_ различные фракции и сильные мира сего будут вынуждены противостоять Культу Дракона. Некоторые группы охотно предложат свою помощь, в отношении других потребуются серьёзные усилия, чтобы убедить их присоединиться.',
			'Эта таблица помогает отслеживать поддержку различных фракций в борьбе против Культа Дракона. Если вы не играли в _«Сокровища Королевы Драконов»_, считайте, что события, отмеченные звёздочкой (*), произошли, а не отмеченные — нет.',
			'[Скачать таблицу решений Совета для печати (PDF)](/images/files/councilscorecard.pdf)',
		],
	},
	fixes: [
		['Русское издание Adventure Guys', 'Русское издание'],
		// в статьях масок точка набрана курсивом отдельно от текста
		['пользу_._', 'пользу.'],
	],

	/**
	 * Декорации вёрстки: рамки блоков параметров, бумажные кляксы под текстом, фоны, логотипы.
	 * На сайте они не нужны — иначе встают картинками в главах и перехватывают подписи у иллюстраций.
	 */
	dropImages: [
		'/пятна/',
		'common/statblock',
		'common/heading-line',
		'common/phb_footeraccent',
		'common/separator',
		'common/watercolor',
		'common/cobolt',
		'common/tiamat_background',
		'common/background4',
		'common/cover-frame',
		'common/tod-big-logo',
		'common/tyranny-only-logo',
		'common/5e dungeons',
		'/adventureguys',
	],

	/** Рукописные заметки про драконов: в вёрстке это подписи поверх рисунка, на сайт идут страницами */
	pagePdfs: [{file: 'Сборка PDF/ToD-dragons.pdf', prefix: 'dragons', dpi: 200}],

	/**
	 * «Драконьи маски» — общая часть пяти масок: каждая маска заводится отдельным предметом,
	 * а вступление и общие особенности приписываются её описанию. У маски Королевы Драконов
	 * свой текст про слияние масок, общая часть ей не нужна.
	 */
	sharedItems: [{section: 'Драконьи маски', skip: ['Маска Королевы Драконов']}],

	/** Маски различаются только цветом, по числам их не разобрать — сопоставляем руками */
	itemIds: {
		'Маска белого дракона': 'white-dragon-mask',
		'Маска синего дракона': 'blue-dragon-mask',
		'Маска зелёного дракона': 'green-dragon-mask',
		'Маска красного дракона': 'red-dragon-mask',
		'Маска чёрного дракона': 'black-dragon-mask',
		'Маска Королевы Драконов': 'mask-of-the-dragon-queen',
	},

	/** Эти предметы уже заведены на сайте: в книге на них ссылаемся, а записи не трогаем */
	keepItems: ['black-dragon-mask', 'dragongleam', 'hazirawn', 'insignia-of-claws', 'tankard-of-plenty', 'wand-of-winter'],

	/** Предметы, описанные внутри глав, а не в приложении: своей статьи у них нет */
	extraItems: [
		{id: 'dragongleam', title: 'Драконий блеск', page: 84, match: 'драконий блеск'},
		{id: 'draakhorn', title: 'Дракхорн', page: 168},
	],

	chapters: [
		{order: 1, from: 4, to: 5, label: null, title: 'Введение'},
		{order: 2, from: 6, to: 21, label: null, title: 'Обзор кампании', english: 'hotdq:0'},
		{order: 3, from: 22, to: 28, label: 'Глава 1', title: 'Гринест в огне', part: HOARD, english: 'hotdq:1'},
		{order: 4, from: 29, to: 35, label: 'Глава 2', title: 'Лагерь налётчиков', part: HOARD, english: 'hotdq:2'},
		{order: 5, from: 36, to: 43, label: 'Глава 3', title: 'Драконья кладка', part: HOARD, english: 'hotdq:3'},
		{order: 6, from: 44, to: 54, label: 'Глава 4', title: 'В дороге', part: HOARD, english: 'hotdq:4'},
		{order: 7, from: 55, to: 58, label: 'Глава 5', title: 'Придорожное гостеприимство', part: HOARD, english: 'hotdq:5'},
		{order: 8, from: 59, to: 77, label: 'Глава 6', title: 'Замок Неритар', part: HOARD, english: 'hotdq:6'},
		{order: 9, from: 78, to: 87, label: 'Глава 7', title: 'Охотничья усадьба', part: HOARD, english: 'hotdq:7'},
		{order: 10, from: 88, to: 103, label: 'Глава 8', title: 'Замок в облаках', part: HOARD, english: 'hotdq:8'},
		{order: 11, from: 104, to: 109, label: 'Глава 9', title: 'Совет Вотердипа', part: TIAMAT, english: 'rot:1'},
		{order: 12, from: 110, to: 123, label: 'Глава 10', title: 'Море Движущегося Льда', part: TIAMAT, english: 'rot:2'},
		{order: 13, from: 124, to: 139, label: 'Главы 11 и 12', title: 'Смерть змееустам', part: TIAMAT, english: 'rot:3'},
		{order: 14, from: 140, to: 143, label: 'Глава 13', title: 'Культ наносит ответный удар', part: TIAMAT, english: 'rot:4'},
		{order: 15, from: 144, to: 147, label: 'Глава 14', title: 'Пробуждение металлических драконов', part: TIAMAT, english: 'rot:5'},
		{order: 16, from: 148, to: 160, label: 'Глава 15', title: 'Башня Зонтала', part: TIAMAT, english: 'rot:6'},
		{order: 17, from: 161, to: 163, label: 'Глава 16', title: 'Посольство в Тэе', part: TIAMAT, english: 'rot:7'},
		{order: 18, from: 164, to: 175, label: 'Глава 17', title: 'Возвращение Тиамат', part: TIAMAT, english: 'rot:8'},
		{order: 19, from: 176, to: 176, label: 'Приложение А', title: 'Происхождения', english: 'hotdq:9'},
		{order: 20, from: 177, to: 177, label: 'Приложение Б', title: 'Таблица решений Совета', english: 'hotdq:10'},
		{order: 21, from: 178, to: 179, label: 'Приложение В', title: 'Магические предметы', english: 'hotdq:11'},
		{order: 22, from: 180, to: 191, label: 'Приложение Г', title: 'Чудовища', english: 'hotdq:12'},
		{
			order: 23,
			from: 192,
			to: 224,
			label: 'Приложение Д',
			title: 'Концептуальная галерея',
			english: 'hotdq:13',
			replacePages: [{from: 220, to: 224, entries: DRAGON_PAGES}],
		},
		{order: 24, from: 2, to: 2, label: null, title: 'Выходные данные', toc: false},
	],
};
