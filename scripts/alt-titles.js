const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../.env'), quiet: true});
const mysql = require('mysql2/promise');

/**
 * Альтернативные названия из чужих переводов: по английскому названию ищем русские варианты
 * у соседей и складываем их в `alternativeTitles` — по ним работает поиск на сайте.
 *
 *   node scripts/alt-titles.js monsters --book=PaBTSO           # отчёт и SQL
 *   node scripts/alt-titles.js items --book=PaBTSO --apply      # + записать в базу разработки
 *   node scripts/alt-titles.js spells                           # без --book: весь раздел
 *
 * Списки источников кешируются в `<рабочая папка>/alt-titles`, поэтому повторный прогон
 * ничего не качает. `--refresh` заставляет скачать заново.
 */

const WORK = process.env.ALT_TITLES_DIR || 'D:/OneDrive/Папка 1 прогон/alt-titles';

const MANUAL = require('./alt-titles-manual');
const AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) dnd5.su alt-titles';

/** Разделы наших сущностей: таблица, вид колонки и адреса у каждого источника */
const ENTITIES = {
	monsters: {
		table: 'monster',
		json: true,
		sources: {
			'ttg.club': 'bestiary',
			'5e14.ttg.club': 'bestiary',
			'next.dnd.su': 'bestiary',
			'5e14.dnd.su': 'bestiary',
			'ruleholder.com': 'monsters',
			'dndvault.ru': 'monsters',
		},
	},
	items: {
		table: 'item',
		json: false,
		sources: {
			'5e14.ttg.club': 'items/magic',
			'next.dnd.su': 'items',
			'5e14.dnd.su': 'items',
			'dndvault.ru': 'magic-items',
			'ruleholder.com': ['equipment', 'magic-items'],
		},
	},
	spells: {
		table: 'spell',
		json: true,
		sources: {
			'ttg.club': 'spells',
			'5e14.ttg.club': 'spells',
			'next.dnd.su': 'spells',
			'5e14.dnd.su': 'spells',
			'dndvault.ru': 'spells',
			'ruleholder.com': 'spells',
		},
	},
	feats: {
		table: 'feat',
		json: false,
		sources: {
			'ttg.club': 'feats',
			'5e14.ttg.club': 'feats',
			'next.dnd.su': 'feats',
			'5e14.dnd.su': 'feats',
			'dndvault.ru': 'feats',
			'ruleholder.com': 'feats',
		},
	},
	origins: {
		table: 'origin',
		json: false,
		sources: {
			'dndvault.ru': 'backgrounds',
			'ruleholder.com': 'backgrounds',
		},
	},
	species: {
		table: 'specie',
		json: true,
		sources: {
			'ruleholder.com': 'species',
			'ttg.club': 'races',
			'5e14.ttg.club': 'races',
		},
		alter: 'ALTER TABLE `specie` ADD COLUMN `alternativeTitles` json NULL;',
	},
};

/**
 * Как читается каждый источник:
 *   ttg      — POST /api/v1/<раздел> постранично, ответ [{name:{rus,eng}}]
 *   next     — в html страницы раздела лежит `window.LIST = {"cards":[{title,title_en}]}`
 *   piece    — /piece/<раздел>/index-list/ отдаёт html со списком: data-search='Русское,English,'
 *   vault    — обычные ссылки: <a href="/<раздел>/<id>-<англ-слаг>">Русское название</a>
 */
const READERS = {
	'ttg.club': {kind: 'ttg', origin: 'https://ttg.club'},
	'5e14.ttg.club': {kind: 'ttg', origin: 'https://5e14.ttg.club'},
	'next.dnd.su': {kind: 'next', origin: 'https://next.dnd.su'},
	'5e14.dnd.su': {kind: 'piece', origin: 'https://5e14.dnd.su'},
	'dndvault.ru': {kind: 'vault', origin: 'https://dndvault.ru'},
	'ruleholder.com': {kind: 'ruleholder', origin: 'https://ruleholder.com'},
};

async function get(url, options = {}) {
	const response = await fetch(url, {
		...options,
		headers: {'User-Agent': AGENT, ...(options.headers || {})},
		signal: AbortSignal.timeout(60000),
	});
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return response.text();
}

