import {Field, InputType} from 'type-graphql';
import {ClassFeature} from '../entity/ClassFeature';
import {Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class FeatureInput implements Partial<ClassFeature> {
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

	@Field(() => [String], {nullable: true})
	levels: string[];

	@Field(() => [String], {nullable: true})
	levelTitles: string[];

	@Field({nullable: true})
	classId!: string;

	@Field({nullable: true})
	subClassId: string;

	@Field({nullable: true})
	raceId: string;

	@Field({nullable: true})
	subRaceId: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	order: number;
}
