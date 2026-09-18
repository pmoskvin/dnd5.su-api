const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;

function findEndRecord(buffer) {
	for (let i = buffer.length - 22; i >= 0; i--) {
		if (buffer.readUInt32LE(i) === END_SIGNATURE) return i;
	}
	throw new Error('Это не zip-архив');
}

function extract(file, target) {
	const buffer = fs.readFileSync(file);
	const end = findEndRecord(buffer);
	const count = buffer.readUInt16LE(end + 10);
	let offset = buffer.readUInt32LE(end + 16);

	for (let i = 0; i < count; i++) {
		if (buffer.readUInt32LE(offset) !== ENTRY_SIGNATURE) throw new Error('Повреждён каталог архива');
		const method = buffer.readUInt16LE(offset + 10);
		const compressedSize = buffer.readUInt32LE(offset + 20);
		const nameLength = buffer.readUInt16LE(offset + 28);
		const extraLength = buffer.readUInt16LE(offset + 30);
		const commentLength = buffer.readUInt16LE(offset + 32);
		const localOffset = buffer.readUInt32LE(offset + 42);
		const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
		offset += 46 + nameLength + extraLength + commentLength;

		const localNameLength = buffer.readUInt16LE(localOffset + 26);
		const localExtraLength = buffer.readUInt16LE(localOffset + 28);
		const dataStart = localOffset + 30 + localNameLength + localExtraLength;
		const data = buffer.subarray(dataStart, dataStart + compressedSize);
		const content = method === 0 ? data : zlib.inflateRawSync(data);

		const out = path.join(target, name);
		if (name.endsWith('/')) {
			fs.mkdirSync(out, {recursive: true});
			continue;
		}
		fs.mkdirSync(path.dirname(out), {recursive: true});
		fs.writeFileSync(out, content);
	}
}

module.exports = {extract};
