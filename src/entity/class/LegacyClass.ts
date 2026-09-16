import {Column, Entity} from 'typeorm';
import {ClassBase} from './ClassBase';

@Entity()
export class LegacyClass extends ClassBase {
	// Владение доспехами и оружием: в книгах 2024 года его заменила таблица подготовки
	@Column({type: 'text', nullable: true})
	proficiencies?: string | null;

	// Таблица уровней в старом виде: объекты с ключами из columns
	@Column({type: 'json', nullable: true})
	levels?: any;

	@Column({nullable: true})
	subClassTitle?: string | null;
}
