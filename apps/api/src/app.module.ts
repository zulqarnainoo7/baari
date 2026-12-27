import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { QueueErrorFilter } from './common/errors.filter.js';
import { ENV, type Env } from './config/env.js';
import { DatabaseService } from './database/database.service.js';
import { DeskController } from './desk/desk.controller.js';
import { LiveService } from './live/live.service.js';
import { AlertsService } from './notify/alerts.service.js';
import { Mailer } from './notify/mailer.js';
import { Push } from './notify/push.js';
import { PatientsController } from './patients/patients.controller.js';
import { QueueStore } from './shops/queue.store.js';
import { ShopsController } from './shops/shops.controller.js';

@Module({})
export class AppModule {
  static with(env: Env): DynamicModule {
    return {
      module: AppModule,
      controllers: [AuthController, ShopsController, DeskController, PatientsController],
      providers: [
        { provide: ENV, useValue: env },
        { provide: APP_FILTER, useClass: QueueErrorFilter },
        DatabaseService,
        LiveService,
        Mailer,
        Push,
        AlertsService,
        QueueStore,
        AuthService,
      ],
    };
  }
}
