import {Field, InputType} from 'type-graphql';

@InputType()
export class BookInput {
	/** описание книги: markdown для карточки */
	@Field({nullable: true})
	description?: string;

	/** адрес страницы магазина, где можно купить книгу; пустая строка убирает кнопку «Купить» */
	@Field({nullable: true})
	buyUrl?: string;

	/** путь обложки от корня dnd2-images; его возвращает загрузка файла */
	@Field({nullable: true})
	cover?: string;
}
