import 'reflect-metadata';
import {DataSource} from 'typeorm';

export const AppDataSource = new DataSource({
	type: 'mysql',
	host: 'localhost',
	port: 3306,
	username: 'root',
	password: 'mildseven7',
	database: 'dnd',
	synchronize: true,
	logging: false,
	entities: ['src/entity/*.ts'],
	migrations: ['src/migration/*.ts'],
	charset: 'utf8mb4_general_ci',
	subscribers: [],
});
