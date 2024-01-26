import {Field, InputType} from 'type-graphql';
import {JsonScalar} from '../JsonScalar';
import {FeatureInput} from './FeatureInput';
import {SubRaceInput} from './SubRaceInput';
import {Size, Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class RaceInput {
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

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	featuresDescription!: string;

	@Field(() => JsonScalar, {nullable: true})
	abilities: any;

	@Field({nullable: true})
	speed: number;

	@Field({nullable: true})
	darkvision: number;

	@Field(() => Size, {nullable: true})
	size: Size;

	@Field({nullable: true})
	order: number;

	@Field(() => [FeatureInput], {nullable: true})
	features: FeatureInput[];

	@Field(() => [SubRaceInput], {nullable: true})
	subRaces: SubRaceInput[];

	@Field({nullable: true})
	hasSubRaces: boolean;
}
