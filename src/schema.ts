import {Container} from 'typedi';
import {buildSchema} from 'type-graphql';
import type {GraphQLSchema} from 'graphql';

import {authChecker} from './lib/auth-checker';

import {BookChapterResolver, BookResolver} from './resolvers/BookResolver';
import {ClassResolver} from './resolvers/ClassResolver';
import {FeaturesResolver} from './resolvers/FeaturesResolver';
import {SpellResolver} from './resolvers/SpellResolver';
import {SpecieResolver} from './resolvers/SpecieResolver';
import {MonsterGroupPeopleResolver, PeopleResolver, SpeciePeopleResolver} from './resolvers/PeopleResolver';
import {SubClassResolver} from './resolvers/SubClassResolver';
import {OriginResolver} from './resolvers/OriginResolver';
import {FeatResolver} from './resolvers/FeatResolver';
import {MonsterResolver} from './resolvers/MonsterResolver';
import {UserResolver} from './resolvers/UserResolver';
import {OAuthResolver} from './resolvers/OAuthResolver';
import {PasskeyResolver} from './resolvers/PasskeyResolver';
import {ItemResolver} from './resolvers/ItemResolver';
import {CharacterSheetResolver} from './resolvers/CharacterSheetResolver';
import {CampaignResolver} from './resolvers/CampaignResolver';
import {EncounterResolver} from './resolvers/EncounterResolver';
import {CompanionResolver} from './resolvers/CompanionResolver';
import {CombatResolver} from './resolvers/CombatResolver';
import {LanguageResolver} from './resolvers/LanguageResolver';
import {MonsterTraitResolver} from './resolvers/MonsterTraitResolver';
import {GlossaryResolver} from './resolvers/GlossaryResolver';
import {WikiResolver} from './resolvers/WikiResolver';
import {RuleResolver} from './resolvers/RuleResolver';
import {BastionResolver} from './resolvers/BastionResolver';
import {RandomTableResolver} from './resolvers/RandomTableResolver';
import {SupernaturalGiftResolver} from './resolvers/SupernaturalGiftResolver';
import {AdventureMapResolver} from './resolvers/AdventureMapResolver';
import {SearchResolver} from './resolvers/SearchResolver';
import {DayCardResolver} from './resolvers/DayCardResolver';
import {NameSetResolver} from './resolvers/NameSetResolver';
import {CommentResolver} from './resolvers/CommentResolver';
import {ImageResolver} from './resolvers/ImageResolver';
import {MapResolver} from './resolvers/MapResolver';
import {MaterialComponentResolver} from './resolvers/MaterialComponentResolver';

/** Схема собирается отдельно от сервера — так её можно построить без подключения к базе */
export function createSchema(): Promise<GraphQLSchema> {
	return buildSchema({
		resolvers: [
			BookResolver,
			BookChapterResolver,
			ClassResolver,
			SubClassResolver,
			FeaturesResolver,
			SpellResolver,
			MaterialComponentResolver,
			SpecieResolver,
			PeopleResolver,
			SpeciePeopleResolver,
			MonsterGroupPeopleResolver,
			OriginResolver,
			FeatResolver,
			MonsterResolver,
			UserResolver,
			OAuthResolver,
			PasskeyResolver,
			ItemResolver,
			CharacterSheetResolver,
			CampaignResolver,
			EncounterResolver,
			CombatResolver,
			CompanionResolver,
			LanguageResolver,
			MonsterTraitResolver,
			GlossaryResolver,
			WikiResolver,
			RuleResolver,
			BastionResolver,
			RandomTableResolver,
			SupernaturalGiftResolver,
			AdventureMapResolver,
			SearchResolver,
			DayCardResolver,
			NameSetResolver,
			CommentResolver,
			ImageResolver,
			MapResolver,
		],
		container: Container,
		authChecker,
		validate: false,
	});
}
