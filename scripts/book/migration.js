const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

/** порядок важен: сначала сущности, потом связки и главы, где на них ссылаются */
const PARTS = [
	['book.sql', 'запись книги: название, обложка, описание'],
	['monsters.sql', 'чудовища и их свойства'],
	['items.sql', 'предметы'],
	['art.sql', 'иллюстрации книги'],
	['tokens.sql', 'токены чудовищ'],
	['chapters.sql', 'главы книги'],
];

function main() {
	const book = ensureDirs(loadBook());
	const stamp = new Date().toISOString().slice(0, 10);
	const pieces = [`-- ${book.id}: выгрузка для прода, ${stamp}`, '-- Собрано scripts/book/migration.js из файлов out/*.sql', ''];
	const missing = [];

	for (const [file, what] of PARTS) {
		const full = path.join(book.out, file);
		if (!fs.existsSync(full)) {
			missing.push(file);
			continue;
		}
		pieces.push(`-- ${what} (${file})`, fs.readFileSync(full, 'utf8'), '');
	}

	const target = process.env.MIGRATION_DIR || path.dirname(path.dirname(book.work));
	const out = path.join(target, `${book.id} — книга ${stamp}.sql`);
	fs.writeFileSync(out, pieces.join('\n'), 'utf8');

	const size = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
	console.log(`миграция: ${out} (${size} МБ)`);
	if (missing.length) console.log(`не хватает частей — запустите их скрипты: ${missing.join(', ')}`);
}

if (require.main === module) {
	main();
}
