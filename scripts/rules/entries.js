/**
 * Записи книги 5etools (уже переведённые translate-book.js) → разметка сайта.
 * Уровни: прямые разделы статьи — `##`, их разделы — `###`, глубже — врезной заголовок `_*Название.*_`.
 * Блоки параметров (statblock), картинки и галереи сюда не попадают: их собирают отдельно (collectRefs).
 */

const clean = (text) =>
	String(text ?? '')
		.replace(/^#+\s*/, '')
		.replace(/(\d),(\d{3})(?!\d)/g, '$1 $2')
		.replace(/(^|[^А-Яа-яЁё])ОО(?![А-Яа-яЁё])/g, '$1ПО')
		.replace(/очк(ами|ов|и|о) опыта/g, (whole, end) => ({ами: 'пунктами', ов: 'пунктов', и: 'пункты', о: 'пункт'})[end] + ' опыта')
		.replace(/\s+/g, ' ')
		.trim();

const lead = (name) => {
	const title = clean(name).replace(/[.:]$/, '');
	return title ? `_*${title}.*_ ` : '';
};

function cellText(cell) {
	if (cell == null) return '';
	if (typeof cell === 'string' || typeof cell === 'number') return clean(cell);
	if (cell.type === 'cell') {
		if (cell.roll) {
			const {min, max, exact, pad} = cell.roll;
			if (exact != null) return String(pad ? String(exact).padStart(2, '0') : exact);
			const show = (n) => (pad ? String(n).padStart(2, '0') : String(n));
			return min === max ? show(min) : `${show(min)}–${show(max)}`;
		}
		return cellText(cell.entry);
	}
	if (cell.type === 'cellHeader') return cellText(cell.entry);
	if (cell.entry) return cellText(cell.entry);
	if (cell.entries) return cell.entries.map(cellText).join(' ');
	if (cell.items) return cell.items.map(cellText).join('; ');
	return '';
}

/** колонка, занятая объединённой ячейкой слева: в разметке «||» */
const SPAN = '\u0000';

/** строка шапки: ячейка шириной width растягивается на соседние колонки */
function labelRow(row) {
	const cells = [];
	for (const cell of row) {
		cells.push(cellText(cell));
		for (let i = 1; i < ((cell && cell.width) || 1); i++) cells.push(SPAN);
	}
	return cells;
}

function table(node) {
	const labelRows = node.colLabelRows ? node.colLabelRows.map(labelRow) : node.colLabels ? [node.colLabels.map(cellText)] : [];
	const rows = (node.rows || []).map((row) => (row.type === 'row' ? row.row : row).map(cellText));
	const width = Math.max(...labelRows.map((r) => r.length), ...rows.map((r) => r.length), 1);
	const line = (cells) =>
		'|' + Array.from({length: width}, (_, i) => (cells[i] === SPAN ? '' : ` ${(cells[i] ?? '').replace(/\|/g, '/')} `)).join('|') + '|';
	const caption = clean(node.caption);
	const head = labelRows.length ? [...labelRows.map(line), `| ${Array(width).fill('---').join(' | ')} |`] : [];
	const tag = caption ? `[table caption="${caption.replace(/"/g, '«')}"]` : labelRows.length ? '[table]' : '[table headless]';
	const notes = (node.footnotes || []).map((note) => clean(typeof note === 'string' ? note : cellText(note)));
	return [tag, ...head, ...rows.map(line), '[/table]', ...notes].join('\n');
}

function listItem(item) {
	if (typeof item === 'string') return clean(item);
	if (item.type === 'item') {
		// «Ремесло: Магическая фокусировка. Вы поручаете…» — подпись пункта становится врезным заголовком
		const joined = item.joined && clean(item.entry).match(/^([^.:]{2,30}: [^.]{2,80}?)\. (.+)$/);
		if (joined) return `${lead(joined[1])}${joined[2]}`;
		const body = item.entry != null ? clean(item.entry) : (item.entries || []).map((e) => (typeof e === 'string' ? clean(e) : '')).join(' ');
		return `${lead(item.name)}${body}`.trim();
	}
	if (item.type === 'list') return [clean(item.name), ...(item.items || []).map(listItem)].filter(Boolean).join(', ');
	return clean(item.entry || item.name || '');
}

/**
 * depth — уровень раздела внутри статьи: 1 → `##`, 2 → `###`, дальше врезной заголовок.
 * Возвращает массив блоков разметки (абзацев, таблиц), из которых статья склеивается через `\n`.
 */
function render(entries, depth = 1) {
	const out = [];
	let pendingLead = '';
	const push = (text) => {
		if (!text) return;
		if (pendingLead) {
			out.push(pendingLead + text);
			pendingLead = '';
		} else out.push(text);
	};
	for (const entry of [].concat(entries || [])) {
		if (entry == null) continue;
		if (typeof entry === 'string') {
			push(clean(entry));
			continue;
		}
		switch (entry.type) {
			case 'section':
			case 'entries':
			case 'variantInner':
			case 'variantSub': {
				const name = clean(entry.name);
				if (!name) {
					out.push(...render(entry.entries, depth));
					break;
				}
				if (depth <= 2) {
					out.push(`${'#'.repeat(depth + 1)} ${name}`);
					out.push(...render(entry.entries, depth + 1));
				} else {
					const inner = render(entry.entries, depth + 1);
					if (inner.length && !/^(\[|#|\*|\|)/.test(inner[0])) inner[0] = lead(name) + inner[0];
					else inner.unshift(`_*${name.replace(/[.:]$/, '')}.*_`);
					out.push(...inner);
				}
				break;
			}
			case 'inset':
			case 'insetReadaloud': {
				const tag = entry.type === 'insetReadaloud' ? 'read' : 'inset';
				const inner = render(entry.entries, 3);
				out.push([`[${tag}]`, entry.name ? `# ${clean(entry.name)}` : '', ...inner, `[/${tag}]`].filter(Boolean).join('\n'));
				break;
			}
			case 'quote':
				out.push(['[quote]', ...render(entry.entries, 3), entry.by ? `— ${clean(entry.by)}` : '', '[/quote]'].filter(Boolean).join('\n'));
				break;
			case 'list': {
				const items = (entry.items || []).map(listItem).filter(Boolean);
				const numbered = entry.style === 'list-decimal';
				const title = clean(entry.name);
				if (title && !/^\(\d+\)$/.test(title)) out.push(lead(title).trim());
				out.push(items.map((item, i) => (numbered ? `${(entry.start ?? 1) + i}. ${item}` : `* ${item}`)).join('\n'));
				break;
			}
			case 'table':
				out.push(table(entry));
				break;
			case 'tableGroup':
				for (const t of entry.tables || []) out.push(table(t));
				break;
			case 'abilityGeneric':
			case 'abilityDc':
			case 'abilityAttackMod':
				out.push(`[center]${entry.name ? `*${clean(entry.name)}* = ` : ''}${clean(entry.entry || (entry.attributes || []).join(' '))}[/center]`);
				break;
			case 'item':
				push(listItem(entry));
				break;
			case 'image':
				// картинку вставляет сборщик: он скачивает файл и кладёт готовый тег в entry.tag
				if (entry.tag) out.push(entry.tag);
				break;
			case 'gallery':
				for (const image of entry.images || []) if (image.tag) out.push(image.tag);
				break;
			case 'statblock':
			case 'hr':
			case 'none':
			case 'hexColsEven':
			case 'hexRowsEven':
			case 'square':
				break;
			default:
				if (entry.entries) out.push(...render(entry.entries, depth));
				else if (entry.entry) push(clean(entry.entry));
		}
	}
	return out;
}

/** блоки параметров и картинки внутри записей: [{type:'statblock'|'image', ...}] */
function collectRefs(entries, found = []) {
	for (const entry of [].concat(entries || [])) {
		if (!entry || typeof entry !== 'object') continue;
		if (entry.type === 'statblock') found.push({type: 'statblock', tag: entry.tag, name: entry.en || entry.name, source: entry.source});
		if (entry.type === 'image') found.push({type: 'image', path: entry.href?.path, title: entry.title, credit: entry.credit});
		if (entry.type === 'gallery') collectRefs(entry.images, found);
		for (const key of ['entries', 'items', 'images']) if (entry[key]) collectRefs(entry[key], found);
	}
	return found;
}

module.exports = {render, collectRefs, table, clean};
