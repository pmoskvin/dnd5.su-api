const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');

const PROG_ID = process.env.INDESIGN_PROGID || 'InDesign.Application';
const JAVASCRIPT = 1246973031;

function geometryScript(document, out) {
	return [
		'(function () {',
		'try {',
		`	var doc = app.documents.itemByName(${JSON.stringify(document)});`,
		`	if (!doc.isValid) { return 'ERR: документ не открыт'; }`,
		'	var out = [];',
		'	var stories = doc.stories;',
		"	function num(a){ var r=[]; for (var k=0;k<a.length;k++){ var v=a[k]; r.push(typeof v==='number'?Math.round(v*10)/10:-99999); } return r.join(','); }",
		'	for (var i = 0; i < stories.length; i++) {',
		'		var st = stories[i];',
		'		var starts, base, hoff;',
		'		try { starts = st.paragraphs.everyItem().index; } catch (e) { continue; }',
		'		if (!starts) continue;',
		'		if (!(starts instanceof Array)) starts = [starts];',
		'		if (!starts.length) continue;',
		'		try { base = st.paragraphs.everyItem().baseline; } catch (e6) { base = []; }',
		'		try { hoff = st.paragraphs.everyItem().horizontalOffset; } catch (e7) { hoff = []; }',
		'		if (!(base instanceof Array)) base = [base];',
		'		if (!(hoff instanceof Array)) hoff = [hoff];',
		'		var fr = [];',
		'		try {',
		'			var frames = st.textContainers;',
		'			for (var j = 0; j < frames.length; j++) {',
		"				var f = frames[j], page = '', idx = -1, gb = '';",
		"				try { page = f.parentPage ? String(f.parentPage.name) : ''; } catch (e2) { page = ''; }",
		'				try { idx = f.characters.length ? f.characters[0].index : -1; } catch (e3) { idx = -1; }',
		"				try { gb = num(f.geometricBounds); } catch (e8) { gb = ''; }",
		'				fr.push(\'[\' + idx + \',"\' + page + \'",[\' + gb + \']]\');',
		'			}',
		'		} catch (e5) {}',
		'		out.push(\'{"id":\' + st.id + \',"starts":[\' + starts.join(\',\') + \'],"y":[\' + num(base) + \'],"x":[\' + num(hoff) + \'],"frames":[\' + fr.join(\',\') + \']}\');',
		'	}',
		`	var file = new File(${JSON.stringify(out)});`,
		"	file.encoding = 'UTF-8';",
		"	file.open('w');",
		"	file.write('[' + out.join(',' + String.fromCharCode(10)) + ']');",
		'	file.close();',
		"	return 'stories:' + out.length;",
		"} catch (err) { return 'ERR: ' + err.message + ' @ ' + err.line; }",
		'})();',
	].join('\n');
}

function graphicsScript(document, out) {
	return [
		'(function () {',
		'try {',
		`	var doc = app.documents.itemByName(${JSON.stringify(document)});`,
		`	if (!doc.isValid) { return 'ERR: документ не открыт'; }`,
		'	var out = [];',
		'	var gs = doc.allGraphics;',
		"	function num(a){ var r=[]; for (var k=0;k<a.length;k++){ var v=a[k]; r.push(typeof v==='number'?Math.round(v*10)/10:-99999); } return r.join(','); }",
		"	function esc(s){ s=String(s); return s.split(String.fromCharCode(92)).join('/').split('\"').join(''); }",
		'	for (var i = 0; i < gs.length; i++) {',
		"		var g = gs[i], link = '', page = '', gb = '', pgb = '';",
		"		try { link = g.itemLink ? g.itemLink.filePath : ''; } catch (e1) { link = ''; }",
		"		try { page = g.parentPage ? String(g.parentPage.name) : ''; } catch (e2) { page = ''; }",
		"		try { gb = num(g.geometricBounds); } catch (e3) { gb = ''; }",
		"		try { pgb = num(g.parent.geometricBounds); } catch (e4) { pgb = ''; }",
		'		out.push(\'{"link":"\' + esc(link) + \'","page":"\' + page + \'","gb":[\' + gb + \'],"frame":[\' + pgb + \']}\');',
		'	}',
		`	var file = new File(${JSON.stringify(out)});`,
		"	file.encoding = 'UTF-8';",
		"	file.open('w');",
		"	file.write('[' + out.join(',' + String.fromCharCode(10)) + ']');",
		'	file.close();',
		"	return 'graphics:' + out.length;",
		"} catch (err) { return 'ERR: ' + err.message + ' @ ' + err.line; }",
		'})();',
	].join('\n');
}

function runScript(code, scriptFile) {
	fs.writeFileSync(scriptFile, code, 'utf8');
	const powershell = [
		`$code = [System.IO.File]::ReadAllText(${JSON.stringify(scriptFile)})`,
		`$app = New-Object -ComObject ${PROG_ID}`,
		`$result = $app.DoScript($code, ${JAVASCRIPT})`,
		'Write-Output $result',
	].join('; ');
	const output = execFileSync('powershell', ['-NoProfile', '-Command', powershell], {encoding: 'utf8'});
	const result = output.trim();
	if (result.startsWith('ERR:')) throw new Error(`InDesign: ${result}`);
	return result;
}

function exportLayout(book) {
	const geometry = runScript(geometryScript(book.document, book.geometryFile), path.join(book.work, 'export-geometry.jsx'));
	const graphics = runScript(graphicsScript(book.document, book.graphicsFile), path.join(book.work, 'export-graphics.jsx'));
	return {geometry, graphics};
}

module.exports = {exportLayout};
