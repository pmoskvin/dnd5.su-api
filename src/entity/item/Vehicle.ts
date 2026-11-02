import {Field, Int, ObjectType, registerEnumType} from 'type-graphql';

export enum VehicleTraitType {
	Feature = 'Feature',
	Station = 'Station',
	Reaction = 'Reaction',
}

export enum VehicleCover {
	Half = 'Half',
	ThreeQuarters = 'ThreeQuarters',
	Total = 'Total',
}

registerEnumType(VehicleTraitType, {name: 'VehicleTraitType'});
registerEnumType(VehicleCover, {name: 'VehicleCover'});

@ObjectType()
export class VehicleAbilities {
	@Field(() => Int)
	str: number;

	@Field(() => Int)
	dex: number;

	@Field(() => Int)
	con: number;

	@Field(() => Int)
	int: number;

	@Field(() => Int)
	wis: number;

	@Field(() => Int)
	cha: number;
}

@ObjectType()
export class VehicleTrait {
	// Особенность, боевой пост или ответное действие
	@Field(() => VehicleTraitType)
	type: VehicleTraitType;

	@Field()
	title: string;

	@Field(() => String, {nullable: true})
	originalTitle?: string | null;

	@Field()
	description: string;

	@Field(() => String, {nullable: true})
	originalDescription?: string | null;

	// Сколько членов экипажа требует боевой пост
	@Field(() => Int, {nullable: true})
	crew?: number | null;

	// Укрытие, которое даёт боевой пост
	@Field(() => VehicleCover, {nullable: true})
	cover?: VehicleCover | null;

	// Число одинаковых постов («2 гарпуномёта»): экипаж и укрытие указаны для каждого
	@Field(() => Int, {nullable: true})
	count?: number | null;
}
