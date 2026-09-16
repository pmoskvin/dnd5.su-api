import {Column, Entity, ManyToOne} from 'typeorm';
import {LegacyMonster} from './LegacyMonster';
import {LegacyMonsterLair} from './LegacyMonsterLair';
import {MonsterTraitBase} from './MonsterTraitBase';

@Entity()
export class LegacyMonsterTrait extends MonsterTraitBase {
	// Порядок из старой книги: в ней действия не сортировались по типу
	@Column({nullable: true})
	order?: number | null;

	@ManyToOne(() => LegacyMonster, (m) => m.traits)
	monster: LegacyMonster;

	@ManyToOne(() => LegacyMonsterLair, (g) => g.features)
	monsterLair: LegacyMonsterLair;
}
