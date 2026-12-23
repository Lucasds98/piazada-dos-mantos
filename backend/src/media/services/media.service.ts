import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';
import { generateFileName } from '../utils/file-name.util';

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}

  async saveFiles(productId: number, destination: string, files: any[]) {
    try {
      if (!fs.existsSync(destination)) {
        fs.mkdirSync(destination, { recursive: true });
      }

      // Remove arquivos físicos antigos
      const oldFiles = fs.readdirSync(destination);

      for (const file of oldFiles) {
        const filePath = path.join(destination, file);

        if (fs.statSync(filePath).isFile()) {
          fs.unlinkSync(filePath);
        }
      }

      // Salva os novos arquivos
      const uploaded: string[] = [];

      for (let index = 0; index < files.length; index++) {
        const file = files[index];

        const fileName = generateFileName(index, file.originalname);

        const fullPath = path.join(destination, fileName);

        fs.writeFileSync(fullPath, file.buffer);

        uploaded.push(fileName);
      }

      // Remove registros antigos

      await this.prisma.productImage.deleteMany({
        where: {
          productId,
        },
      });

      // Cria os registros individualmente
      // para facilitar a identificação de qualquer erro
      for (let index = 0; index < uploaded.length; index++) {
        const fileName = uploaded[index];

        await this.prisma.productImage.create({
          data: {
            productId,
            fileName,
            ordem: index,
          },
        });
      }

      // Atualiza contador
      await this.prisma.product.update({
        where: {
          id: productId,
        },
        data: {
          imageCount: uploaded.length,
        },
      });

      return {
        success: true,
        total: uploaded.length,
        files: uploaded,
      };
    } catch (error) {
      console.error('====================================');
      console.error('ERRO NO MediaService.saveFiles');
      console.error(error);
      console.error('====================================');

      throw error;
    }
  }
}
