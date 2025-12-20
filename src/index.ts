import 'reflect-metadata';
import * as express from 'express';
import {Container} from 'typedi';
import {buildSchema} from 'type-graphql';
import {useContainer} from 'typeorm';
import {ApolloServer} from 'apollo-server-express';
import {ClassResolver} from './resolvers/ClassResolver';
import {FeaturesResolver} from './resolvers/FeaturesResolver';
import {SpellResolver} from './resolvers/SpellResolver';
import {SpecieResolver} from './resolvers/SpecieResolver';
import {SubClassResolver} from './resolvers/SubClassResolver';
import {BackgroundResolver} from './resolvers/BackgroundResolver';
import {FeatResolver} from './resolvers/FeatResolver';
import {MonsterResolver} from './resolvers/MonsterResolver';
import {UserResolver} from './resolvers/UserResolver';
import * as session from 'express-session';
import * as fileStore from 'session-file-store';
import {authChecker} from './lib/auth-checker';
import createResolverContext from './lib/createResolverContext';
import {ItemResolver} from './resolvers/ItemResolver';
const FileStore = fileStore(session);
import {config} from 'dotenv';
config();
import {AppDataSource} from './data-source';
import {CharacterResolver} from './resolvers/CharacterResolver';
import {LanguageResolver} from './resolvers/LanguageResolver';
import {MonsterTraitResolver} from './resolvers/MonsterTraitResolver';
import {GlossaryResolver} from './resolvers/GlossaryResolver';

const PORT = process.env.SERVER_PORT || 4000;

useContainer(Container);

AppDataSource.initialize()
	.then(async () => {
		const schema = await buildSchema({
			resolvers: [
				ClassResolver,
				SubClassResolver,
				FeaturesResolver,
				SpellResolver,
				SpecieResolver,
				BackgroundResolver,
				FeatResolver,
				MonsterResolver,
				UserResolver,
				ItemResolver,
				CharacterResolver,
				LanguageResolver,
				MonsterTraitResolver,
				GlossaryResolver,
			],
			container: Container,
			authChecker,
			validate: false,
			dateScalarMode: 'isoDate',
		});

		const server = new ApolloServer({schema, context: createResolverContext});

		await server.start();
		const app = express();
		app.use(
			session({
				secret: 'dnd5',
				saveUninitialized: true,
				resave: false,
				unset: 'destroy',
				store: new FileStore({path: `../sessions-${PORT}`}),
			}),
		);

		server.applyMiddleware({app, cors: false});

		app.listen(PORT, () => {
			console.log(`Server is running, GraphQL Playground available at http://localhost:${PORT}/graphql`);
		});
	})
	.catch((error) => console.log(error));
