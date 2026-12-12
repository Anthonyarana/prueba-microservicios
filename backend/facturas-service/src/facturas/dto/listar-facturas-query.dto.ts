import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** Parámetros de GET /api/facturas. */
export class ListarFacturasQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pagina debe ser un número entero' })
  @Min(1, { message: 'pagina debe ser mayor o igual a 1' })
  pagina: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'tamano debe ser un número entero' })
  @Min(1, { message: 'tamano debe estar entre 1 y 100' })
  @Max(100, { message: 'tamano debe estar entre 1 y 100' })
  tamano: number = 20;

  /** Se recorta; vacío = sin filtro. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'buscar debe ser texto' })
  @MaxLength(100, { message: 'buscar admite como máximo 100 caracteres' })
  buscar?: string;
}
