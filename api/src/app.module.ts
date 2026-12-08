import { Global, Module, type MiddlewareConsumer, type NestModule } from "@nestjs/common";
import { JwtMiddleware } from "./auth/jwt.js";
import { AuthorizedRoleGuard } from "./auth/roles.guard.js";
import { APP_CONFIG, loadAppConfig } from "./config.js";
import { HealthController } from "./health.controller.js";
import { ImportController } from "./import/import.controller.js";
import { ImportService } from "./import/import.service.js";
import { DppController } from "./passports/dpp.controller.js";
import { PassportService } from "./passports/passport.service.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ProductsController } from "./products/products.controller.js";

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadAppConfig() }],
  exports: [APP_CONFIG],
})
class ConfigModule {}

@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [ImportController, ProductsController, DppController, HealthController],
  providers: [ImportService, PassportService, AuthorizedRoleGuard, JwtMiddleware],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(JwtMiddleware).forRoutes("*path");
  }
}
