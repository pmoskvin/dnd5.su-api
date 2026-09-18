/**
 * Таблица в дереве главы хранится готовой разметкой: markdown уже умеет и выравнивание (`:-:`),
 * и ширины колонок (число дефисов в разделителе), поэтому городить своё представление незачем.
 *
 * Было (формат 5e.tools): {type: 'table', caption, colLabels, rows}
 * Стало:                  {type: 'table', name, entry: '| … |\n| --- |\n| … |'}
 */

function cell(value) {
	return String(value ?? '')
		.replace(/\r?\n+/g, ' ')
		.trim();
}

function line(cells, width) {
	return `| ${Array.from({length: width}, (_, index) => cell(cells[index])).join(' | ')} |`;
}

/** разметка таблицы: заголовок, разделитель и строки. Без заголовка шапка пустая — так велит markdown */
function tableMarkdown(labels, rows) {
	const width = Math.max(labels.length, ...rows.map((row) => row.length), 1);
	const dashes = Array.from({length: width}, () => '---');
	return [line(labels, width), `| ${dashes.join(' | ')} |`, ...rows.map((row) => line(row, width))].join('\n');
}

/** таблица из старого формата: строки и подписи колонок превращаются в разметку */
function toMarkdownTable(node) {
	const rows = (node.rows || []).map((row) => (Array.isArray(row) ? row : [row]));
	const labels = node.colLabels || [];
	const table = {type: 'table', entry: tableMarkdown(labels, rows)};
	if (node.id) table.id = node.id;
	// подпись таблицы — обычное название блока, отдельного поля ей не нужно
	const name = node.name || node.caption;
	if (name) table.name = name;
	if (node.page) table.page = node.page;
	return table;
}

/** таблицы во всём дереве главы переводятся в разметку */
function convertTables(node) {
	if (Array.isArray(node)) return node.map(convertTables);
	if (!node || typeof node !== 'object') return node;
	if (node.type === 'table' && Array.isArray(node.rows)) return toMarkdownTable(node);

	const copy = {};
	for (const key of Object.keys(node)) copy[key] = convertTables(node[key]);
	return copy;
}

module.exports = {tableMarkdown, toMarkdownTable, convertTables};
