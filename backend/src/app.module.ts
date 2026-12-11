import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.schema.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ListingsModule } from './listings/listings.module.js';
import { FavoritesModule } from './favorites/favorites.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { AgreementsModule } from './agreements/agreements.module.js';
import { FaydaModule } from './fayda/fayda.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { AdminModule } from './admin/admin.module.js';
import { DiscountsModule } from './discounts/discounts.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    DatabaseModule,
    AuthModule,
    HealthModule,
    CategoriesModule,
    ListingsModule,
    FavoritesModule,
    BookingsModule,
    ReviewsModule,
    ReportsModule,
    AgreementsModule,
    FaydaModule,
    PaymentsModule,
    AdminModule,
    DiscountsModule,
  ],
})
export class AppModule {}
