/**
 * Плоский список заголовков главы: по нему строится оглавление, не загружая текст.
 * Считается по готовому содержимому, поэтому переживает правки из настроек книги.
 */
function flattenHeadings(node, out = [], level = 0) {
	if (Array.isArray(node)) {
		node.forEach((n) => flattenHeadings(n, out, level));
		return out;
	}
	if (!node || typeof node !== 'object') return out;
	if (node.name && (node.type === 'section' || node.type === 'entries') && node.id) {
		out.push({id: node.id, name: node.name, page: node.page, level});
	}
	// врезки в оглавление не идут, но ссылаться на них из текста можно
	if (node.name && node.type === 'inset' && node.id) {
		out.push({id: node.id, name: node.name, page: node.page, level, kind: 'inset'});
	}
	if (node.entries) flattenHeadings(node.entries, out, node.name ? level + 1 : level);
	return out;
}

/** у выходных данных и подобных глав оглавления нет: в списке остаётся только сама глава */
function chapterHeadings(chapter, content) {
	if (chapter && chapter.toc === false) return [];
	return flattenHeadings(content && content.entries);
}

module.exports = {flattenHeadings, chapterHeadings};
