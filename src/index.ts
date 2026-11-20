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
import {sheetEventsHandler} from './lib/sheet-events';
import {Ctx} from './lib/ResolverContext';
import {AppDataSource} from './data-source';
import {UsersDataSource} from './users-data-source';
import {createSchema} from './schema';
import {SearchIndex} from './search/search-index';

const FileStore = fileStore(session);

const PORT = Number(process.env.SERVER_PORT) || 4000;
const HOST = process.env.SERVER_HOST || undefined;
/**
 * Каталог сессий лежит на уровень выше корня проекта: деплой синхронизирует корень через
 * `rsync --delete`, и всё, чего нет в архиве, стирается — внутри корня сессии не пережили бы выкатку.
 */
const SESSIONS_PATH = process.env.SESSIONS_PATH || resolve(process.cwd(), '..', `sessions-${PORT}`);

useContainer(Container);

Promise.all([AppDataSource.initialize(), UsersDataSource.initialize()])
	.then(async () => {
		const schema = await createSchema();

		const server = new ApolloServer({schema});
		await server.start();

		// индекс поиска строится в фоне: сервер отвечает сразу, первый поиск дождётся индекса
		Container.get(SearchIndex).start();

		const app = express();
		// за nginx: без этого express не видит https и не ставит secure-куку
		app.set('trust proxy', 1);
		app.use(
			session({
				secret: process.env.SESSION_SECRET || 'dnd5',
				// анонимному посетителю сессия не нужна: иначе Set-Cookie уходит на каждый ответ,
				// а прокси может закешировать такой ответ и раздать чужую куку
				saveUninitialized: false,
				resave: false,
				unset: 'destroy',
				cookie: {
					httpOnly: true,
					sameSite: 'lax',
					// на проде NODE_ENV не задан (иначе выключился бы synchronize), поэтому признак — https в SITE_URL
					secure: process.env.NODE_ENV === 'production' || (process.env.SITE_URL || '').startsWith('https://'),
				},
				store: new FileStore({path: SESSIONS_PATH}),
			}),
		);

		app.get('/graphql/events', sheetEventsHandler);

		// Apollo Server 5 не разбирает тело запроса сам — это делает приложение
		app.use(
			'/graphql',
			express.json({limit: '10mb'}),
			expressMiddleware(server, {context: async (ctx) => createResolverContext(ctx as Ctx)}),
		);

		app.listen(PORT, HOST as string, () => {
			console.log(`Server is running, GraphQL available at http://${HOST || 'localhost'}:${PORT}/graphql`);
		});
	})
	.catch((error) => console.log(error));
