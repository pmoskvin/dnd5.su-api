const FEATURES = {
	мультиатака: 'Multiattack',
	'устойчивость к магии': 'Magic Resistance',
	'легендарная устойчивость': 'Legendary Resistance',
	'чувствительность к солнцу': 'Sunlight Sensitivity',
	'чувствительность к свету': 'Light Sensitivity',
	'наследие фей': 'Fey Ancestry',
	'паучьи лапы': 'Spider Climb',
	'паучье лазание': 'Spider Climb',
	избегание: 'Avoidance',
	'проворное бегство': 'Nimble Escape',
	'особое снаряжение': 'Special Equipment',
	'осадное чудовище': 'Siege Monster',
	'ментальная стойкость': 'Mental Fortitude',
	'ментальный взрыв': 'Mental Burst',
	'телепатический узел': 'Telepathic Hub',
	'фантазмные двойники': 'Phantasmal Duplicates',
	'заклинания (псионика)': 'Spellcasting (Psionics)',
	заклинания: 'Spellcasting',
	'врождённое колдовство': 'Innate Spellcasting',
	'амфибия': 'Amphibious',
	'засада': 'Ambusher',
	'коварная атака': 'Sneak Attack',
	'тактика стаи': 'Pack Tactics',
	'ложная смерть': 'False Appearance',
	'бесформенность': 'Amorphous',
	'регенерация': 'Regeneration',
	'неуязвимость к урону': 'Damage Absorption',
	'бестелесное перемещение': 'Incorporeal Movement',
	'превращение': 'Shapechanger',
	'чтение мыслей': 'Detect Thoughts',
};

const VARIANT_BRACKETS = new RegExp('[(][^)]*[)]', 'g');

const METAMAGIC = {
	быстрый: 'Quickened',
	дальний: 'Distant',
	длительный: 'Extended',
	мощный: 'Empowered',
	незаметный: 'Subtle',
	осторожный: 'Careful',
	повышенный: 'Heightened',
	'усиленный': 'Empowered',
	'ищущий': 'Seeking',
	'превращённый': 'Transmuted',
};

function englishVariantName(russian) {
	const key = String(russian || '').toLowerCase().replace(VARIANT_BRACKETS, ' ').trim();
	return METAMAGIC[key] || null;
}

function normalize(name) {
	return String(name || '')
		.toLowerCase()
		.replace(/\(.*?\)/g, (match) => match)
		.replace(/\s+/g, ' ')
		.trim();
}

function englishFeatureName(russian) {
	const key = normalize(russian);
	if (FEATURES[key]) return FEATURES[key];
	const withoutBrackets = key.replace(/\s*\(.*?\)\s*/g, '').trim();
	return FEATURES[withoutBrackets] || null;
}

module.exports = {englishFeatureName, englishVariantName, FEATURES, METAMAGIC};
