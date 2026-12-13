// DTO de entrada: define y valida los parámetros de la URL de GET /api/facturas.
// Si un valor no cumple las reglas, ValidationPipe responde 400 con estos mensajes en español.
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** Parámetros de GET /api/facturas. */
export class ListarFacturasQueryDto {
  /** Número de página, desde 1. Por defecto 1. */
  @IsOptional()
  // Los parámetros de la URL llegan como texto: se convierten a número antes de validar.
  @Type(() => Number)
  @IsInt({ message: 'pagina debe ser un número entero' })
  @Min(1, { message: 'pagina debe ser mayor o igual a 1' })
  pagina: number = 1;

  /** Facturas por página, de 1 a 100. Por defecto 20. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'tamano debe ser un número entero' })
  @Min(1, { message: 'tamano debe estar entre 1 y 100' })
  @Max(100, { message: 'tamano debe estar entre 1 y 100' })
  tamano: number = 20;

  /** Se recorta; vacío = sin filtro. */
  @IsOptional()
  // Quita los espacios del principio y del final antes de validar.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'buscar debe ser texto' })
  @MaxLength(100, { message: 'buscar admite como máximo 100 caracteres' })
  buscar?: string;
}