async function readTtg(origin, section) {
	const out = [];
	for (let page = 0; page < 100; page += 1) {
		const body = JSON.stringify({page, limit: 100, search: {value: '', exact: false}, order: []});
		const text = await get(`${origin}/api/v1/${section}`, {
			method: 'POST',
			headers: {'Content-Type': 'application/json'},
			body,
		});
		const list = JSON.parse(text);
		if (!Array.isArray(list) || !list.length) break;
		for (const item of list) if (item.name) out.push({ru: item.name.rus, en: item.name.eng});
		if (list.length < 100) break;
	}
	return out;
}

async function readNext(origin, section) {
	const html = await get(`${origin}/${section}/`);
	const found = html.match(/window\.LIST = (\{.*?\});<\/script>/s);
	if (!found) throw new Error(`на ${origin}/${section}/ нет window.LIST`);
	return JSON.parse(found[1]).cards.map((card) => ({ru: card.title, en: card.title_en}));
}

async function readPiece(origin, section) {
	const html = await get(`${origin}/piece/${section}/index-list/`);
	return [...html.matchAll(/data-search='([^']*)'/g)]
		.map((match) => match[1].split(',').map((part) => part.trim()))
		.filter((parts) => parts.length >= 2)
		.map((parts) => ({ru: parts[0], en: parts[1]}));
}

const SLUG_WORDS = /[^a-z0-9]+/g;

/**
 * У чудовищ dndvault нет страницы списка (/monsters — 404), но /monsters/<N> переадресует на запись:
 * перебираем номера подряд, пока не встретится 5 пропусков; названия — из <title>«Русское (English) | DnD Vault».
 */
async function readVaultById(origin, section) {
	const out = [];
	for (let id = 1, misses = 0; misses < 5 && id < 5000; id += 1) {
		let html;
		try {
			html = await get(`${origin}/${section}/${id}`);
		} catch {
			misses += 1;
			continue;
		}
		misses = 0;
		const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
		const match = title.replace(/\s*\|\s*DnD Vault\s*$/, '').match(/^(.+?)\s*\(([^()]+)\)\s*$/);
		if (match) out.push({ru: match[1].trim(), en: match[2].trim()});
	}
	return out;
}

async function readVault(origin, section) {
	if (section === 'monsters') return readVaultById(origin, section);
	const html = await get(`${origin}/${section}`);
	const pattern = new RegExp(`href="/${section}/[0-9]+-([a-z0-9-]+)"[^>]*>([\\s\\S]*?)</a>`, 'g');
	return [...html.matchAll(pattern)]
		.map((match) => ({
			ru: match[2]
				.replace(/<[^>]+>/g, ' ')
				.replace(/\s*\([A-Za-z0-9]{2,8}\)\s*$/, '')
				.replace(/\s+/g, ' ')
				.trim(),
			en: match[1].replace(/-/g, ' '),
		}))
		.filter((item) => item.ru.length >= 2 && item.ru.length <= 80);
}

/**
 * ruleholder.com — серверный html, ~100 записей на страницу, пагинация `?page=N`.
 * Карточки (backgrounds/species/spells/equipment/magic-items): <h3>рус.</h3> + <p>English</p>.
 * Компактные строки (monsters/feats): русское в последнем видимом <span>, английского
 * в карточке нет, но он есть в сериализованном JSON страницы: `"slug":"x","name":"рус.",…,
 * "originalName":"Eng"` — берём оттуда (по слагу, между соседними "slug"). Если записи
 * в JSON нет, остаётся слаг из href. У книжных сущностей слаг имеет префикс источника
 * (`hof-`, `ddb-`, `ddb-drops-` …): отрезанные варианты кладём в приставочный индекс,
 * который подмешивается только для ключей, отсутствующих в основном словаре.
 */
