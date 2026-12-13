import { Module } from '@nestjs/common';

import { PrismaModule } from '../prisma/prisma.module';

import { MediaService } from './services/media.service';
import { DeleteFileService } from './services/delete-file.service';

@Module({
  imports: [PrismaModule],

  providers: [MediaService, DeleteFileService],

  exports: [MediaService],
})
export class MediaModule {}
