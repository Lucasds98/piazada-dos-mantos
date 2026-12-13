import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

import { PrismaService } from '../../prisma/prisma.service';
import { generateFileName } from '../utils/file-name.util';

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}

  async saveFiles(productId: number, destination: string, files: any[]) {
    console.log('====================================');
    console.log('1 - ENTROU NO MediaService.saveFiles');
    console.log('Product ID:', productId);
    console.log('Destination:', destination);
    console.log('Files:', files?.length);
    console.log('====================================');

    try {
      if (!fs.existsSync(destination)) {
        fs.mkdirSync(destination, { recursive: true });
        console.log('2 - Pasta criada');
      }

      // Remove arquivos físicos antigos
      const oldFiles = fs.readdirSync(destination);

      console.log('3 - Arquivos antigos:', oldFiles);

      for (const file of oldFiles) {
        const filePath = path.join(destination, file);

        if (fs.statSync(filePath).isFile()) {
          fs.unlinkSync(filePath);
        }
      }

      console.log('4 - Arquivos antigos removidos');

      // Salva os novos arquivos
      const uploaded: string[] = [];

      for (let index = 0; index < files.length; index++) {
        const file = files[index];

        const fileName = generateFileName(index, file.originalname);

        const fullPath = path.join(destination, fileName);

        fs.writeFileSync(fullPath, file.buffer);

        uploaded.push(fileName);

        console.log(`5 - Arquivo ${index + 1} salvo:`, fileName);
      }

      console.log('6 - Upload finalizado:', uploaded);

      // Remove registros antigos
      console.log('7 - Removendo registros antigos do banco');

      await this.prisma.productImage.deleteMany({
        where: {
          productId,
        },
      });

      console.log('8 - DeleteMany executado');

      // Cria os registros individualmente
      // para facilitar a identificação de qualquer erro
      for (let index = 0; index < uploaded.length; index++) {
        const fileName = uploaded[index];

        console.log(`9 - Criando registro ${index + 1}:`, {
          productId,
          fileName,
          ordem: index,
        });

        await this.prisma.productImage.create({
          data: {
            productId,
            fileName,
            ordem: index,
          },
        });

        console.log(`10 - Registro ${index + 1} criado`);
      }

      console.log('11 - Todos os registros foram criados');

      // Atualiza contador
      await this.prisma.product.update({
        where: {
          id: productId,
        },
        data: {
          imageCount: uploaded.length,
        },
      });

      console.log('12 - imageCount atualizado:', uploaded.length);

      console.log('====================================');
      console.log('13 - SAVEFILES FINALIZADO COM SUCESSO');
      console.log('====================================');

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