async function readRuleholder(origin, section) {
	const out = [];
	const links = new RegExp(`<a[^>]*href="/${section}/([a-z0-9-]+)"[^>]*>([\\s\\S]*?)</a>`, 'g');
	for (let page = 1; page <= 40; page += 1) {
		const html = await get(`${origin}/${section}?page=${page}`);
		const found = [...html.matchAll(links)];
		if (!found.length) break;

		// сериализованный JSON: слаг → {name, originalName}
		const unq = html.replace(/\\"/g, '"');
		const slugHits = [...unq.matchAll(/"slug":"([a-z0-9-]+)"/g)];
		const embedded = new Map();
		for (let i = 0; i < slugHits.length; i++) {
			const region = unq.slice(slugHits[i].index, slugHits[i + 1]?.index);
			const name = region.match(/"name":"([^"]+)"/)?.[1];
			const en = region.match(/"originalName":"([^"]+)"/)?.[1];
			if (name || en) embedded.set(slugHits[i][1], {name, en});
		}

		for (const match of found) {
			const inner = match[2];
			const h3 = inner.match(/<h3[^>]*>([^<]+)/);
			const p = inner.match(/<p[^>]*>([^<]+)</);
			let ru = h3 && h3[1].trim();
			if (!ru) {
				const spans = [...inner.matchAll(/<span([^>]*)>([^<]+)/g)].filter(
					(span) => !/sr-only/.test(span[1]) && /[а-яё]/i.test(span[2]),
				);
				ru = spans.length ? spans[spans.length - 1][2].trim() : null;
			}
			const json = embedded.get(match[1]);
			if (!ru) ru = json?.name;
			if (!ru) continue;
			const en = p
				? p[1]
						.trim()
						.replace(/&#x27;|&apos;/g, "'")
						.replace(/&amp;/g, '&')
				: json?.en;
			if (en) {
				out.push({ru, en});
			} else {
				const slug = match[1];
				out.push({ru, en: slug.replace(/-/g, ' '), slug});
			}
		}
		if (found.length < 90) break;
	}
	return out;
}

async function loadSource(name, section, refresh) {
	fs.mkdirSync(WORK, {recursive: true});
	const file = path.join(WORK, `${name}-${section.replace('/', '-')}.json`);
	if (!refresh && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));

	const reader = READERS[name];
	const read = {ttg: readTtg, next: readNext, piece: readPiece, vault: readVault, ruleholder: readRuleholder}[
		reader.kind
	];
	const list = (await read(reader.origin, section)).filter((item) => item.ru && item.en);
	fs.writeFileSync(file, JSON.stringify(list, null, '\t'), 'utf8');
	console.log(`${name}/${section}: ${list.length} записей`);
	return list;
}

/** английские названия сравниваем без знаков: «Iarno "Glasstaff" Albrek» = iarno glasstaff albrek */
function english(text) {
	return String(text || '')
		.toLowerCase()
		.replace(/\(.*?\)/g, ' ')
		.replace(SLUG_WORDS, ' ')
		.trim();
}

/** русские — без ё, регистра и лишних знаков: так ловим повтор нашего же названия */
function russian(text) {
	return String(text || '')
		.toLowerCase()
		.replace(/ё/g, 'е')
		.replace(/[^а-я0-9]+/g, ' ')
		.trim();
}

