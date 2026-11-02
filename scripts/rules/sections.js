const fs = require('fs');
const path = require('path');
const {readStories, paragraphText} = require('../book/idml');

const WORK = process.env.RULES_WORK || 'D:/OneDrive/Папка 1 прогон/правила/phb2024';

const CHAPTERS = [
	{file: 'PHB2024-1', chapter: '1', title: 'Игровой процесс'},
	{file: 'PHB2024-2', chapter: '2', title: 'Создание персонажа'},
	{file: 'PHB2024-3', chapter: '3', title: 'Классы'},
	{file: 'PHB2024-4', chapter: '4', title: 'Происхождение персонажа'},
	{file: 'PHB2024-5', chapter: '5', title: 'Черты'},
	{file: 'PHB2024-6', chapter: '6', title: 'Экипировка'},
	{file: 'PHB2024-7', chapter: '7', title: 'Заклинания', stories: ['ua4bf1']},
	{file: 'PHB2024-apend-c', chapter: 'C', title: 'Глоссарий правил'},
];

const HEADINGS = {
	'Headings:Heading 1 (TOC)': 1,
	'Headings:Heading 1': 1,
	'Headings:Heading 2 (TOC)': 2,
	'Headings:Heading 2 (TOC l1)': 2,
	'Headings:Heading 2': 2,
	'Headings:Heading 3 (TOC)': 3,
	'Headings:Heading 3': 3,
};

const SKIP = /^(Artist|Caption|Caption on Background|\$ID\/|TOCs:|Index:|Headings:Chapter|Class Heading|Class Subheading|Footnote)/;
const DIALOG = /^Sidebar:Sidebar Dialog/;

const clean = (text) =>
	text
		.replace(/\u2028/g, ' ')
		.replace(/[\u200b\u00ad\ufeff]/g, '')
		.replace(/\u00a0/g, ' ')
		.replace(/[ \t]+/g, ' ');

function runsMarkdown(runs) {
	let out = '';
	for (const run of runs) {
		const text = clean(run.text);
		const bold = /Bold|Semibold/.test(run.fontStyle || '') || /^Bold/i.test(run.cs || '');
		const italic = /Italic/.test(run.fontStyle || '');
		if (!text.trim() || (!bold && !italic)) {
			out += text;
			continue;
		}
		const [, lead, body, tail] = text.match(/^(\s*)(.*?)(\s*)$/s);
		out += lead + (bold ? `*${body}*` : `_${body}_`) + tail;
	}
	return out
		.replace(/\*(\s*)\*/g, '$1')
		.replace(/_(\s*)_/g, '$1')
		.trim();
}

const plain = (runs) => clean(runs.map((r) => r.text).join('')).trim();

/** «Название. Текст» → врезка в начале абзаца: стиль First Bold делает полужирным всё до первой точки */
function splitLead(text) {
	const match = text.match(/^(\*)?([^.!?*]{1,90}?[.!?])(\*)?\s+(.*)$/s);
	if (!match) return null;
	return {lead: match[2].trim(), rest: match[4].trim()};
}

/** колонка, занятая объединённой ячейкой слева: в разметке сайта это «||» без пробела */
const SPAN = Symbol('span');

function tableMarkdown(table, caption) {
	const rows = new Map();
	for (const cell of table.cells) {
		if (!rows.has(cell.row)) rows.set(cell.row, []);
		const row = rows.get(cell.row);
		row[cell.col] = cell.paragraphs
			.map((p) => runsMarkdown(p.runs))
			.filter(Boolean)
			.join('<br>')
			.replace(/\|/g, '\\|');
		for (let k = 1; k < cell.colSpan; k++) row[cell.col + k] = SPAN;
	}
	const list = [...rows.keys()].sort((a, b) => a - b).map((key) => rows.get(key));
	const width = Math.max(...list.map((row) => row.length));
	const line = (row) =>
		`|${Array.from({length: width}, (_, i) => (row[i] === SPAN ? '' : ` ${(row[i] || '').trim()} `)).join('|')}|`;
	const head = Math.max(1, table.headerRowCount || 1);
	const lines = [
		...list.slice(0, head).map(line),
		`| ${Array.from({length: width}, () => '---').join(' | ')} |`,
		...list.slice(head).map(line),
	];
	return `[table${caption ? ` caption="${caption}"` : ''}]\n${lines.join('\n')}\n[/table]`;
}

