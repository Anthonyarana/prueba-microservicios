// Módulo de salud: expone GET /api/detalle-facturas/salud para la franja de estado del frontend.
import { Module } from '@nestjs/common';
import { SaludController } from './salud.controller.js';

@Module({ controllers: [SaludController] })
export class SaludModule {}
