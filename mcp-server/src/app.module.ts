import { Global, Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.js";
import { APP_CONFIG, loadAppConfig } from "./config.js";
import { McpModule } from "./mcp/mcp.module.js";

/** Ayar nesnesi tüm modüllere açık (Global). */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => loadAppConfig() }],
  exports: [APP_CONFIG],
})
class ConfigModule {}

@Module({
  imports: [ConfigModule, AuthModule, McpModule],
})
export class AppModule {}
