const path = require('path');
require('dotenv').config({path: path.join(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

function connect() {
	return mysql.createConnection({
		host: process.env.DB_HOST,
		port: Number(process.env.DB_PORT || 3306),
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4',
	});
}

async function loadData() {
	const db = await connect();
	const [traits] = await db.query(
		'SELECT id, monsterId, monsterLairId, type, actionType, title, description FROM monster_trait ORDER BY monsterId, monsterLairId, type, title',
	);
	const [spellRows] = await db.query('SELECT id, title, props FROM spell');
	await db.end();
	const spells = new Map(spellRows.map((s) => [s.id, {title: s.title, ...(s.props || {})}]));
	return {traits, spells};
}

module.exports = {connect, loadData};
