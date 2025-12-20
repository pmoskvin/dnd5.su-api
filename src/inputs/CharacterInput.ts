import {Field, InputType, Int} from 'type-graphql';
import {
	CharacterAbilitiesInput,
	CharacterClassInput,
	CharacterDeathSavesInput,
	CharacterSavesInput,
	CharacterSkillsInput,
	CharacterSpellInput,
	CharacterSpellSlotInput,
} from '../enums';
import {Any} from '../Any';

@InputType()
export class CharacterInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	userId!: string;

	@Field({nullable: true})
	specieId!: string;

	@Field(() => [CharacterClassInput], {nullable: true})
	classLevels!: CharacterClassInput[];

	@Field({nullable: true})
	featuresDetails?: string;

	@Field(() => [String], {nullable: true})
	featIds!: string[];

	@Field(() => Any, {nullable: true})
	featsDetails?: any;

	@Field({nullable: true})
	backgroundId: string;

	@Field({nullable: true})
	inspiration: boolean;

	@Field(() => Int, {nullable: true})
	xp: number;

	@Field({nullable: true})
	alignment: string;

	@Field(() => CharacterDeathSavesInput, {nullable: true})
	deathSaves: CharacterDeathSavesInput;

	@Field({nullable: true})
	personality: number;
	@Field({nullable: true})
	ideal: number;
	@Field({nullable: true})
	bond: number;
	@Field({nullable: true})
	flaw: number;

	@Field(() => Int, {nullable: true})
	maxHp: number;

	@Field(() => Int, {nullable: true})
	totalHp: number;

	@Field(() => Int, {nullable: true})
	temporaryHp: number;

	@Field(() => CharacterAbilitiesInput, {nullable: true})
	abilities: CharacterAbilitiesInput;

	@Field(() => CharacterSavesInput, {nullable: true})
	saves: CharacterSavesInput;

	@Field(() => CharacterSkillsInput, {nullable: true})
	skills: CharacterSkillsInput;

	@Field(() => [String], {nullable: true})
	languages: string;

	@Field(() => [String], {nullable: true})
	proficiencies: string;

	@Field(() => [CharacterSpellSlotInput], {nullable: true})
	spellSlots: CharacterSpellSlotInput;

	@Field(() => [CharacterSpellInput], {nullable: true})
	cantripIds: CharacterSpellInput;

	@Field(() => [CharacterSpellInput], {nullable: true})
	spellIds: CharacterSpellInput;

	@Field(() => [CharacterSpellInput], {nullable: true})
	preparingSpellIds: CharacterSpellInput;
}
