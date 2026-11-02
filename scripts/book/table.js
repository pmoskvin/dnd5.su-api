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

module.exports = {tableMarkdown};
