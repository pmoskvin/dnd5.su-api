import 'reflect-metadata';
import {DataSource} from 'typeorm';

import {Article} from './entity/Article';
import {Book} from './entity/Book';
import {Character} from './entity/character/Character';
import {Class} from './entity/class/Class';
import {Feat} from './entity/feat/Feat';
import {Feature} from './entity/feature/Feature';
import {GlossaryItem} from './entity/GlossaryItem';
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
import {Language} from './entity/Language';
import {Monster} from './entity/monster/Monster';
import {MonsterGroup} from './entity/monster/MonsterGroup';
import {MonsterKeyword} from './entity/monster/MonsterKeyword';
import {MonsterLair} from './entity/monster/MonsterLair';
import {MonsterTrait} from './entity/monster/MonsterTrait';
import {Origin} from './entity/origin/Origin';
import {Specie} from './entity/specie/Specie';
import {Spell} from './entity/spell/Spell';
import {SubClass} from './entity/class/SubClass';
import {User} from './entity/User';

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
		Article,
		Book,
		Character,
		Class,
		Feat,
		Feature,
		GlossaryItem,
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
		Language,
		Monster,
		MonsterGroup,
		MonsterKeyword,
		MonsterLair,
		MonsterTrait,
		Origin,
		Specie,
		Spell,
		SubClass,
		User,
	],
	charset: 'utf8mb4_general_ci',
	subscribers: [],
});
