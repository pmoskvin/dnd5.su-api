/**
 * Названия, которые по английскому не сходятся: у соседей другое английское название
 * (в Затерянных копях Неззнар — «Nezznar the Black Spider», у нас «Nezznar the Spider»).
 * Ключ — id нашей записи, значения — русские варианты из чужих переводов.
 */
module.exports = {
	monsters: {
		'nezznar-the-spider': ['Неззнар Чёрный Паук'],
		// у соседей «Volothamp «Volo» Geddarm» — угловые кавычки не сводятся с нашим «(Воло)»
		'volothamp-geddarm': ['Волотамп «Воло» Геддарм'],
	},
	items: {},
	spells: {},
	feats: {},
	origins: {},
	species: {
		duergar: ['Дуэргар'],
		lizardfolk: ['Ящеролюд'],
		'sea-elf': ['Морской эльф'],
		'shadar-kai': ['Шадар-кай'],
		eladrin: ['Эладрин'],
		githzerai: ['Гитцерай'],
		githyanki: ['Гитъянки'],
		'deep-gnome': ['Свирфнеблин'],
		'genasi-air': ['Воздушный дженази', 'Дженази'],
		'genasi-earth': ['Земляной дженази', 'Дженази'],
		'genasi-fire': ['Огненный дженази', 'Дженази'],
		'genasi-water': ['Водный дженази', 'Дженази'],
	},
};
