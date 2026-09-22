module.exports = {
	id: 'PaBTSO',
	document: 'PnB.indd',
	root: 'D:/OneDrive/Документы/Книги D&D/PnB',
	idml: 'PnB.idml',
	english: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/adventure/adventure-pabtso.json',
	englishPrefix: 'adventure/PaBTSO/',
	imageBase: 'books/pabtso',
	/** глава-бестиарий: из её разделов берутся описание и картинки чудовищ */
	bestiary: 10,
	images: 'D:/IdeaProjects/dnd2-images/books/pabtso',
	/** Правки перевода: в вёрстке у названия лишний предлог, из-за него оно расходится с базой */
	fixes: [['ботинки для', 'ботинки']],

	/** Логотип и ссылка издателя из выходных данных: на сайте они не нужны */
	dropBlocks: ['adventureguys'],
	dropText: ['https://vk.com/adventure_guys'],

	/**
	 * Сюжетный журнал: вместо расчерченных полей вёрстки — сам лист картинкой и файл для печати.
	 * Картинки собраны из `Сборка pdf/story-tracker.pdf`, он же лежит в `images/files`.
	 */
	chapterEntries: {
		12: [
			{
				type: 'image',
				id: 'story-tracker-1',
				href: {type: 'internal', path: 'books/pabtso/story-tracker-1.jpg'},
				width: 1794,
				height: 2389,
				credit: 'Ричард Луонг',
			},
			{
				type: 'image',
				id: 'story-tracker-2',
				href: {type: 'internal', path: 'books/pabtso/story-tracker-2.jpg'},
				width: 1794,
				height: 2389,
				credit: 'Ричард Луонг',
			},
			'[Скачать лист для печати (PDF)](/images/files/story-tracker.pdf)',
		],
	},

	/**
	 * Предметы, у которых в книге одна статья на все разновидности: в базе это один общий предмет,
	 * а описания разновидностей уходят в его текст. Варианты 5e.tools — записи с id `<id>-…`.
	 */
	genericItems: [{id: 'mind-crystal', section: 'Кристалл разума', originalTitle: 'Mind Crystal'}],

	/** Предметы, описанные внутри глав, а не в приложении: заголовка с их названием в вёрстке нет */
	extraItems: [
		{id: 'hew', title: 'Сеча', page: 54, match: 'Сеча'},
		{id: 'lightbringer', title: 'Светоносец', page: 72, match: 'Светоносец'},
		{id: 'dragonguard', title: 'Драконья защита', page: 72, match: 'Нагрудник украшен'},
		{id: 'netherese-ring-of-protection', title: 'Нетерильское кольцо защиты', page: 50, match: 'древнего Нетерила'},
		{id: 'statuette-of-augury', title: 'Статуэтка гадания', page: 62, match: 'статуэтка пронизана'},
	],
	chapters: [
		{order: 1, from: 4, to: 13, label: 'Введение', title: 'Добро пожаловать в Фандалин'},
		{order: 2, from: 14, to: 25, label: 'Глава 1', title: 'Опасное путешествие'},
		{order: 3, from: 26, to: 45, label: 'Глава 2', title: 'Неприятности в Фандалине'},
		{order: 4, from: 46, to: 63, label: 'Глава 3', title: 'Паучьи сети'},
		{order: 5, from: 64, to: 75, label: 'Глава 4', title: 'Пещера Эха Волн'},
		{order: 6, from: 76, to: 101, label: 'Глава 5', title: 'Рискованный путь'},
		{order: 7, from: 102, to: 137, label: 'Глава 6', title: 'Расколотый обелиск'},
		{order: 8, from: 138, to: 167, label: 'Глава 7', title: 'Разломы реальности'},
		{order: 9, from: 168, to: 202, label: 'Глава 8', title: 'За беспросветной звездой'},
		{order: 10, from: 203, to: 216, label: 'Приложение А', title: 'Бестиарий'},
		{order: 11, from: 217, to: 220, label: 'Приложение Б', title: 'Магические предметы'},
		{order: 12, from: 221, to: 222, label: null, title: 'Сюжетный журнал'},
		{order: 13, from: 2, to: 2, label: null, title: 'Выходные данные', toc: false},
	],
};
