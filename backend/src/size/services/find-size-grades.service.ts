import { Injectable } from '@nestjs/common';
import { SizeGrade } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  SIZE_GRADE_INCLUDE,
  SIZE_GRADE_ORDER,
  toGradeResponse,
} from '../size-grade.mapper';

@Injectable()
export class FindSizeGradesService {
  constructor(private readonly prisma: PrismaService) {}

  /** As duas grades, com inativos e o uso de cada tamanho (painel). */
  async execute() {
    const sizes = await this.prisma.size.findMany({
      include: SIZE_GRADE_INCLUDE,
      orderBy: SIZE_GRADE_ORDER,
    });

    return Object.values(SizeGrade).map((grade) =>
      toGradeResponse(
        grade,
        sizes.filter((size) => size.grade === grade),
      ),
    );
  }
}
