import 'reflect-metadata';
import {DataSource} from 'typeorm';

import {Book} from './entity/Book';
import {BookChapter} from './entity/BookChapter';
import {Class} from './entity/class/Class';
import {LegacyClass} from './entity/class/LegacyClass';
import {Feat} from './entity/feat/Feat';
import {Feature} from './entity/feature/Feature';
import {GlossaryItem} from './entity/GlossaryItem';
import {WikiArticle} from './entity/WikiArticle';
import {Rule} from './entity/Rule';
import {Bastion} from './entity/Bastion';
import {RandomTable} from './entity/RandomTable';
import {SupernaturalGift} from './entity/SupernaturalGift';
import {AdventureMap} from './entity/map/AdventureMap';
import {AdventureMapImage} from './entity/map/AdventureMapImage';
import {Image} from './entity/image/Image';
import {SubClassImage} from './entity/class/SubClassImage';
import {ClassImage} from './entity/class/ClassImage';
import {SpellImage} from './entity/spell/SpellImage';
import {SpecieImage} from './entity/specie/SpecieImage';
import {OriginImage} from './entity/origin/OriginImage';
import {MonsterImage} from './entity/monster/MonsterImage';
import {ItemImage} from './entity/item/ItemImage';
import {FeatImage} from './entity/feat/FeatImage';
import {Item} from './entity/item/Item';
import {LegacyItem} from './entity/item/LegacyItem';
import {Language} from './entity/Language';
import {LegacyArticle} from './entity/legacy/LegacyArticle';
import {LegacyBackground} from './entity/legacy/LegacyBackground';
import {LegacyClassFeature} from './entity/legacy/LegacyClassFeature';
import {LegacyFeat} from './entity/legacy/LegacyFeat';
import {LegacyRace} from './entity/legacy/LegacyRace';
import {LegacySubClass} from './entity/legacy/LegacySubClass';
import {LegacySubRace} from './entity/legacy/LegacySubRace';
import {Monster} from './entity/monster/Monster';
import {LegacyMonster} from './entity/monster/LegacyMonster';
import {LegacyMonsterDescription} from './entity/monster/LegacyMonsterDescription';
import {LegacyMonsterLair} from './entity/monster/LegacyMonsterLair';
import {LegacyMonsterTrait} from './entity/monster/LegacyMonsterTrait';
import {MonsterGroup} from './entity/monster/MonsterGroup';
import {MonsterLair} from './entity/monster/MonsterLair';
import {MonsterTrait} from './entity/monster/MonsterTrait';
import {Origin} from './entity/origin/Origin';
import {Specie} from './entity/specie/Specie';
import {People} from './entity/people/People';
import {Spell} from './entity/spell/Spell';
import {LegacySpell} from './entity/spell/LegacySpell';
import {SubClass} from './entity/class/SubClass';
import {NameSet} from './entity/name/NameSet';
import {GameMap} from './entity/map/GameMap';
import {MapLabel} from './entity/map/MapLabel';
import {MapPath} from './entity/map/MapPath';
import {MaterialComponent} from './entity/spell/MaterialComponent';

export const AppDataSource = new DataSource({
	type: 'mysql',
	host: process.env.DB_HOST,
	port: 3306,
	username: process.env.DB_USERNAME,
	password: process.env.DB_PASSWORD,
	database: process.env.DB_NAME,
	synchronize: process.env.NODE_ENV !== 'production',
	logging: false,
	// классы перечислены явно: glob по src/entity/*.ts работал только под ts-node,
	// а в сборке исходников рядом нет
	entities: [
		NameSet,
		Book,
		BookChapter,
		Class,
		LegacyClass,
		Feat,
		Feature,
		GlossaryItem,
		WikiArticle,
		Rule,
		Bastion,
		RandomTable,
		SupernaturalGift,
		Image,
		SubClassImage,
		ClassImage,
		FeatImage,
		ItemImage,
		MonsterImage,
		OriginImage,
		SpecieImage,
		SpellImage,
		Item,
		LegacyItem,
		Language,
		LegacyArticle,
		LegacyBackground,
		LegacyClassFeature,
		LegacyFeat,
		LegacyRace,
		LegacySubClass,
		LegacySubRace,
		Monster,
		LegacyMonster,
		LegacyMonsterDescription,
		LegacyMonsterLair,
		LegacyMonsterTrait,
		MonsterGroup,
		MonsterLair,
		MonsterTrait,
		Origin,
		Specie,
		People,
		Spell,
		LegacySpell,
		MaterialComponent,
		SubClass,
		GameMap,
		MapLabel,
		MapPath,
		AdventureMap,
		AdventureMapImage,
	],
	charset: 'utf8mb4_general_ci',
	subscribers: [],
});
