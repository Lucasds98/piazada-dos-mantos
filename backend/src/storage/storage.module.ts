import { Module } from '@nestjs/common';

import { ImageStorageService } from './image-storage.service';
import { ImageUploadService } from './image-upload.service';

@Module({
  providers: [ImageStorageService, ImageUploadService],
  exports: [ImageStorageService, ImageUploadService],
})
export class StorageModule {}
