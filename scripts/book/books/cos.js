const MIRROR = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/adventure';

module.exports = {
	id: 'CoS',
	document: 'Strahd.indd',
	root: 'D:/OneDrive/Документы/Книги D&D/strad',
	idml: 'Strahd.idml',
	english: MIRROR + '/adventure-cos.json',
	englishBooks: ['CoS'],
	/** ворон-оборотень на 5e.tools лежит в VRGR, его токен там же */
	artSources: ['CoS', 'VRGR'],
	englishPrefix: 'adventure/CoS/',
	imageBase: 'books/cos',
	images: 'D:/IdeaProjects/dnd2-images/books/cos',
	/** глава с приложением магических предметов */
	itemsChapter: 21,
	/** глава-бестиарий: из её разделов берутся описание и картинки чудовищ */
	bestiary: 22,
	/** в XMM уже есть древесник 2024 года, блок этой книги — отдельная запись */
	monsterIds: {'Tree Blight': 'tree-blight-cos'},

	fixes: require('./cos-fixes'),
	/** колонтитулы со страниц-шаблонов: номера шаблонов совпадают с номерами страниц книги */
	dropText: ['ВВЕДЕНИЕ', 'ГЛАВА 1. ВО МГЛЕ', 'ГЛАВА 2. ЗЕМЛИ БАРОВИИ', 'ГЛАВА 3. ДЕРЕВНЯ БАРОВИЯ', 'ГЛАВА 4. ЗАМОК РЕЙВЕНЛОФТ', 'ГЛАВА 5. ГОРОД ВАЛЛАКЕ', 'ГЛАВА 6. СТАРАЯ КОСТЕМОЛКА', 'ГЛАВА 7. АРГИНОВОСТХОЛТ', 'ГЛАВА 8. ДЕРЕВНЯ КРЕЦК', 'ГЛАВА 9. ПЕРЕВАЛ ЦОЛЕНКА', 'ГЛАВА 10. РУИНЫ БЕРЕЗА', 'ГЛАВА 11. БАШНЯ ВАН РИХТЕНА', 'ГЛАВА 12. ВОЛШЕБНИК СТРАНЫ ВИН', 'ГЛАВА 13. ЯНТАРНЫЙ ХРАМ', 'ГЛАВА 14. ХОЛМ МИНУВШИХ ДНЕЙ', 'ГЛАВА 15. ЛОГОВО ОБОРОТНЕЙ', 'ПРИЛОЖЕНИЕ Г. ЧУДОВИЩА И ПМ'],

	/** декорации вёрстки: кляксы, карты-виньетки в углах страниц, рамки блоков параметров, фоны */
	dropImages: [
		'/пятна/',
		'/splash/',
		'/колода фон/',
		'common/statblock',
		'common/cover-frame',
		'blockquote-wrap',
		'layout/corner',
		"volo's guide",
		'strad/circle.ai',
		'strad/arts/border.png',
		'strad/arts/card-reading',
		'strad/background.jpg',
		'strad/z7diaqi',
	],

	/** Бедренная кость и посох по числам не различаются: сопоставляем руками */
	itemIds: {'Бедренная кость святой Марковии': 'saint-markovia-s-thighbone', 'Посох Галтиаса': 'gulthias-staff'},

	chapters: [
		{order: 1, from: 4, to: 4, label: 'Предисловие', title: 'Возвращение в Рейвенлофт'},
		{order: 2, from: 5, to: 8, label: null, title: 'Введение'},
		{order: 3, from: 9, to: 22, label: 'Глава 1', title: 'Во мгле'},
		{order: 4, from: 23, to: 40, label: 'Глава 2', title: 'Земли Баровии'},
		{order: 5, from: 41, to: 48, label: 'Глава 3', title: 'Деревня Баровия'},
		{order: 6, from: 49, to: 94, label: 'Глава 4', title: 'Замок Рейвенлофт'},
		{order: 7, from: 95, to: 124, label: 'Глава 5', title: 'Город Валлаке'},
		{order: 8, from: 125, to: 128, label: 'Глава 6', title: 'Старая Костемолка'},
		{order: 9, from: 129, to: 142, label: 'Глава 7', title: 'Аргиновостхолт'},
		{order: 10, from: 143, to: 156, label: 'Глава 8', title: 'Деревня Крецк'},
		{order: 11, from: 157, to: 160, label: 'Глава 9', title: 'Перевал Цоленка'},
		{order: 12, from: 161, to: 166, label: 'Глава 10', title: 'Руины Береза'},
		{order: 13, from: 167, to: 172, label: 'Глава 11', title: 'Башня ван Рихтена'},
		{order: 14, from: 173, to: 180, label: 'Глава 12', title: 'Волшебник страны Вин'},
		{order: 15, from: 181, to: 196, label: 'Глава 13', title: 'Янтарный храм'},
		{order: 16, from: 197, to: 200, label: 'Глава 14', title: 'Холм Минувших Дней'},
		{order: 17, from: 201, to: 206, label: 'Глава 15', title: 'Логово оборотней'},
		{order: 18, from: 207, to: 208, label: null, title: 'Эпилог'},
		{order: 19, from: 209, to: 210, label: 'Приложение А', title: 'Варианты персонажей'},
		{order: 20, from: 211, to: 220, label: 'Приложение Б', title: 'Дом ужаса'},
		{order: 21, from: 221, to: 224, label: 'Приложение В', title: 'Сокровища'},
		{order: 22, from: 225, to: 242, label: 'Приложение Г', title: 'Чудовища и ПМ'},
		{order: 23, from: 243, to: 250, label: 'Приложение Д', title: 'Колода тарокка'},
		{order: 24, from: 251, to: 256, label: 'Приложение Е', title: 'Памятки'},
		{order: 25, from: 2, to: 2, label: null, title: 'Выходные данные', toc: false},
	],
};
