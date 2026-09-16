import {Entity, ManyToOne, OneToMany} from 'typeorm';
import {LegacyMonsterTrait} from './LegacyMonsterTrait';
import {LegacyMonsterLair} from './LegacyMonsterLair';
import {MonsterBase} from './MonsterBase';

@Entity()
export class LegacyMonster extends MonsterBase {
	@OneToMany(() => LegacyMonsterTrait, (t) => t.monster)
	traits: LegacyMonsterTrait[];

	@ManyToOne(() => LegacyMonsterLair, (l) => l.monsters)
	monsterLair?: LegacyMonsterLair | null;
}
