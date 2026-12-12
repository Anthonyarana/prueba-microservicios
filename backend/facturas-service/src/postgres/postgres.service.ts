// Conexión a PostgreSQL (Northwind) con el usuario de solo lectura nw_lector.
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';
import { CONFIGURACION, hostDeUrl, type Configuracion } from '../config/configuracion.js';

// Las columnas `date` llegan como texto YYYY-MM-DD: así la zona horaria no corre el día.
pg.types.setTypeParser(pg.types.builtins.DATE, (valor) => valor);

@Injectable()
export class PostgresService implements OnModuleDestroy {
  private readonly logger = new Logger(PostgresService.name);
  private readonly pool: pg.Pool;
  /** host:puerto, sin credenciales (para /salud). */
  readonly host: string;

  constructor(@Inject(CONFIGURACION) config: Configuracion) {
    this.host = hostDeUrl(config.databaseUrl, 5432);
    this.pool = new pg.Pool({
      connectionString: config.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 3000,
    });
    // Sin este manejador, un error en una conexión inactiva tumbaría el proceso.
    this.pool.on('error', () => this.logger.warn(`Error en una conexión inactiva de PostgreSQL (${this.host})`));
  }

  /** Ejecuta un SELECT parametrizado ($1, $2…) y devuelve las filas. */
  async consultar<T extends pg.QueryResultRow>(sql: string, parametros: unknown[] = []): Promise<T[]> {
    const resultado = await this.pool.query<T>(sql, parametros);
    return resultado.rows;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
