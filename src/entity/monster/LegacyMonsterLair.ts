import {Entity, OneToMany} from 'typeorm';
import {LegacyMonsterTrait} from './LegacyMonsterTrait';
import {LegacyMonster} from './LegacyMonster';
import {MonsterLairBase} from './MonsterLairBase';

@Entity()
export class LegacyMonsterLair extends MonsterLairBase {
	@OneToMany(() => LegacyMonsterTrait, (t) => t.monsterLair, {
		eager: true,
		cascade: true,
	})
	features: LegacyMonsterTrait[];

	@OneToMany(() => LegacyMonster, (t) => t.monsterLair)
	monsters: LegacyMonster[];
}