/** врезка в вёрстке — таблица 3×3, в которой текст лежит в одной центральной ячейке */
function insetCell(table) {
	const filled = table.cells.filter((cell) => cell.paragraphs.some((p) => plain(p.runs) && plain(p.runs) !== 'w'));
	if (filled.length !== 1 || table.cells.length < 2) return null;
	return filled[0].paragraphs;
}

function paragraphBlocks(paragraphs, context) {
	const blocks = [];
	let caption = null;
	const flushCaption = () => {
		if (caption) blocks.push({type: 'caption', text: caption});
		caption = null;
	};
	for (const paragraph of paragraphs) {
		const style = paragraph.style || '';
		const text = plain(paragraph.runs);
		for (const object of paragraph.objects) {
			if (object.kind === 'table') {
				const inset = insetCell(object.table);
				if (inset) {
					const [head, ...rest] = inset;
					blocks.push({type: 'inset', title: plain(head.runs), blocks: paragraphBlocks(rest, context)});
				} else {
					blocks.push({type: 'table', md: tableMarkdown(object.table, caption)});
					caption = null;
				}
			} else if (object.kind === 'anchored' && object.attrs.ParentStory && context) {
				const child = context.stories.get(object.attrs.ParentStory);
				if (child && !context.used.has(child.self)) {
					context.used.add(child.self);
					const inner = paragraphBlocks(child.paragraphs, context);
					if (caption && inner[0]?.type === 'table' && !inner[0].md.startsWith('[table caption')) {
						inner[0].md = inner[0].md.replace('[table]', `[table caption="${caption}"]`);
						caption = null;
					}
					blocks.push(...inner);
				}
			}
		}
		if (!text || SKIP.test(style)) continue;
		if (DIALOG.test(style)) {
			const [speaker, ...speech] = runsMarkdown(paragraph.runs).split(':');
			blocks.push({type: 'p', kind: 'dialog', lead: speaker.trim(), md: speech.join(':').trim()});
			continue;
		}
		if (style === 'Headings:Table Heading') {
			flushCaption();
			caption = text;
			continue;
		}
		if (HEADINGS[style]) {
			flushCaption();
			blocks.push({type: 'h', level: HEADINGS[style], text});
			continue;
		}
		flushCaption();
		const md = runsMarkdown(paragraph.runs);
		if (/First Bold/.test(style)) {
			const split = splitLead(md);
			blocks.push(split ? {type: 'p', kind: 'lead', lead: split.lead, md: split.rest} : {type: 'p', md});
		} else if (/Indent Inside/.test(style)) {
			const split = splitLead(md);
			const bold = /^\*/.test(md);
			blocks.push(bold && split ? {type: 'p', kind: 'sub', lead: split.lead, md: split.rest} : {type: 'p', kind: 'sub', md});
		} else if (/Order List/.test(style)) {
			blocks.push({type: 'p', kind: 'ol', md});
		} else if (/List/.test(style)) {
			blocks.push({type: 'p', kind: 'li', md});
		} else if (/Formula/.test(style)) {
			blocks.push({type: 'p', kind: 'formula', md});
		} else if (/^Sidebar/.test(style)) {
			blocks.push({type: 'p', kind: 'sidebar', md});
		} else {
			blocks.push({type: 'p', md});
		}
	}
	flushCaption();
	return blocks;
}

function toSections(chapter, blocks) {
	const sections = [];
	const stack = [];
	let current = {chapter: chapter.chapter, path: [], level: 0, title: chapter.title, blocks: []};
	sections.push(current);
	for (const block of blocks) {
		if (block.type === 'h') {
			while (stack.length && stack[stack.length - 1].level >= block.level) stack.pop();
			stack.push({level: block.level, title: block.text});
			current = {
				chapter: chapter.chapter,
				path: stack.map((item) => item.title),
				level: block.level,
				title: block.text,
				blocks: [],
			};
			sections.push(current);
		} else {
			current.blocks.push(block);
		}
	}
	return sections.filter((section) => section.blocks.length || section.level);
}

