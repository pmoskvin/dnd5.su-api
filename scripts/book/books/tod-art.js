/**
 * Иллюстрации книги, которые сами не встают по подписи: предметы из приложения и концептуальная
 * галерея. Ключ — id сущности, значения — имена опубликованных файлов без расширения.
 */
module.exports = {
	monsters: {
		// у званий Культа отдельных портретов нет — берём общую иллюстрацию культиста
		dragonfang: ['019-tod-13-02'],
		dragonwing: ['019-tod-13-02'],
		dragonsoul: ['21-023-dragon-cult-rankings-full', '21-022-dragon-cult-rankings-mini'],
		'rath-modar': ['068-tod-e-08c'],
		tiamat: ['rot-cover-4k', '4k-tod-cover-art'],
		'half-dragon': ['014-tod-02-03'],
		ettercap: ['020-tod-04-01'],
		'young-white-dragon': ['007-tod-10-01', '045-tod-08-01', 'dragons-5'],
		'adult-white-dragon': ['007-tod-10-01', '045-tod-08-01', 'dragons-5'],
		'ancient-white-dragon': ['007-tod-10-01', '045-tod-08-01', 'dragons-5'],
		'young-green-dragon': ['011-tod-11-01', 'dragons-3'],
		'adult-green-dragon': ['011-tod-11-01', 'dragons-3'],
		'ancient-green-dragon': ['011-tod-11-01', 'dragons-3'],
		'young-gold-dragon': ['020-tod-14-01'],
		'adult-gold-dragon': ['020-tod-14-01'],
		'ancient-gold-dragon': ['020-tod-14-01'],
		'young-blue-dragon': ['022-tod-15-01', '006-tod-01-01', 'dragons-2'],
		'adult-blue-dragon': ['022-tod-15-01', '006-tod-01-01', 'dragons-2'],
		'ancient-blue-dragon': ['022-tod-15-01', '006-tod-01-01', 'dragons-2'],
		'young-red-dragon': ['dragons-1'],
		'adult-red-dragon': ['dragons-1'],
		'ancient-red-dragon': ['dragons-1'],
		'young-black-dragon': ['dragons-4'],
		'adult-black-dragon': ['dragons-4'],
		'ancient-black-dragon': ['dragons-4'],
	},
	items: {
		'wand-of-winter': ['wand-of-winter-ab930d8a4a585fd7f8d57d5ddeadf0a6'],
		'dragontooth-dagger': ['3efe5ea04fe8ca42694b0d30a4d6217f', '21-020-dragon-cult-dragon-fang-dagger'],
		'mask-of-the-dragon-queen': ['21-049-combined-dragon-masks'],
		'white-dragon-mask': ['075-tod-e-11c'],
		'blue-dragon-mask': ['075-tod-e-11c'],
		'green-dragon-mask': ['075-tod-e-11c'],
		'red-dragon-mask': ['075-tod-e-11c'],
		'black-dragon-mask': ['075-tod-e-11c'],
		draakhorn: ['021-tod-14-02'],
	},
	/** картинки не из вёрстки: лежат в `images` книги под этим именем */
	files: {
		'rot-cover-4k': {path: 'books/tod/rot-cover-4k.webp', title: null, credit: 'Рэймонд Сванлэнд', width: 3840, height: 2160},
	},
};
