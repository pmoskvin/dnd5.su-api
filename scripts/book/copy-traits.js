const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');

/**
 * У чудовищ-копий без напечатанного в книге блока (Креббиг — «дроу-стрелок»,
 * Найхилюр — «свежеватель разума») merge оставляет features пустыми.
 * Подставляем русские свойства базового чудовища:
 *   1. база напечатана в этой же книге — копия её объединённых свойств;
 *   2. база уже есть в базе данных — её русские свойства оттуда;
 *   3. иначе — английские свойства самой записи, переведённые по пулу
 *      совпавших originalTitle (остаток остаётся на английском).
 *
 *   node scripts/book/copy-traits.js <книга>
 */

async function main() {
	const book = ensureDirs(loadBook());
	const mergedFile = path.join(book.out, 'monsters.json');
	const merged = JSON.parse(fs.readFileSync(mergedFile, 'utf8'));
	const english = JSON.parse(fs.readFileSync(path.join(book.out, 'monsters-en.json'), 'utf8'));
	const byId = new Map(merged.map((m) => [m.id, m]));
	const enById = new Map(english.map((m) => [m.id, m]));

	// базы из БД нужны только для копий, не напечатанных в этой книге
	const traitBases = book.traitBases || {};
	const needDb = [
		...new Set(
			merged
				.map((m) => !m.features.length && (traitBases[m.id] || m.copiedFrom))
				.filter((id) => id && !byId.has(id)),
		),
	];
	const dbTraits = new Map();
	if (needDb.length) {
		require('dotenv').config();
		const mysql = require('mysql2/promise');
		const connection = await mysql.createConnection({
			host: process.env.DB_HOST,
			user: process.env.DB_USERNAME,
			password: process.env.DB_PASSWORD,
			database: process.env.DB_NAME,
			charset: 'utf8mb4_general_ci',
		});
		const [rows] = await connection.query(
			'SELECT monsterId, title, originalTitle, description, originalDescription, type, actionType FROM monster_trait WHERE monsterId IN (?)',
			[needDb],
		);
		await connection.end();
		for (const row of rows) {
			if (!dbTraits.has(row.monsterId)) dbTraits.set(row.monsterId, []);
			dbTraits.get(row.monsterId).push({
				type: row.type,
				title: row.title,
				description: row.description,
				originalTitle: row.originalTitle,
				originalDescription: row.originalDescription,
				actionType: row.actionType,
			});
		}
	}

	for (const monster of merged) {
		if (monster.features.length) continue;
		const source = enById.get(monster.id);
		if (!source) continue;
		const baseId = traitBases[monster.id] || monster.copiedFrom;
		const bookBase = baseId && byId.get(baseId);
		const dbBase = baseId && dbTraits.get(baseId);
		if (bookBase) {
			monster.features = bookBase.features.map((f) => ({...f}));
			console.log(`${monster.id} ← книжная база ${baseId}: ${monster.features.length} свойств`);
		} else if (dbBase) {
			monster.features = dbBase.map((f) => ({...f}));
			console.log(`${monster.id} ← база данных ${baseId}: ${monster.features.length} свойств`);
		} else {
			// базы нет ни в книге, ни в базе — оставляем английские свойства записи:
			// чужой русский текст с именем другого существа хуже честного английского
			monster.features = source.features.map((f) => ({...f, title: null, description: f.originalDescription || null}));
			console.log(`${monster.id} ← английские свойства записи: ${monster.features.length}`);
		}
	}

	fs.writeFileSync(mergedFile, JSON.stringify(merged, null, '\t'), 'utf8');
}

if (require.main === module) main().catch((error) => (console.error(error), (process.exitCode = 1)));
