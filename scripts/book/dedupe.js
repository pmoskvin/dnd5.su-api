const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function hashOf(buffer) {
	return crypto.createHash('sha1').update(buffer).digest('hex');
}

/**
 * Одна и та же картинка приходит и из вёрстки, и с 5e.tools, и достаётся нескольким сущностям
 * («Летучая мышь» и «Рой летучих мышей»). Поэтому перед записью файл ищется по содержимому:
 * если такой уже лежит, новый не создаётся, а сущность ссылается на найденный.
 */
function folderHashes(dir) {
	const known = new Map();
	if (!fs.existsSync(dir)) return known;
	for (const file of fs.readdirSync(dir)) {
		const full = path.join(dir, file);
		if (!fs.statSync(full).isFile()) continue;
		known.set(hashOf(fs.readFileSync(full)), file);
	}
	return known;
}

function findTwin(known, buffer) {
	return known.get(hashOf(buffer)) || null;
}

function remember(known, buffer, name) {
	known.set(hashOf(buffer), name);
	return name;
}

module.exports = {hashOf, folderHashes, findTwin, remember};
