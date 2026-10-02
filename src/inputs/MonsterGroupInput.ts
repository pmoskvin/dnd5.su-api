import {Field, InputType} from 'type-graphql';

@InputType()
export class MonsterGroupInput {
	@Field({nullable: true})
	title: string;

	@Field({nullable: true})
	originalTitle: string;

	@Field({nullable: true})
	about: string;

	@Field({nullable: true})
	originalAbout: string;

	@Field({nullable: true})
	description: string;

	@Field({nullable: true})
	originalDescription: string;

	@Field(() => [String], {nullable: true})
	environment: string[];

	@Field(() => [String], {nullable: true})
	treasure: string[];
}
