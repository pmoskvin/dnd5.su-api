const TYPES = [
	['piercing', /^колющ/i],
	['bludgeoning', /^дробящ/i],
	['slashing', /^(режущ|рубящ)/i],
	['necrotic', /^некротическ/i],
	['psychic', /^психическ/i],
	['radiant', /^лучист/i],
	['acid', /^кислот/i],
	['cold', /^холод/i],
	['fire', /^(огн[её]м|огня|огненн)/i],
	['force', /^сил(ой|ы)$/i],
	['lightning', /^молни/i],
	['thunder', /^(гром|звук)/i],
	['poison', /^(яд(ом|а)?|ядовит\S*)$/i],
];
const typeOf = (word) => (TYPES.find(([, re]) => re.test(word)) || [])[0];

const W = '[А-ЯЁа-яё]+';
const URON = '[Уу]рон(?:а|у|ом)?';
const DT = `\\{@rule damage-types, ([^}]+)\\}`;
const KIND = `(?:${DT} ${URON}|${URON} ${DT}|${DT}|(${W}) (${URON})|(${URON}) (${W}))`;
const DICE = '\\{@dice ([^,}]+)(?:, ([^}]+))?\\}';
const PLAIN = '(\\d+)[ \\u00a0]\\((\\d+d\\d+(?:[ \\u00a0][+\\-−–][ \\u00a0]\\d+)?)\\)';

const ONE = new RegExp(`(?:${DICE}|${PLAIN}) ${KIND}`, 'g');
const EXTRA = new RegExp(`(?:${DICE}|${PLAIN}) ([Дд]ополнительного) ${KIND}`, 'g');
const OR = new RegExp(`(?:${DICE}|${PLAIN}) (${W}) или (${W}) (${URON})`, 'g');
const OR_KIND = new RegExp(`(?:${DICE}|${PLAIN}) ${KIND} или ${KIND}`, 'g');
const BARE = new RegExp(KIND, 'g');

function phrase(text, words) {
	const found = text.split(/\s+/).map(typeOf).filter(Boolean);
	if (found.length !== 1) return null;
	return {type: found[0], words: words(text).replace(/(^|\s)([Рр])убящ/, (_, sp, r) => `${sp}${r === 'Р' ? 'Р' : 'р'}ежущ`)};
}

function kind(m, offset) {
	const [dt1, dt2, dt3, adj, uron1, uron2, noun] = m.slice(offset, offset + 7);
	if (dt1 !== undefined) return phrase(dt1, (t) => `${t} ${m[0].match(new RegExp(`\\} (${URON})`))[1]}`);
	if (dt2 !== undefined) return phrase(dt2, (t) => `${m[0].match(new RegExp(`(${URON}) \\{`))[1]} ${t}`);
	if (dt3 !== undefined) return phrase(dt3, (t) => t);
	if (adj !== undefined) return phrase(adj, (t) => `${t} ${uron1}`);
	return phrase(noun, (t) => `${uron2} ${t}`);
}

const ascii = (f) => f.replace(/ /g, ' ').replace(/[−–]/g, '-');
const head = (m) =>
	m[1] !== undefined ? {formula: m[1], shown: m[2] || m[1]} : {formula: ascii(m[4]), shown: `${m[3]} (${ascii(m[4])})`};
const dice = ({formula, shown}) => `{@dice ${formula}, ${shown}}`;

function damageUnits(text) {
	const units = [];
	const push = (from, to) => from !== to && units.push([from, to]);
	text.replace(OR, (...m) => {
		const [t1, t2] = [typeOf(m[5]), typeOf(m[6])];
		if (t1 && t2) push(m[0], `${dice(head(m))} {@damage ${t1}, ${m[5]}} или {@damage ${t2}, ${m[6]} ${m[7]}}`);
		return m[0];
	});
	text.replace(OR_KIND, (...m) => {
		const a = kind(m, 5);
		const b = kind([m[0].split(' или ')[1], ...m.slice(12)], 1);
		if (a && b) push(m[0], `${dice(head(m))} {@damage ${a.type}, ${a.words}} или {@damage ${b.type}, ${b.words}}`);
		return m[0];
	});
	const taken = units.map(([from]) => from);
	text.replace(ONE, (...m) => {
		if (taken.some((from) => from.startsWith(m[0]))) return m[0];
		const k = kind(m, 5);
		if (k) {
			const {formula, shown} = head(m);
			push(m[0], `{@damage ${k.type}, ${formula}, ${shown}, ${k.words}}`);
		}
		return m[0];
	});
	text.replace(EXTRA, (...m) => {
		const k = kind(m, 6);
		if (k) {
			const {formula, shown} = head(m);
			push(m[0], `{@damage ${k.type}, ${formula}, ${shown}, ${m[5]} ${k.words}}`);
		}
		return m[0];
	});
	const after = units.reduce((acc, [from, to]) => acc.split(from).join(to), text);
	after.replace(BARE, (...m) => {
		if (!m[0].includes('{@rule damage-types,')) return m[0];
		const k = kind(m, 1);
		if (k) units.push([m[0], `{@damage ${k.type}, ${k.words}}`]);
		return m[0];
	});
	return units;
}

function damageMarkup(text) {
	if (!text || !/[Уу]рон/.test(text)) return text;
	return damageUnits(text).reduce((acc, [from, to]) => acc.split(from).join(to), text);
}

module.exports = {damageMarkup, damageUnits};