function quote(value) {
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function main() {
	const args = process.argv.slice(2);
	const kind = args.find((arg) => !arg.startsWith('--'));
	const entity = ENTITIES[kind];
	if (!entity) throw new Error(`Неизвестный раздел: ${kind}. Есть ${Object.keys(ENTITIES).join(', ')}`);

	const bookArg = args.find((arg) => arg.startsWith('--book='));
	const book = bookArg ? bookArg.slice('--book='.length) : null;
	const refresh = args.includes('--refresh');

	const dictionary = new Map();
	const stripped = new Map();
	for (const [name, sections] of Object.entries(entity.sources)) {
		for (const section of [].concat(sections)) {
			let list = [];
			try {
				list = await loadSource(name, section, refresh);
			} catch (error) {
				console.log(`${name}/${section}: не прочитался — ${error.message}`);
				continue;
			}
			for (const item of list) {
				const key = english(item.en);
				if (!key) continue;
				if (!dictionary.has(key)) dictionary.set(key, new Map());
				dictionary.get(key).set(russian(item.ru), item.ru.trim());
				// слаг с книжным префиксом («hof-lords-alliance-agent», «ddb-drops-mageguard-sphere»)
				// — отдельные запасные ключи: без первого сегмента и без двух первых
				if (item.slug) {
					const parts = item.slug.split('-');
					for (const cut of [1, 2]) {
						if (parts.length <= cut + 1 || parts.slice(0, cut).some((p) => p.length > 6)) continue;
						const skey = english(parts.slice(cut).join(' '));
						if (skey && skey !== key) {
							if (!stripped.has(skey)) stripped.set(skey, new Map());
							stripped.get(skey).set(russian(item.ru), item.ru.trim());
						}
					}
				}
			}
		}
	}
	for (const [key, variants] of stripped) {
		if (dictionary.has(key)) continue;
		dictionary.set(key, variants);
	}
	console.log(`английских названий в словаре: ${dictionary.size}`);

	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});

	const where = book ? 'WHERE source LIKE ?' : '';
	const [rows] = await connection.query(
		`SELECT id, title, originalTitle, alternativeTitles FROM \`${entity.table}\` ${where}`,
		book ? [`%${book}%`] : [],
	);

	const updates = [];
	const missing = [];
	for (const row of rows) {
		const manual = (MANUAL[kind] || {})[row.id] || [];
		const found = dictionary.get(english(row.originalTitle));
		if (!found && !manual.length) {
			missing.push(`${row.title} (${row.originalTitle})`);
			continue;
		}
		// ручные варианты идут туда же: у соседей бывает другое английское название
		const variants = new Map(found || []);
		for (const title of manual) variants.set(russian(title), title);

		const current = Array.isArray(row.alternativeTitles)
			? row.alternativeTitles
			: String(row.alternativeTitles || '')
					.split(',')
					.map((item) => item.trim())
					.filter(Boolean);

		const seen = new Map(current.map((item) => [russian(item), item]));
		seen.set(russian(row.title), row.title);
		const added = [];
		for (const [key, value] of variants) {
			if (seen.has(key)) continue;
			seen.set(key, value);
			added.push(value);
		}
		if (!added.length) continue;

		const titles = [...current, ...added];
		updates.push({id: row.id, title: row.title, added, titles});
	}

	const stamp = new Date().toISOString().slice(0, 10);
	const lines = [
		`-- Альтернативные названия ${kind}${book ? ` из ${book}` : ''} (ttg.club, dnd.su, dndvault.ru, ruleholder.com), ${stamp}`,
		`-- ${entity.table}.alternativeTitles — ${entity.json ? 'JSON-массив' : 'simple-array через запятую'}; updatedAt MySQL обновит сама`,
		...(entity.alter ? ['', `-- если колонки ещё нет, сначала выполнить:`, entity.alter] : []),
		'',
		...updates.map((update) => {
			const value = entity.json ? JSON.stringify(update.titles) : update.titles.join(',');
			return `UPDATE \`${entity.table}\` SET \`alternativeTitles\` = ${quote(value)} WHERE \`id\` = ${quote(update.id)};`;
		}),
	];

	const target = process.env.MIGRATION_DIR || path.dirname(WORK);
	const out = path.join(target, `Альтернативные названия — ${kind}${book ? ` ${book}` : ''} ${stamp}.sql`);
	fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');

	console.log(
		`записей: ${rows.length}, с новыми названиями: ${updates.length}, без пары в источниках: ${missing.length}`,
	);
	for (const update of updates) console.log(`  ${update.title}: ${update.added.join(', ')}`);
	if (missing.length) console.log(`не нашлись: ${missing.join('; ')}`);
	console.log(`SQL: ${out}`);

	if (process.argv.includes('--apply')) {
		if (entity.alter) {
			const [col] = await connection.query(
				`SELECT COUNT(*) c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'alternativeTitles'`,
				[process.env.DB_NAME, entity.table],
			);
			if (!col[0].c) {
				await connection.query(entity.alter);
				console.log(`добавлена колонка ${entity.table}.alternativeTitles`);
			}
		}
		for (const update of updates) {
			const value = entity.json ? JSON.stringify(update.titles) : update.titles.join(',');
			await connection.query(`UPDATE \`${entity.table}\` SET \`alternativeTitles\` = ? WHERE \`id\` = ?`, [
				value,
				update.id,
			]);
		}
		console.log(`записано в базу разработки: ${updates.length}`);
	}

	await connection.end();
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
