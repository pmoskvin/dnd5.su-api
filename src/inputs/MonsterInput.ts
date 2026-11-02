import {Field, InputType} from 'type-graphql';
import {JsonScalar} from '../JsonScalar';
import SourceInput from './SourceInput';
import {Size} from '../enums';
import {MonsterTraitInput} from './MonsterTraitInput';

@InputType()
export class MonsterInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles!: string[];

	@Field({nullable: true})
	description!: string;

	@Field(() => String, {nullable: true})
	wikiArticleId?: string | null;

	@Field({nullable: true})
	hp: string;

	@Field({nullable: true})
	str: number;

	@Field({nullable: true})
	dex: number;

	@Field({nullable: true})
	con: number;

	@Field({nullable: true})
	int: number;

	@Field({nullable: true})
	wis: number;

	@Field({nullable: true})
	cha: number;

	@Field({nullable: true})
	passive: number;

	@Field({nullable: true})
	cr: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	groupId: string;

	@Field(() => [Size], {nullable: true})
	size: Size[];

	@Field(() => Size, {nullable: true})
	swarmSize: Size;

	@Field(() => JsonScalar, {nullable: true})
	understandLanguages: any;

	@Field(() => JsonScalar, {nullable: true})
	telepathy: any;

	@Field({nullable: true})
	xpLair: number;

	@Field({nullable: true})
	proficiencyNote: string;

	@Field(() => JsonScalar, {nullable: true})
	subType: string[];

	@Field(() => JsonScalar, {nullable: true})
	alignment: string[];

	@Field({nullable: true})
	ac: number;

	@Field(() => JsonScalar, {nullable: true})
	speed: any;

	@Field(() => JsonScalar, {nullable: true})
	skills: any;

	@Field(() => JsonScalar, {nullable: true})
	saves: any;

	@Field(() => JsonScalar, {nullable: true})
	immune: any;

	@Field(() => JsonScalar, {nullable: true})
	conditionImmune: any;

	@Field(() => JsonScalar, {nullable: true})
	resist: any;

	@Field(() => JsonScalar, {nullable: true})
	vulnerable: any;

	@Field(() => JsonScalar, {nullable: true})
	senses: any;

	@Field(() => JsonScalar, {nullable: true})
	languages: any;

	@Field({nullable: true})
	acNote: string;

	@Field(() => JsonScalar, {nullable: true})
	types: string[];

	@Field(() => JsonScalar, {nullable: true})
	gear: any;

	@Field(() => JsonScalar, {nullable: true})
	environment: any;

	@Field(() => JsonScalar, {nullable: true})
	treasure: any;

	@Field({nullable: true})
	initiativeProfBonus: number;

	@Field({nullable: true})
	shortTitle: string;

	@Field({nullable: true})
	legendaryActionsCount: number;

	@Field({nullable: true})
	legendaryActionsLairCount: number;

	@Field(() => [MonsterTraitInput], {nullable: true})
	features: MonsterTraitInput[];
}
