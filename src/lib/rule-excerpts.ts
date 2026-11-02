import {In} from 'typeorm';
import {Rule} from '../entity/Rule';
import {RuleExcerpt} from '../entity/RuleExcerpt';

export type RuleExcerptRef = {
	ruleId: string;
	/** заголовок раздела (`### Скорость`) или врезной заголовок пункта (`*Скрытность.*`); без него — краткое определение статьи */
	section?: string;
};

const BLOCK_END = /^(\s*[*-]\s|\[(table|inset|img|flex)\b)/;
const INDENT = /\[\/?indent\]/g;
const MASTER_TAG = /\s*\[(masterTag|optionTag) ?\/\]/g;

function headingSection(lines: string[], title: string) {
	const start = lines.findIndex((line) => line.replace(/^#+\s*/, '').replace(MASTER_TAG, '').trim() === title && /^#+\s/.test(line));
	if (start < 0) return null;
	const text: string[] = [];
	for (const line of lines.slice(start + 1)) {
		if (/^#+\s/.test(line) || BLOCK_END.test(line)) break;
		text.push(line);
	}
	return text.join('\n').trim() || null;
}

function leadInSection(lines: string[], title: string) {
	const leadIn = `*${title}.*`;
	const line = lines.find((l) => l.replace(INDENT, '').trimStart().startsWith(leadIn));
	return line ? line.replace(INDENT, '').trim().slice(leadIn.length).trim() : null;
}

function sectionText(description: string, title: string) {
	const lines = description.split('\n');
	return headingSection(lines, title) ?? leadInSection(lines, title);
}

export async function findRuleExcerpts(refs: RuleExcerptRef[]): Promise<RuleExcerpt[]> {
	if (!refs.length) return [];
	const rules = await Rule.find({
		select: ['id', 'title', 'summary', 'description'],
		where: {id: In([...new Set(refs.map((ref) => ref.ruleId))])},
	});
	const byId = new Map(rules.map((rule) => [rule.id, rule]));
	return refs.flatMap(({ruleId, section}) => {
		const rule = byId.get(ruleId);
		if (!rule) return [];
		const text = section ? sectionText(rule.description || '', section) : rule.summary?.trim() || rule.description?.trim();
		return text ? [{ruleId, title: section || rule.title, text}] : [];
	});
}
