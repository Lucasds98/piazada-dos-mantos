import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { PrismaModule } from './prisma/prisma.module';

import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { HomeModule } from './home/home.module';

import { CountryModule } from './country/country.module';
import { SportsModule } from './sports/sports.module';
import { LeagueModule } from './league/league.module';
import { TeamModule } from './team/team.module';
import { BrandModule } from './brand/brand.module';
import { CategoryModule } from './category/category.module';

import { ProductModule } from './product/product.module';
import { SizeModule } from './size/size.module';
import { ProductVariantSizeModule } from './product-variant-size/product-variant-size.module';
import { StockModule } from './stock/stock.module';

import { SettingsModule } from './settings/settings.module';

import { FavoriteModule } from './favorite/favorite.module';
import { CartModule } from './cart/cart.module';
import { AddressModule } from './address/address.module';
import { OrderModule } from './order/order.module';
import { ShippingModule } from './shipping/shipping.module';
import { PaymentModule } from './payment/payment.module';

import { AdminUsersModule } from './admin-users/admin-users.module';
import { AdminSettingsModule } from './admin-settings/admin-settings.module';

import { HealthModule } from './health/health.module';

@Module({
  imports: [
    // Tarefas periódicas (expiração automática de pedidos não pagos)
    ScheduleModule.forRoot(),

    PrismaModule,

    UsersModule,
    AuthModule,
    HomeModule,

    CountryModule,
    SportsModule,
    LeagueModule,
    TeamModule,
    BrandModule,
    CategoryModule,

    ProductModule,
    SizeModule,
    ProductVariantSizeModule,
    StockModule,

    SettingsModule,

    FavoriteModule,
    CartModule,
    AddressModule,
    OrderModule,
    PaymentModule,
    ShippingModule,

    AdminUsersModule,
    AdminSettingsModule,

    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
