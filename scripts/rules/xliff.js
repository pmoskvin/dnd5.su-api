const fs = require('fs');
const path = require('path');

/** «одинаковый» текст в 5etools и в xliff: кавычки, тире, пробелы и регистр приводятся к одному виду */
function normalize(text) {
	return String(text)
		.replace(/[‘’ʼ`]/g, "'")
		.replace(/[“”«»]/g, '"')
		.replace(/[–—−]/g, '-')
		.replace(/…/g, '...')
		.replace(/[   \s]+/g, ' ')
		.replace(/\s+([,.;:!?)])/g, '$1')
		.trim()
		.toLowerCase();
}

function decode(xml) {
	return xml
		.replace(/<[^>]+>/g, '')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&');
}

/** сегменты перевода одного файла Smartcat по порядку: {id, source, target, file} */
function readXliff(file) {
	const xml = fs.readFileSync(file, 'utf8');
	const units = [];
	for (const m of xml.matchAll(/<trans-unit id="(\d+)"[^>]*>([\s\S]*?)<\/trans-unit>/g)) {
		const source = m[2].match(/<source[^>]*>([\s\S]*?)<\/source>/);
		const target = m[2].match(/<target[^>]*>([\s\S]*?)<\/target>/);
		if (!source) continue;
		units.push({id: +m[1], source: decode(source[1]), target: target ? decode(target[1]) : '', file: path.basename(file)});
	}
	return units;
}

/**
 * Словарь перевода по всем файлам папки: нормализованный английский сегмент → русский.
 * Поиск идёт по началу строки, поэтому сегменты собраны по первым словам.
 */
function translationMemory(units) {
	const bySource = new Map();
	const byHead = new Map();
	let total = 0;
	for (const unit of units) {
		const key = normalize(unit.source).replace(/[_*]/g, '');
		if (!key || !unit.target.trim()) continue;
		total++;
		if (bySource.has(key)) continue;
		bySource.set(key, unit);
		const head = key.slice(0, 12);
		if (!byHead.has(head)) byHead.set(head, []);
		byHead.get(head).push(key);
	}
	for (const list of byHead.values()) list.sort((a, b) => b.length - a.length);
	return {bySource, byHead, total};
}

/** сегменты всех xliff папки */
function xliffUnits(dir, skip = () => false) {
	return fs
		.readdirSync(dir)
		.filter((f) => f.endsWith('.xliff') && !skip(f))
		.flatMap((file) => readXliff(path.join(dir, file)));
}

/**
 * Пары «задание → перевод» агентов: строка английского задания и та же по счёту строка перевода.
 * Строка «Название. Текст» даёт ещё и отдельные пары для названия и текста, строка таблицы — пары ячеек.
 */
function taskUnits(dir) {
	const units = [];
	for (const chapter of fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory())) {
		for (const task of fs.readdirSync(path.join(dir, chapter)).filter((f) => /^задание-\d+\.txt$/.test(f))) {
			const done = path.join(dir, chapter, task.replace(/^задание-(\d+)\.txt$/, '$1.md'));
			if (!fs.existsSync(done)) continue;
			const text = fs.readFileSync(path.join(dir, chapter, task), 'utf8');
			const en = text.slice(text.indexOf('### АНГЛИЙСКИЙ ТЕКСТ')).split('\n').slice(1).filter((l) => l.trim());
			const ru = fs.readFileSync(done, 'utf8').split('\n').filter((l) => l.trim());
			if (en.length !== ru.length) {
				console.warn(`${chapter}/${task}: строк ${en.length} и ${ru.length}, пропущено`);
				continue;
			}
			en.forEach((source, i) => {
				const target = ru[i];
				const file = `${chapter}/${task}`;
				units.push({source, target, file});
				const enCells = source.split('\t');
				const ruCells = target.split('\t');
				if (enCells.length > 1 && enCells.length === ruCells.length) enCells.forEach((cell, j) => units.push({source: cell, target: ruCells[j], file}));
				const enHead = source.match(/^([^.!?]{2,60}[.!?]) (.+)$/);
				const ruHead = target.match(/^([^.!?]{2,70}[.!?]) (.+)$/);
				if (enHead && ruHead) {
					units.push({source: enHead[1], target: ruHead[1], file});
					units.push({source: enHead[1].slice(0, -1), target: ruHead[1].slice(0, -1), file});
					units.push({source: enHead[2], target: ruHead[2], file});
				}
			});
		}
	}
	return units;
}

/**
 * Перевод абзаца: абзац 5etools режется на сегменты xliff жадно, самым длинным подходящим сегментом.
 * Возвращает перевод и долю английского текста, для которой сегмент нашёлся.
 */
function translate(memory, text) {
	const plain = normalize(text).replace(/[_*]/g, '');
	if (!plain) return {text: '', covered: 1, missed: []};
	const out = [];
	const missed = [];
	let pos = 0;
	let covered = 0;
	let gap = '';
	while (pos < plain.length) {
		if (plain[pos] === ' ') {
			pos++;
			continue;
		}
		const candidates = memory.byHead.get(plain.slice(pos, pos + 12)) || [];
		// кусок абзаца берётся только целыми предложениями: иначе короткий сегмент («Combat») встаёт посреди фразы
		const atStart = pos === 0 || /[.!?:]["')]?$/.test(plain.slice(0, pos).trimEnd());
		const hit =
			atStart &&
			candidates.find((key) => plain.startsWith(key, pos) && (pos + key.length === plain.length || /[.!?:]["')]?$/.test(key)));
		if (hit) {
			if (gap.trim()) missed.push(gap.trim());
			gap = '';
			out.push(memory.bySource.get(hit).target.trim());
			covered += hit.length;
			pos += hit.length;
		} else {
			const next = plain.indexOf(' ', pos + 1);
			const end = next < 0 ? plain.length : next;
			gap += plain.slice(pos, end) + ' ';
			out.push(`⟦${plain.slice(pos, end)}⟧`);
			pos = end;
		}
	}
	if (gap.trim()) missed.push(gap.trim());
	return {text: out.join(' ').replace(/⟧ ⟦/g, ' '), covered: Math.min(1, covered / plain.length), missed};
}

module.exports = {normalize, readXliff, xliffUnits, taskUnits, translationMemory, translate};