/** страница каждого текстового фрейма: по положению фрейма на развороте */
function framePages(root) {
	const pages = new Map();
	const dir = path.join(root, 'Spreads');
	for (const file of fs.readdirSync(dir)) {
		const xml = fs.readFileSync(path.join(dir, file), 'utf8');
		const list = [...xml.matchAll(/<Page [^>]*?GeometricBounds="([^"]+)"[^>]*?ItemTransform="([^"]+)"[^>]*?Name="([^"]+)"/g)].map((m) => {
			const [, , , width] = m[1].split(' ').map(Number);
			const tx = Number(m[2].split(' ')[4]);
			return {from: tx, to: tx + width, name: Number(m[3]) || m[3]};
		});
		for (const m of xml.matchAll(/<TextFrame ([^>]*)>([\s\S]*?)<\/TextFrame>/g)) {
			const story = (m[1].match(/ParentStory="([^"]+)"/) || [])[1];
			const transform = (m[1].match(/ItemTransform="([^"]+)"/) || [])[1];
			if (!story || !transform) continue;
			const xs = [...m[2].matchAll(/Anchor="(-?[\d.e-]+) (-?[\d.e-]+)"/g)].map((a) => Number(a[1]));
			const [a, , , , tx] = transform.split(' ').map(Number);
			const center = tx + (a || 1) * (xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0);
			const page = list.find((item) => center >= item.from && center <= item.to) || list[0];
			if (page && !pages.has(story)) pages.set(story, page.name);
		}
	}
	return pages;
}

function readChapter(chapter) {
	const root = path.join(WORK, 'idml', chapter.file);
	const stories = readStories(root);
	const pages = framePages(root);
	const context = {stories, used: new Set()};
	const sizes = [...stories.values()]
		.map((story) => ({story, length: story.paragraphs.map(paragraphText).join('').length}))
		.sort((a, b) => b.length - a.length);
	const main = sizes.filter(({story, length}) => (chapter.stories ? chapter.stories.includes(story.self) : length > 3000));
	for (const {story} of main) context.used.add(story.self);
	const blocks = main.flatMap(({story}) => paragraphBlocks(story.paragraphs, context));
	const sections = toSections(chapter, blocks);
	const floating = [];
	for (const {story} of sizes) {
		if (context.used.has(story.self)) continue;
		const inner = paragraphBlocks(story.paragraphs, context).filter((block) => block.type !== 'caption' || block.text);
		// в главе с отобранными историями (заклинания) остальное — описания заклинаний, из них берутся только врезки
		if (chapter.stories) {
			if (inner.length && inner.every((block) => block.type === 'inset')) {
				floating.push({chapter: chapter.chapter, story: story.self, page: pages.get(story.self) || null, blocks: inner});
			}
			continue;
		}
		{
			const sidebar = inner.length && inner.every((block) => block.kind === 'sidebar' || block.kind === 'li');
			if (!sidebar && !inner.some((block) => block.type === 'inset' || block.type === 'table' || block.type === 'h')) continue;
			if (story.paragraphs.some((p) => /^Statblock/.test(p.style))) continue;
			floating.push({chapter: chapter.chapter, story: story.self, page: pages.get(story.self) || null, blocks: inner});
		}
	}
	return {sections, floating};
}

function readAll() {
	const parts = CHAPTERS.map(readChapter);
	return {sections: parts.flatMap((part) => part.sections), floating: parts.flatMap((part) => part.floating)};
}

module.exports = {readAll, readChapter, CHAPTERS, WORK};

if (require.main === module) {
	const {sections, floating} = readAll();
	fs.writeFileSync(path.join(WORK, 'sections.json'), JSON.stringify(sections, null, '\t'));
	fs.writeFileSync(path.join(WORK, 'floating.json'), JSON.stringify(floating, null, '\t'));
	for (const item of floating) {
		const first = item.blocks.find((block) => block.type !== 'caption') || item.blocks[0];
		const title = first.title || first.text || (first.md || '').slice(0, 60).replace(/\n/g, ' ');
		const caption = item.blocks.find((block) => block.type === 'caption');
		console.error(`float\t${item.chapter}\t${item.page}\t${item.story}\t${first.type}\t${caption ? `${caption.text} / ` : ''}${title}`);
	}
	for (const section of sections) {
		const size = section.blocks.reduce((sum, block) => sum + (block.md || '').length, 0);
		console.log(`${section.chapter}\t${'  '.repeat(Math.max(0, section.level - 1))}${section.title}\t${size}`);
	}
}
