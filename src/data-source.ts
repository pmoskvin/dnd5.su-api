import 'reflect-metadata';
import {DataSource} from 'typeorm';
export const AppDataSource = new DataSource({
	type: 'mysql',
	host: process.env.DB_HOST,
	port: 3306,
	username: process.env.DB_USERNAME,
	password: process.env.DB_PASSWORD,
	database: process.env.DB_NAME,
	synchronize: process.env.NODE_ENV !== 'production',
	logging: false,
	entities: ['src/entity/*.ts'],
	/*migrations: ['src/migration/!*.ts'],*/
	charset: 'utf8mb4_general_ci',
	subscribers: [],
});
