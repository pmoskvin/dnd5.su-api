import {Field, ObjectType} from 'type-graphql';

export type NameRole = 'given' | 'family' | 'nickname';

@ObjectType()
export class NameGroup {
	/** Код группы внутри набора: male, female, child, clan, surname, nickname… Не id: иначе кэш Apollo склеит группы разных наборов */
	@Field()
	code: string;

	/** Подпись группы для человека: «Мужские», «Названия кланов» */
	@Field()
	title: string;

	/** Роль в полном имени: личное имя, фамилия/клан или прозвище */
	@Field(() => String)
	role: NameRole;

	/** Народ внутри набора (у людей — народности): имена разных народов не смешиваются */
	@Field(() => String, {nullable: true})
	people?: string | null;

	/** Фамилия идёт перед личным именем (у шу, драконорождённых) */
	@Field(() => Boolean, {nullable: true})
	familyFirst?: boolean | null;

	/** Что значит текст в скобках после имени: «Значение», «Прозвище», «На всеобщем» */
	@Field(() => String, {nullable: true})
	noteLabel?: string | null;

	/** Готовые имена; пояснение, если есть, идёт в скобках: «Амакиир (Драгоценный Цветок)». Формы по полу разделены «|» */
	@Field(() => [String])
	items: string[];
}
