const EXTENSION = new RegExp('[.][^.]+' + String.fromCharCode(36));

function fileName(node) {
	const path = node && node.href && node.href.path;
	return path ? path.split('/').pop().replace(EXTENSION, '') : null;
}

/** названные узлы в порядке чтения: по ним сопоставляются русское и английское дерево */
function namedNodes(node, out = []) {
	if (Array.isArray(node)) {
		node.forEach((item) => namedNodes(item, out));
		return out;
	}
	if (!node || typeof node !== 'object') return out;
	if (node.name && (node.type === 'section' || node.type === 'entries')) out.push(node);
	if (node.entries) namedNodes(node.entries, out);
	return out;
}

function align(ruNodes, enNodes) {
	const map = new Map();
	if (!ruNodes.length) return map;
	if (ruNodes.length === enNodes.length) {
		enNodes.forEach((node, index) => map.set(node, ruNodes[index]));
		return map;
	}
	let index = 0;
	for (const node of enNodes) {
		while (index < ruNodes.length - 1 && (ruNodes[index].page || 0) < (node.page || 0)) index += 1;
		map.set(node, ruNodes[index]);
	}
	return map;
}

/** плавающие блоки английского json: где именно стоят картинки и врезки */
function floats(root, type) {
	const found = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		const entries = Array.isArray(node.entries) ? node.entries : [];
		let strings = 0;
		entries.forEach((entry) => {
			if (typeof entry === 'string') {
				strings += 1;
				return;
			}
			if (entry && entry.type === type) found.push({parent: node, block: entry, strings});
		});
		for (const key of Object.keys(node)) walk(node[key]);
	})(root);
	return found;
}

function detach(root, block) {
	let done = false;
	(function walk(node) {
		if (done) return;
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node.entries)) {
			const index = node.entries.indexOf(block);
			if (index >= 0) {
				node.entries.splice(index, 1);
				done = true;
				return;
			}
			node.entries.forEach(walk);
		}
	})(root);
	return done;
}

function insertAfterStrings(parent, block, strings) {
	if (!Array.isArray(parent.entries)) parent.entries = [];
	let seen = 0;
	let position = parent.entries.length;
	for (let index = 0; index < parent.entries.length; index += 1) {
		if (typeof parent.entries[index] === 'string') seen += 1;
		if (seen >= strings) {
			position = index + 1;
			break;
		}
	}
	parent.entries.splice(position, 0, block);
}

/**
 * Картинки и врезки в вёрстке стоят там, где им нашлось место на развороте, поэтому их порядок
 * берём из английского json: он собран по логике текста, а не по месту на странице.
 */
function placeByEnglish(ruRoot, enRoot) {
	if (!ruRoot || !enRoot) return {images: 0, insets: 0};
	const map = align(namedNodes(ruRoot.entries), namedNodes(enRoot.entries));

	const ruImages = new Map();
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'image' && fileName(node)) ruImages.set(fileName(node), node);
		for (const key of Object.keys(node)) walk(node[key]);
	})(ruRoot.entries);

	let images = 0;
	for (const {parent, block, strings} of floats(enRoot.entries, 'image')) {
		const target = map.get(parent) || ruRoot;
		const ruImage = ruImages.get(fileName(block));
		if (!ruImage || !detach(ruRoot, ruImage)) continue;
		insertAfterStrings(target, ruImage, strings);
		images += 1;
	}

	const enInsets = floats(enRoot.entries, 'inset');
	const ruInsets = floats(ruRoot.entries, 'inset').map((item) => item.block);
	let insets = 0;
	if (enInsets.length && enInsets.length === ruInsets.length) {
		enInsets.forEach((item, index) => {
			const ruInset = ruInsets[index];
			const target = map.get(item.parent) || ruRoot;
			if (!detach(ruRoot, ruInset)) return;
			insertAfterStrings(target, ruInset, item.strings);
			insets += 1;
		});
	}

	return {images, insets};
}

module.exports = {placeByEnglish};
