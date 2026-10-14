import {Field, InputType, Int} from 'type-graphql';

@InputType()
export class MapLabelInput {
	@Field({nullable: true})
	title?: string;

	@Field({nullable: true})
	originalTitle?: string;

	@Field({nullable: true})
	kind?: string;

	@Field(() => String, {nullable: true})
	marker?: string | null;

	@Field(() => String, {nullable: true})
	wikiArticleId?: string | null;
}

@InputType()
export class MapLabelCreateInput {
	@Field()
	title: string;

	@Field({nullable: true})
	originalTitle?: string;

	@Field()
	kind: string;

	/** Тип значка; если задан, значок ставится в точку метки */
	@Field(() => String, {nullable: true})
	marker?: string | null;

	@Field(() => Int)
	x: number;

	@Field(() => Int)
	y: number;

	/** Размер подписи в пикселях исходного изображения */
	@Field(() => Int, {nullable: true})
	size?: number;

	@Field({nullable: true})
	layer?: string;
}

@InputType()
export class MapLabelGeometryInput {
	@Field(() => Int)
	id: number;

	/** Кольца полигона плоскими списками координат [x1, y1, x2, y2, …]; не передано — полигон не меняется */
	@Field(() => [[Int]], {nullable: true})
	polygon?: number[][];

	/** Точка подписи на исходном изображении; не передано — не меняется */
	@Field(() => Int, {nullable: true})
	x?: number;

	@Field(() => Int, {nullable: true})
	y?: number;

	/** Точка значка на исходном изображении; не передано — не меняется */
	@Field(() => Int, {nullable: true})
	markerX?: number;

	@Field(() => Int, {nullable: true})
	markerY?: number;
}

@InputType()
export class MapPathGeometryInput {
	@Field(() => Int)
	id: number;

	/** Точки линии плоским списком координат [x1, y1, x2, y2, …] */
	@Field(() => [Int])
	points: number[];
}
