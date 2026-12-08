import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { APP_CONFIG, type AppConfig } from "../config.js";
import { DppApi } from "../dppApi.js";
import { McpController } from "./mcp.controller.js";

@Module({
  imports: [AuthModule],
  controllers: [McpController],
  providers: [
    {
      // Veri API'si istemcisi ayardaki adreslerle bir kez kurulur.
      provide: DppApi,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new DppApi(config.apiUrl, undefined, config.publicBaseUrl),
    },
  ],
})
export class McpModule {}
