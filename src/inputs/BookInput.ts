import {Field, InputType} from 'type-graphql';

@InputType()
export class BookInput {
	/** описание книги: markdown для карточки */
	@Field({nullable: true})
	description?: string;

	/** путь обложки от корня dnd2-images; его возвращает загрузка файла */
	@Field({nullable: true})
	cover?: string;
}
