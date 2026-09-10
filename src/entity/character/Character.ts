import {Entity, PrimaryColumn, Column, OneToMany, ManyToMany} from 'typeorm';
import {Field, Int, ObjectType} from 'type-graphql';
import {SubClass} from '../class/SubClass';
import {Spell} from '../spell/Spell';
import {
	CharacterAbilities,
	CharacterClass,
	CharacterDeathSaves,
	CharacterSaves,
	CharacterSkills,
	CharacterSpell,
	CharacterSpellSlot,
} from '../../enums';
import {Any} from '../../Any';
import {Specie} from '../specie/Specie';
import {Class} from '../class/Class';
import {TimestampedEntity} from '../TimestampedEntity';

@Entity()
@ObjectType()
export class Character extends TimestampedEntity {
	@PrimaryColumn()
	@Field()
	id: string;

	@Column()
	@Field()
	userId: string;

	@Column()
	@Field()
	name: string;

	@Column()
	@Field()
	specieId: string;

	@Column({type: 'json'})
	@Field(() => [CharacterClass])
	classLevels: CharacterClass[];

	// Тут настройки выбора фичей. Например: {"feature-name": {"cantrips": ["spell1"], "spellcastingAbility":"Int", "needChoose": true}}
	@Column({type: 'json'})
	@Field(() => Any)
	featuresDetails: any;

	@Column({type: 'json'})
	@Field(() => [String])
	featIds: String[];

	// Тут настройки выбора черт. Например: {"magic-initiate": {"class": "wizard", "cantrips": ["spell1"], "spells": ["spell2"]}}
	@Column({type: 'json'})
	@Field(() => Any)
	featsDetails: any;

	@Column()
	@Field()
	backgroundId: string;

	@Column()
	@Field()
	inspiration: boolean;

	@Column()
	@Field(() => Int)
	xp: number;

	@Column()
	@Field()
	alignment: string;

	@Column({type: 'json'})
	@Field(() => CharacterDeathSaves)
	deathSaves: CharacterDeathSaves;

	@Column({type: 'text'})
	@Field()
	personality: string;
	@Column({type: 'text'})
	@Field()
	ideal: string;
	@Column({type: 'text'})
	@Field()
	bond: string;
	@Column({type: 'text'})
	@Field()
	flaw: string;

	@Column()
	@Field(() => Int)
	maxHp: number;

	@Column()
	@Field(() => Int)
	totalHp: number;

	@Column()
	@Field(() => Int)
	temporaryHp: number;

	@Column({type: 'json'})
	@Field(() => CharacterAbilities)
	abilities: CharacterAbilities;

	@Column({type: 'json'})
	@Field(() => CharacterSaves)
	saves: CharacterSaves;

	@Column({type: 'json'})
	@Field(() => CharacterSkills)
	skills: CharacterSkills;

	// Список языков
	@Column({type: 'json'})
	@Field(() => [String])
	languages: string[];

	// Список умений
	@Column({type: 'json'})
	@Field(() => [String])
	proficiencies: string[];

	@Column({type: 'json'})
	@Field(() => [CharacterSpellSlot])
	spellSlots: CharacterSpellSlot[];

	// Фокусы
	@Column({type: 'json', nullable: true})
	@Field(() => [CharacterSpell], {nullable: true})
	cantripIds: CharacterSpell[];

	// Книга заклинаний
	@Column({type: 'json', nullable: true})
	@Field(() => [CharacterSpell], {nullable: true})
	spellIds: CharacterSpell[];

	// Подготовленные заклинания
	@Column({type: 'json', nullable: true})
	@Field(() => [CharacterSpell], {nullable: true})
	preparingSpellIds: CharacterSpell[];

	@Column({type: 'json'})
	@Field(() => Any)
	equipment: any;

	@Field(() => Specie)
	specie: Specie;

	@Field((type) => [Spell])
	spells: Spell[];

	@Field((type) => [Class])
	classes: Class[];

	@Field(() => [SubClass])
	subClasses: SubClass[];
}
