const fs = require('fs');
const path = require('path');
const {XMLParser} = require('fast-xml-parser');

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: '',
	preserveOrder: true,
	trimValues: false,
	processEntities: true,
	// «+1» без этого превращается в число 1: парсер приводит значения тегов к числам
	parseTagValue: false,
});

function styleName(raw) {
	return decodeURIComponent(String(raw || '').replace(/%3a/g, ':'))
		.replace(/^ParagraphStyle\//, '')
		.replace(/^CharacterStyle\//, '');
}

function tagOf(node) {
	return Object.keys(node).find((k) => k !== ':@');
}

function textOf(node, tag) {
	return (node[tag] || []).map((t) => (t['#text'] !== undefined ? String(t['#text']) : '')).join('');
}

function createParagraphCollector() {
	const paragraphs = [];
	let current = null;

	function open(style) {
		current = {style, runs: [], anchors: [], objects: []};
		paragraphs.push(current);
		return current;
	}

	return {
		paragraphs,
		get current() {
			return current;
		},
		ensure(style) {
			if (!current) open(style);
			return current;
		},
		break: () => {
			current = null;
		},
		reset: () => {
			current = null;
		},
	};
}

function parseTable(node) {
	const attrs = node[':@'] || {};
	const cells = [];
	for (const child of node.Table || []) {
		if (tagOf(child) !== 'Cell') continue;
		const a = child[':@'] || {};
		const [col, row] = String(a.Name || '0:0').split(':').map(Number);
		cells.push({
			row,
			col,
			rowSpan: Number(a.RowSpan || 1),
			colSpan: Number(a.ColumnSpan || 1),
			style: styleName(a.AppliedCellStyle || ''),
			paragraphs: parseRanges(child.Cell || []),
		});
	}
	cells.sort((x, y) => x.row - y.row || x.col - y.col);
	return {
		rowCount: Number(attrs.BodyRowCount || 0),
		headerRowCount: Number(attrs.HeaderRowCount || 0),
		colCount: Number(attrs.ColumnCount || 0),
		cells,
	};
}

function parseRanges(nodes) {
	const collector = createParagraphCollector();

	function walkContent(children, paragraphStyle, characterStyle, format) {
		for (const child of children) {
			const tag = tagOf(child);
			const attrs = child[':@'] || {};
			if (tag === 'Content') {
				const text = textOf(child, tag);
				collector.ensure(paragraphStyle).runs.push({text, cs: characterStyle, ...format});
			} else if (tag === 'Br') {
				collector.ensure(paragraphStyle);
				collector.break();
			} else if (tag === 'HyperlinkTextDestination') {
				collector.ensure(paragraphStyle).anchors.push(attrs.Name);
			} else if (tag === 'HyperlinkTextSource') {
				walkContent(child[tag] || [], paragraphStyle, characterStyle, {...format, anchorName: attrs.Name});
			} else if (tag === 'Table') {
				collector.ensure(paragraphStyle).objects.push({kind: 'table', table: parseTable(child)});
			} else if (tag === 'TextFrame' || tag === 'Rectangle' || tag === 'Group' || tag === 'Polygon' || tag === 'Oval') {
				collector.ensure(paragraphStyle).objects.push({kind: 'anchored', tag, attrs});
			} else if (tag === 'ParagraphStyleRange') {
				walkParagraphs([child]);
			}
		}
	}

	function walkParagraphs(ranges) {
		for (const range of ranges) {
			if (tagOf(range) !== 'ParagraphStyleRange') continue;
			const paragraphStyle = styleName((range[':@'] || {}).AppliedParagraphStyle);
			for (const csr of range.ParagraphStyleRange || []) {
				if (tagOf(csr) !== 'CharacterStyleRange') continue;
				const attrs = csr[':@'] || {};
				const format = {};
				if (attrs.FontStyle) format.fontStyle = attrs.FontStyle;
				if (attrs.Position) format.position = attrs.Position;
				const paragraph = collector.ensure(paragraphStyle);
				paragraph.style = paragraphStyle;
				walkContent(csr.CharacterStyleRange || [], paragraphStyle, styleName(attrs.AppliedCharacterStyle || ''), format);
			}
		}
	}

	walkParagraphs(nodes);
	return collector.paragraphs;
}

function parseStory(file) {
	const xml = parser.parse(fs.readFileSync(file, 'utf8'));
	const pkg = xml.find((n) => n['idPkg:Story']);
	if (!pkg) return null;
	const wrapper = pkg['idPkg:Story'].find((n) => n.Story);
	if (!wrapper) return null;
	return {
		self: wrapper[':@'].Self,
		paragraphs: parseRanges(wrapper.Story.filter((n) => n.ParagraphStyleRange)),
	};
}

function readStories(root) {
	const dir = path.join(root, 'Stories');
	const stories = new Map();
	for (const file of fs.readdirSync(dir)) {
		const story = parseStory(path.join(dir, file));
		if (story) stories.set(story.self, story);
	}
	return stories;
}

function readTocPages(root) {
	const pages = new Map();
	const dir = path.join(root, 'Stories');
	for (const file of fs.readdirSync(dir)) {
		const xml = fs.readFileSync(path.join(dir, file), 'utf8');
		for (const m of xml.matchAll(/TextAnchorName="([^"]+)" TocEntryPageNumberString="([^"]*)"/g)) {
			const page = Number(m[2].replace(/&#x9;/gi, '').replace(/[^0-9]/g, ''));
			if (page) pages.set(m[1], page);
		}
	}
	return pages;
}

function paragraphText(paragraph) {
	return paragraph.runs.map((r) => r.text).join('');
}

module.exports = {parseStory, readStories, readTocPages, paragraphText, styleName};
