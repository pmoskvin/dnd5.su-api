const fs = require('fs');
const path = require('path');

const SHARP_PATH = process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp';
const sharp = require(SHARP_PATH);

const {loadBook, ensureDirs} = require('./config');

/** вытянутая картинка стоит сбоку от текста, широкая — во всю колонку */
const TALL_RATIO = 1.4;
/** доля ширины, по которой сравнивается прозрачность краёв */
const BAND = 0.15;
/** край считается прозрачным, если он заметно светлее противоположного */
const DIFFERENCE = 0.7;
const MIN_GAP = 10;

async function edges(file) {
	const {data, info} = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject: true});
	const band = Math.max(1, Math.round(info.width * BAND));
	const mean = (from, to) => {
		let sum = 0;
		let count = 0;
		for (let y = 0; y < info.height; y += 4) {
			for (let x = from; x < to; x += 2) {
				sum += data[(y * info.width + x) * 4 + 3];
				count += 1;
			}
		}
		return count ? sum / count : 255;
	};
	return {
		width: info.width,
		height: info.height,
		left: mean(0, band),
		right: mean(info.width - band, info.width),
	};
}

/** прозрачный край уходит в текст: картинка с пустым левым краем встаёт справа от колонки */
function sideOf({left, right}) {
	if (Math.abs(left - right) < MIN_GAP) return null;
	if (left < right * DIFFERENCE) return 'right';
	if (right < left * DIFFERENCE) return 'left';
	return null;
}

async function main() {
	const book = ensureDirs(loadBook());
	const files = fs.readdirSync(book.images).filter((file) => file.endsWith('.webp'));
	const sides = {};
	const report = [];

	for (const file of files) {
		const measured = await edges(path.join(book.images, file));
		if (measured.height / measured.width < TALL_RATIO) continue;
		const side = sideOf(measured);
		if (!side) continue;
		sides[file] = side;
		report.push(`${file} — ${side} (лево ${Math.round(measured.left)}, право ${Math.round(measured.right)})`);
	}

	const out = path.join(book.out, 'image-sides.json');
	fs.writeFileSync(out, JSON.stringify(sides, null, '\t'), 'utf8');
	console.log(report.join('\n'));
	console.log(`сторон проставлено: ${Object.keys(sides).length} из ${files.length} картинок`);
	console.log(`результат: ${out}`);
}

if (require.main === module) {
	main().catch((error) => {
		console.error(error.message);
		process.exitCode = 1;
	});
}

module.exports = {edges, sideOf};
