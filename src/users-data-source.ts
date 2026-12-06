import 'reflect-metadata';
import {DataSource} from 'typeorm';

import {Campaign} from './entity/campaign/Campaign';
import {CampaignTransfer} from './entity/campaign/CampaignTransfer';
import {CombatLog} from './entity/campaign/CombatLog';
import {CombatRequest} from './entity/campaign/CombatRequest';
import {CampaignCompanion} from './entity/campaign/CampaignCompanion';
import {Encounter} from './entity/campaign/Encounter';
import {CharacterSheet} from './entity/character/CharacterSheet';
import {Comment} from './entity/Comment';
import {PasswordReset} from './entity/PasswordReset';
import {User} from './entity/User';
import {UserIdentity} from './entity/UserIdentity';
import {UserPasskey} from './entity/UserPasskey';

const USERS_ENTITIES = [
	User,
	CharacterSheet,
	Campaign,
	CampaignTransfer,
	Encounter,
	CombatLog,
	CombatRequest,
	CampaignCompanion,
	PasswordReset,
	UserIdentity,
	UserPasskey,
	Comment,
];

export const UsersDataSource = new DataSource({
	type: 'mysql',
	host: process.env.USERS_DB_HOST,
	port: 3306,
	username: process.env.USERS_DB_USERNAME,
	password: process.env.USERS_DB_PASSWORD,
	database: process.env.USERS_DB_NAME,
	synchronize: process.env.NODE_ENV !== 'production',
	logging: false,
	entities: USERS_ENTITIES,
	charset: 'utf8mb4_general_ci',
	subscribers: [],
});

// Active Record: без привязки эти классы ходили бы в основную базу
for (const entity of USERS_ENTITIES) entity.useDataSource(UsersDataSource);
