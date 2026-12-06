const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

/**
 * Вычитка распознанного текста: LLM-субагенты читают записи и пишут исправления
 * в <work>/<книга>-proofread.json:
 *
 *   { "monsters": { "<id>": { "title"?, "description"?, "features": { "<i>": { "title"?, "description"? } } } },
 *     "items":    { "<id>": { "title"?, "properties"?, "description"? } } }
 *
 * Запускать после merge/copy-traits/markup-entities — шаг накладывает только
 * перечисленные поля, остальное из merge остаётся.
 *
 *   node scripts/book/proofread.js <книга>
 */

function applyFixes(file, corrections) {
	if (!fs.existsSync(file) || !corrections) return 0;
	const records = JSON.parse(fs.readFileSync(file, 'utf8'));
	let touched = 0;
	for (const record of records) {
		const fix = corrections[record.id];
		if (!fix) continue;
		touched += 1;
		for (const field of ['title', 'properties', 'description']) {
			if (fix[field] !== undefined) record[field] = fix[field];
		}
		// исправление печатной страницы: страница заголовка/блока в русском PDF
		if (fix.page !== undefined) {
			record.page = fix.page;
			if (Array.isArray(record.source)) for (const s of record.source) s.page = fix.page;
		}
		if (fix.features) {
			const remove = [];
			for (const [index, patch] of Object.entries(fix.features)) {
				const feature = record.features[Number(index)];
				// patch.remove — строка блока параметров/обломок, не являющаяся свойством
				if (patch.remove) {
					if (feature) remove.push(Number(index));
					continue;
				}
				// индекс за концом массива — свойство, потерянное парсером на стыке страниц
				if (!feature) {
					record.features.push({type: patch.type || 'Feature', title: patch.title ?? null, description: patch.description ?? null});
					continue;
				}
				if (patch.title !== undefined) feature.title = patch.title;
				if (patch.description !== undefined) feature.description = patch.description;
			}
			if (remove.length) record.features = record.features.filter((_, i) => !remove.includes(i));
		}
	}
	fs.writeFileSync(file, JSON.stringify(records, null, '\t'), 'utf8');
	return touched;
}

function main() {
	const book = ensureDirs(loadBook());
	const file = path.join(book.work, `${book.name}-proofread.json`);
	if (!fs.existsSync(file)) {
		console.log(`нет файла вычитки: ${file}`);
		return;
	}
	const corrections = JSON.parse(fs.readFileSync(file, 'utf8'));
	const monsters = applyFixes(path.join(book.out, 'monsters.json'), corrections.monsters);
	const items = applyFixes(path.join(book.out, 'items.json'), corrections.items);
	console.log(`вычитано: ${monsters} чудовищ, ${items} предметов`);
}

if (require.main === module) main();
