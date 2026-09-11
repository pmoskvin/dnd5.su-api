import 'reflect-metadata';
import {config} from 'dotenv';
config();

import {resolve} from 'path';

import express from 'express';
import session from 'express-session';
import fileStore from 'session-file-store';
import {Container} from 'typedi';
import {useContainer} from 'typeorm';
import {ApolloServer} from '@apollo/server';
import {expressMiddleware} from '@as-integrations/express5';

import createResolverContext from './lib/createResolverContext';
import {Ctx} from './lib/ResolverContext';
import {AppDataSource} from './data-source';
import {createSchema} from './schema';
import {SearchIndex} from './search/search-index';

const FileStore = fileStore(session);

const PORT = Number(process.env.SERVER_PORT) || 4000;
/**
 * Каталог сессий лежит на уровень выше корня проекта: деплой синхронизирует корень через
 * `rsync --delete`, и всё, чего нет в архиве, стирается — внутри корня сессии не пережили бы выкатку.
 */
const SESSIONS_PATH = process.env.SESSIONS_PATH || resolve(process.cwd(), '..', `sessions-${PORT}`);

useContainer(Container);

AppDataSource.initialize()
	.then(async () => {
		const schema = await createSchema();

		const server = new ApolloServer({schema});
		await server.start();

		// индекс поиска строится в фоне: сервер отвечает сразу, первый поиск дождётся индекса
		Container.get(SearchIndex).start();

		const app = express();
		app.use(
			session({
				secret: 'dnd5',
				saveUninitialized: true,
				resave: false,
				unset: 'destroy',
				store: new FileStore({path: SESSIONS_PATH}),
			}),
		);

		// Apollo Server 5 не разбирает тело запроса сам — это делает приложение
		app.use(
			'/graphql',
			express.json(),
			expressMiddleware(server, {context: async (ctx) => createResolverContext(ctx as Ctx)}),
		);

		app.listen(PORT, () => {
			console.log(`Server is running, GraphQL available at http://localhost:${PORT}/graphql`);
		});
	})
	.catch((error) => console.log(error));
