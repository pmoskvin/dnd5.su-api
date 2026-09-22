const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {extract} = require('./unzip');
const {exportLayout} = require('./indesign');

async function download(url, file) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: ${response.status}`);
	fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

async function main() {
	const book = ensureDirs(loadBook());
	const idml = path.join(book.root, book.idml);

	fs.rmSync(book.idmlPath, {recursive: true, force: true});
	extract(idml, book.idmlPath);
	console.log(`IDML распакован: ${book.idmlPath}`);

	const layout = exportLayout(book);
	console.log(`InDesign: ${layout.geometry}, ${layout.graphics}`);

	for (const source of book.englishFiles) {
		await download(source.url, source.name ? source.file : book.englishFile);
		console.log(`английский json: ${source.name ? source.file : book.englishFile}`);
	}
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
