import {
  BadRequestException,
  Controller,
  HttpCode,
  Inject,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { AuthorizedRoleGuard } from "../auth/roles.guard.js";
import { InvalidCsvFileError } from "./csv-reader.js";
import { ImportService, type ImportResult } from "./import.service.js";

/** Multer'ın bellekte tuttuğu dosyadan kullanılan alanlar. */
interface UploadedCsv {
  buffer: Buffer;
  size: number;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

@Controller("api/import")
export class ImportController {
  constructor(@Inject(ImportService) private readonly importService: ImportService) {}

  /** CSV yükler (yetkili rolünde JWT gerekir). Geçerli satırlar kaydedilir, hatalı satırlar nedenleriyle döner. */
  @Post()
  @HttpCode(200)
  @UseGuards(AuthorizedRoleGuard)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_FILE_SIZE_BYTES } }))
  async import(@UploadedFile() file: UploadedCsv | undefined): Promise<ImportResult> {
    if (!file || file.size === 0) {
      throw problem("'file' alanında bir CSV dosyası gönderin.");
    }
    try {
      return await this.importService.import(file.buffer);
    } catch (error) {
      if (error instanceof InvalidCsvFileError) throw problem(error.message);
      throw error;
    }
  }
}

/** Hata gövdesi RFC 9457 "problem details" biçiminde: arayüz "detail" alanını gösterir. */
const problem = (detail: string) =>
  new BadRequestException({ type: "about:blank", title: "Bad Request", status: 400, detail });
