/** абзацы раздела в разметке сайта; подряд идущие вложенные абзацы собираются в [indent] */
function renderBlocks(blocks) {
	const lines = [];
	let indent = [];
	const flush = () => {
		if (indent.length) lines.push(`[indent]${indent.join('\n')}[/indent]`);
		indent = [];
	};
	for (const block of blocks) {
		if (block.type === 'p' && block.kind === 'sub') {
			indent.push(block.lead ? `*${block.lead}* ${block.md}` : block.md);
			continue;
		}
		flush();
		if (block.type === 'caption' || block.type === 'h') continue;
		if (block.type === 'table') lines.push(block.md);
		else if (block.type === 'inset') lines.push(`[inset]\n# ${block.title}\n${renderBlocks(block.blocks)}\n[/inset]`);
		else if (block.kind === 'lead') lines.push(`_*${block.lead}*_ ${block.md}`);
		else if (block.kind === 'li') lines.push(`* ${block.md}`);
		else if (block.kind === 'dialog') lines.push(`*${block.lead}:* ${block.md}`);
		else if (block.kind === 'ol') lines.push(`1. ${block.md.replace(/^\d+[.)]\s*/, '')}`);
		else {
			const run = block.md.match(/^\*([^*]{1,90}?[.!?])\s*\*\s*(.*)$/s);
			lines.push(run ? `_*${run[1]}*_ ${run[2]}` : block.md);
		}
	}
	flush();
	return lines.join('\n');
}

const CHAPTER_REFERENCES = [
	[/(?:Глоссарий(?: правил)? содержит определения следующих [^:\n]+:)\s*(?:\[list\][\s\S]*?\[\/list\])?\s*/g, ''],
	[/\s*См\. также (?:главу|главы) \d+(?: и \d+)?\./g, ''],
	[/\s*См\. также приложение [А-Г] \([^)]*\)\./g, ''],
	[/,? и приложение [А-Г] \([^)]*\)/g, ''],
	[/\s*\((?:см\. глоссарий правил|описаны в глоссарии правил)\)/g, ''],
	[/,? как (?:описано|указано|показано) в [^,.)]*?глав[еы] \d+/g, ''],
	[/\s*\((?:как )?(?:описан[аоы]?|подробности) в главе \d+\)/g, ''],
	[/, (?:которые|который|которая|каждое из которых|каждая из которых) (?:подробно )?описан[аоы]? в (?:этом )?глоссарии(?: правил)?/g, ''],
	[/,? описанн\S+ в глоссарии правил/g, ''],
	[/\s*и описана в глоссарии(?: правил)?/g, ''],
	[/ (?:из|в) глоссари[ия] правил(?=[.,])/g, ''],
	[/, (?:которые|который|которая) описан\S* в главе \d+/g, ''],
	[/ из главы \d+/g, ''],
	[/(класса|классов) в главе 3/g, '$1'],
	[/\s*См\. также (?:главу|главы) [^.]*?\)\./g, ''],
	[/,? и (?:главу|главы) \d+(?: и \d+)? \([^)]*\)/g, ''],
	[/,? (?:главу|главы) \d+(?: и \d+)? \([^)]*\)/g, ''],
	[/\s*\((?:см\. )?(?:главу|глава|гл\.) \d+[^)]*\)/g, ''],
	[/\s*См\. также\s*\./g, ''],
];

function dropChapterReferences(text) {
	let out = text;
	for (const [pattern, replace] of CHAPTER_REFERENCES) out = out.replace(pattern, replace);
	return out.replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n');
}

/** одна ссылка на цель: повторные упоминания и ссылки статьи на саму себя — обычный текст */
function onePerTarget(text, selfId) {
	const seen = new Set([`rule:${selfId}`]);
	return text.replace(/\{@([\w-]+) ([\w-]+), ([^}]+)\}/g, (whole, kind, id, title) => {
		const key = `${kind === 'rule' ? 'rule' : kind}:${id}`;
		if (seen.has(key)) return title;
		seen.add(key);
		return whole;
	});
}

function firstParagraph(text) {
	return (
		text
			.split('\n')
			.map((line) => line.trim())
			.find((line) => line && !/^(#|\[|\||\*\s)/.test(line)) || ''
	);
}

module.exports = {renderBlocks, dropChapterReferences, CHAPTER_REFERENCES, onePerTarget, firstParagraph};
