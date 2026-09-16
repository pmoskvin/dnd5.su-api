import {Entity} from 'typeorm';
import {ItemBase} from './ItemBase';

@Entity()
export class LegacyItem extends ItemBase {}
