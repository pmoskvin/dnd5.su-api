import {Field, InputType} from 'type-graphql';
import {ClassInput} from './ClassInput';
import {Area, AttackType, DamageType, ImpactType, School} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class SpellInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	materialComponent!: string;

	@Field({nullable: true})
	somaticComponent?: boolean;

	@Field({nullable: true})
	verbalComponent?: boolean;

	@Field({nullable: true})
	hasComponentCost?: boolean;

	@Field({nullable: true})
	castingTime: string;

	@Field({nullable: true})
	level: number;

	@Field(() => School, {nullable: true})
	school: School;

	@Field({nullable: true})
	isRitual: boolean;

	@Field({nullable: true})
	isReaction: boolean;

	@Field({nullable: true})
	isBonusAction: boolean;

	@Field({nullable: true})
	needConcentration: boolean;

	@Field({nullable: true})
	duration: string;

	@Field({nullable: true})
	range: string;

	@Field(() => DamageType, {nullable: true})
	damageType: DamageType;

	@Field(() => String, {nullable: true})
	effectRange: string;

	@Field(() => Area, {nullable: true})
	effectArea: Area;

	@Field(() => AttackType, {nullable: true})
	attackType: AttackType;

	@Field(() => String, {nullable: true})
	savingThrow: string;

	@Field(() => ImpactType, {nullable: true})
	effectType: ImpactType;

	@Field(() => [ClassInput], {nullable: true})
	classes: ClassInput[];
}
