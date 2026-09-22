const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

/** порядок важен: сначала сущности, потом связки и главы, где на них ссылаются */
const PARTS = [
	['book', 'book.sql', 'запись книги: название, обложка, описание', 'книга'],
	['monsters', 'monsters.sql', 'чудовища и их свойства', 'чудовища'],
	['items', 'items.sql', 'предметы', 'предметы'],
	['art', 'art.sql', 'иллюстрации книги', 'иллюстрации'],
	['tokens', 'tokens.sql', 'токены чудовищ', 'токены'],
	['chapters', 'chapters.sql', 'главы книги', 'главы'],
];

/**
 * Вся книга целиком или только её часть — когда на проде правится уже выложенная книга:
 *
 *   node scripts/book/migration.js pabtso --parts=monsters,items,art
 */
function wanted() {
	const argument = process.argv.find((item) => item.startsWith('--parts='));
	if (!argument) return null;
	return argument
		.slice('--parts='.length)
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
}

function listNames(names) {
	if (names.length === 1) return names[0];
	return `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}`;
}

function main() {
	const book = ensureDirs(loadBook());
	const stamp = new Date().toISOString().slice(0, 10);
	const only = wanted();
	const parts = only ? PARTS.filter(([name]) => only.includes(name)) : PARTS;
	const unknown = only ? only.filter((name) => !PARTS.some(([known]) => known === name)) : [];
	if (unknown.length) throw new Error(`Неизвестные части: ${unknown.join(', ')}`);

	const pieces = [`-- ${book.id}: выгрузка для прода, ${stamp}`, '-- Собрано scripts/book/migration.js из файлов out/*.sql', ''];
	const missing = [];

	for (const [, file, what] of parts) {
		const full = path.join(book.out, file);
		if (!fs.existsSync(full)) {
			missing.push(file);
			continue;
		}
		pieces.push(`-- ${what} (${file})`, fs.readFileSync(full, 'utf8'), '');
	}

	const target = process.env.MIGRATION_DIR || path.dirname(path.dirname(book.work));
	const label = only ? listNames(parts.map(([, , , name]) => name)) : 'книга';
	const out = path.join(target, `${book.id} — ${label} ${stamp}.sql`);
	fs.writeFileSync(out, pieces.join('\n'), 'utf8');

	const size = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
	console.log(`миграция: ${out} (${size} МБ)`);
	if (missing.length) console.log(`не хватает частей — запустите их скрипты: ${missing.join(', ')}`);
}

if (require.main === module) {
	main();
}
