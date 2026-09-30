/**
 * Переносит учётки и листы персонажей из основной базы (DB_NAME) во вторую (USERS_DB_NAME).
 * Базу создаёт, таблицы создаёт через synchronize, строки копирует INSERT IGNORE — повторный запуск безопасен.
 * Из основной базы ничего не удаляет.
 *
 * Запуск: node scripts/users-db-migrate.js
 */
require('ts-node').register({transpileOnly: true});
require('reflect-metadata');
require('dotenv').config();
const mysql = require('mysql2/promise');

const TABLES = ['user', 'character_sheet'];
const q = (name) => `\`${name}\``;

async function main() {
	const source = process.env.DB_NAME;
	const target = process.env.USERS_DB_NAME;
	if (!target || source === target) throw new Error('USERS_DB_NAME не задан или совпадает с DB_NAME');

	const admin = await mysql.createConnection({
		host: process.env.USERS_DB_HOST,
		user: process.env.USERS_DB_USERNAME,
		password: process.env.USERS_DB_PASSWORD,
	});
	await admin.query(`CREATE DATABASE IF NOT EXISTS ${q(target)} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);

	const {UsersDataSource} = require('../src/users-data-source');
	await UsersDataSource.initialize();

	for (const table of TABLES) {
		const [sourceColumns] = await admin.query(
			'SELECT COLUMN_NAME name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
			[source, table],
		);
		const [targetColumns] = await admin.query(
			'SELECT COLUMN_NAME name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
			[target, table],
		);
		if (!sourceColumns.length) {
			console.log(`${table}: в ${source} таблицы нет, пропуск`);
			continue;
		}
		const inSource = new Set(sourceColumns.map((c) => c.name));
		const columns = targetColumns.map((c) => c.name).filter((name) => inSource.has(name));
		const list = columns.map(q).join(', ');
		const [result] = await admin.query(
			`INSERT IGNORE INTO ${q(target)}.${q(table)} (${list}) SELECT ${list} FROM ${q(source)}.${q(table)}`,
		);
		const [[count]] = await admin.query(`SELECT COUNT(*) n FROM ${q(target)}.${q(table)}`);
		console.log(`${table}: скопировано ${result.affectedRows}, всего в ${target}: ${count.n}`);
	}

	await UsersDataSource.destroy();
	await admin.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
