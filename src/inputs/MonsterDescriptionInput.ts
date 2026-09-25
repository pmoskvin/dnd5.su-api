import {Field, InputType} from 'type-graphql';

@InputType()
export class MonsterDescriptionInput {
	@Field({nullable: true})
	description!: string;
}
